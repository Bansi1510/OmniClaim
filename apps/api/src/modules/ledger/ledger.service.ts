import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, LedgerEntryType, JournalStatus } from '@omniclaim/database';
import { ErrorCode, ErrorMessage, getErrorMessage } from '@omniclaim/shared-types';
import * as crypto from 'crypto';

@Injectable()
export class LedgerService {
  private readonly logger = new Logger(LedgerService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Generates balanced double-entry vouchers for claim settlement in an atomic, idempotent ACID transaction.
   */
  async recordClaimSettlementVouchers(params: {
    claimId: string;
    settlementAmount: Prisma.Decimal;
    payoutMethod: 'ACH' | 'UPI' | 'STRIPE' | 'DIRECT_GARAGE';
    userId: string;
    idempotencyKey?: string;
  }) {
    const { claimId, settlementAmount, payoutMethod, userId, idempotencyKey } = params;

    if (settlementAmount.lessThanOrEqualTo(0)) {
      throw new BadRequestException('Settlement amount must be positive to record payout ledger entries.');
    }

    const effectiveKey = idempotencyKey || `SETTLE-${claimId}`;

    return await this.prisma.$transaction(async (tx) => {
      // Idempotency & Duplicate Settlement Prevention Guard
      const existingDisbursement =
        (await tx.paymentDisbursement.findUnique({ where: { idempotencyKey: effectiveKey } })) ||
        (await tx.paymentDisbursement.findFirst({ where: { claimId, status: 'SUCCEEDED' } }));

      if (existingDisbursement) {
        const [accrualJournal, paymentJournal, voucher] = await Promise.all([
          tx.ledgerJournalEntry.findUnique({
            where: { idempotencyKey: `ACCRUAL-${existingDisbursement.idempotencyKey}` },
            include: { lines: true },
          }),
          tx.ledgerJournalEntry.findUnique({
            where: { idempotencyKey: `PAYMENT-${existingDisbursement.idempotencyKey}` },
            include: { lines: true },
          }),
          tx.settlementVoucher.findUnique({ where: { claimId } }),
        ]);

        this.logger.warn(
          `Idempotent replay detected for Claim ${claimId} (key=${effectiveKey}); returning existing settlement voucher without duplicate posting.`,
        );
        return {
          accrualJournal,
          paymentJournal,
          voucher,
          disbursement: existingDisbursement,
          idempotentReplay: true,
        };
      }

      // 1. Fetch standard chart of accounts
      const expenseAcct = await tx.ledgerAccount.findUniqueOrThrow({
        where: { accountNumber: '5001' }, // Direct Claims Expense
      });
      const payableAcct = await tx.ledgerAccount.findUniqueOrThrow({
        where: { accountNumber: '2001' }, // Claims Payable Liability
      });
      const cashAcct = await tx.ledgerAccount.findUniqueOrThrow({
        where: { accountNumber: '1001' }, // Operating Cash Main
      });

      const timestamp = Date.now();

      // -------------------------------------------------------------
      // Voucher 1: Accrual / Claim Approval
      // DEBIT:  Claims Expense Account (5001) [Increases Expense]
      // CREDIT: Claims Payable Account (2001) [Increases Liability]
      // -------------------------------------------------------------
      const accrualJournal = await tx.ledgerJournalEntry.create({
        data: {
          entryNumber: `ACCRUAL-${claimId}-${timestamp}`,
          idempotencyKey: `ACCRUAL-${effectiveKey}`,
          claimId,
          description: `Accrual expense recognition for Claim ${claimId}`,
          status: JournalStatus.POSTED,
          postedById: userId,
          lines: {
            create: [
              {
                accountId: expenseAcct.id,
                type: LedgerEntryType.DEBIT,
                amount: settlementAmount,
              },
              {
                accountId: payableAcct.id,
                type: LedgerEntryType.CREDIT,
                amount: settlementAmount,
              },
            ],
          },
        },
        include: { lines: true },
      });

      // -------------------------------------------------------------
      // Voucher 2: Cash Disbursement / Settlement Payout
      // DEBIT:  Claims Payable Account (2001) [Decreases Liability]
      // CREDIT: Operating Cash Account (1001) [Decreases Asset]
      // -------------------------------------------------------------
      const paymentJournal = await tx.ledgerJournalEntry.create({
        data: {
          entryNumber: `PAYMENT-${claimId}-${timestamp}`,
          idempotencyKey: `PAYMENT-${effectiveKey}`,
          claimId,
          description: `Disbursement payout via ${payoutMethod} for Claim ${claimId}`,
          status: JournalStatus.POSTED,
          postedById: userId,
          lines: {
            create: [
              {
                accountId: payableAcct.id,
                type: LedgerEntryType.DEBIT,
                amount: settlementAmount,
              },
              {
                accountId: cashAcct.id,
                type: LedgerEntryType.CREDIT,
                amount: settlementAmount,
              },
            ],
          },
        },
        include: { lines: true },
      });

      // -------------------------------------------------------------
      // Verification Invariant: Enforce sum(Debits) === sum(Credits)
      // -------------------------------------------------------------
      for (const entry of [accrualJournal, paymentJournal]) {
        let debitTotal = new Prisma.Decimal(0);
        let creditTotal = new Prisma.Decimal(0);

        for (const line of entry.lines) {
          if (line.type === LedgerEntryType.DEBIT) {
            debitTotal = debitTotal.add(line.amount);
          } else {
            creditTotal = creditTotal.add(line.amount);
          }
        }

        if (!debitTotal.equals(creditTotal)) {
          throw new Error(
            `FATAL LEDGER INVARIANT VIOLATION: Journal ${entry.entryNumber} is unbalanced! Debits: ${debitTotal}, Credits: ${creditTotal}`,
          );
        }
      }

      // -------------------------------------------------------------
      // Generate Settlement Voucher Record with Cryptographic QR Hash
      // -------------------------------------------------------------
      const voucherNumber = `VCHR-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      const qrPayload = JSON.stringify({
        voucherNumber,
        claimId,
        amount: settlementAmount.toString(),
        payoutMethod,
        timestamp,
      });
      const qrHash = crypto.createHash('sha256').update(qrPayload).digest('hex');

      const voucher = await tx.settlementVoucher.upsert({
        where: { claimId },
        create: {
          claimId,
          voucherNumber,
          pdfUrl: `/vouchers/${voucherNumber}.pdf`,
          qrHash,
          payoutMethod,
        },
        update: {
          voucherNumber,
          qrHash,
          payoutMethod,
        },
      });

      const disbursement = await tx.paymentDisbursement.create({
        data: {
          idempotencyKey: effectiveKey,
          claimId,
          amount: settlementAmount,
          payoutMethod,
          status: 'SUCCEEDED',
          gatewayReference: `GW-${voucherNumber}`,
          initiatedById: userId,
        },
      });

      this.logger.log(
        `Balanced ledger vouchers posted for Claim ${claimId}. Amount: ${settlementAmount}. Voucher: ${voucherNumber}`,
      );

      return {
        accrualJournal,
        paymentJournal,
        voucher,
        disbursement,
        idempotentReplay: false,
      };
    });
  }

  /**
   * Reverses a posted journal entry with an equal-and-opposite double-entry contra voucher
   * and marks the original journal entry VOIDED (enforcing sum(Debits) === sum(Credits)).
   */
  async reverseJournalEntry(journalEntryId: string, reason: string, userId: string) {
    if (!reason || !reason.trim()) {
      throw new BadRequestException('A reversal justification reason is required.');
    }

    return await this.prisma.$transaction(async (tx) => {
      const original = await tx.ledgerJournalEntry.findUnique({
        where: { id: journalEntryId },
        include: { lines: true },
      });

      if (!original) {
        throw new NotFoundException(`Journal entry ${journalEntryId} not found.`);
      }
      if (original.status === JournalStatus.VOIDED) {
        throw new ConflictException(getErrorMessage(ErrorCode.JOURNAL_ALREADY_VOIDED, original.entryNumber));
      }
      if (original.status !== JournalStatus.POSTED) {
        throw new ConflictException(
          `Only POSTED journal entries can be reversed (entry ${original.entryNumber} has status ${original.status}).`,
        );
      }

      const contraLines = original.lines.map((line) => ({
        accountId: line.accountId,
        type: line.type === LedgerEntryType.DEBIT ? LedgerEntryType.CREDIT : LedgerEntryType.DEBIT,
        amount: line.amount,
      }));

      let debitTotal = new Prisma.Decimal(0);
      let creditTotal = new Prisma.Decimal(0);
      for (const l of contraLines) {
        if (l.type === LedgerEntryType.DEBIT) debitTotal = debitTotal.add(l.amount);
        else creditTotal = creditTotal.add(l.amount);
      }
      if (!debitTotal.equals(creditTotal)) {
        throw new Error(`FATAL REVERSAL INVARIANT VIOLATION: Debits=${debitTotal}, Credits=${creditTotal}`);
      }

      await tx.ledgerJournalEntry.update({
        where: { id: original.id },
        data: {
          status: JournalStatus.VOIDED,
          voidedAt: new Date(),
          voidedById: userId,
          voidReason: reason.trim(),
        },
      });

      const reversal = await tx.ledgerJournalEntry.create({
        data: {
          entryNumber: `REV-${original.entryNumber}-${Date.now()}`,
          reversalOfJournalId: original.id,
          claimId: original.claimId,
          description: `REVERSAL of ${original.entryNumber}: ${reason.trim()} (by ${userId})`,
          status: JournalStatus.POSTED,
          postedById: userId,
          lines: {
            create: contraLines,
          },
        },
        include: { lines: { include: { account: true } } },
      });

      return { voidedOriginalId: original.id, reversalJournal: reversal };
    });
  }

  /**
   * Posts a strictly balanced double-entry adjusting journal voucher (sum(Debits) === sum(Credits)).
   */
  async createBalancedJournalEntry(params: {
    claimId?: string | null;
    claimNumber?: string | null;
    adjustedFromJournalId?: string | null;
    description: string;
    postedById?: string | null;
    lines: Array<{
      accountId?: string;
      account?: string;
      type: LedgerEntryType | 'DEBIT' | 'CREDIT';
      amount: number | string | Prisma.Decimal;
    }>;
  }) {
    if (!params.lines || params.lines.length < 2) {
      throw new BadRequestException(
        'Double-entry journal vouchers require at least 2 lines where total Debits equal total Credits.',
      );
    }

    let debitTotal = new Prisma.Decimal(0);
    let creditTotal = new Prisma.Decimal(0);

    const normalizedLines: Array<{
      accountId?: string;
      account?: string;
      type: LedgerEntryType;
      amount: Prisma.Decimal;
    }> = [];

    for (const raw of params.lines) {
      const decAmount = new Prisma.Decimal(raw.amount);
      if (decAmount.lessThanOrEqualTo(0)) {
        throw new BadRequestException('Every journal line amount must be strictly positive (> 0).');
      }
      const type = raw.type === LedgerEntryType.DEBIT
        ? LedgerEntryType.DEBIT
        : LedgerEntryType.CREDIT;
      if (type === LedgerEntryType.DEBIT) debitTotal = debitTotal.add(decAmount);
      else creditTotal = creditTotal.add(decAmount);

      normalizedLines.push({
        accountId: raw.accountId,
        account: raw.account,
        type,
        amount: decAmount,
      });
    }

    if (!debitTotal.equals(creditTotal)) {
      throw new BadRequestException(
        getErrorMessage(
          ErrorCode.UNBALANCED_JOURNAL_ENTRY,
          `Debits=${debitTotal.toFixed(2)}, Credits=${creditTotal.toFixed(2)}`,
        ),
      );
    }

    return await this.prisma.$transaction(async (tx) => {
      let resolvedClaimId = params.claimId || null;
      if (!resolvedClaimId && params.claimNumber && params.claimNumber !== 'MANUAL-ADJ') {
        const claim = await tx.claim.findUnique({ where: { claimNumber: params.claimNumber } });
        resolvedClaimId = claim?.id || null;
      }

      if (params.adjustedFromJournalId) {
        const baseJournal = await tx.ledgerJournalEntry.findUnique({
          where: { id: params.adjustedFromJournalId },
        });
        if (!baseJournal) {
          throw new NotFoundException(`Referenced journal ${params.adjustedFromJournalId} not found.`);
        }
      }

      const resolvedLineCreates: Array<{
        accountId: string;
        type: LedgerEntryType;
        amount: Prisma.Decimal;
      }> = [];

      for (const line of normalizedLines) {
        let acct = line.accountId
          ? await tx.ledgerAccount.findUnique({ where: { id: line.accountId } })
          : null;
        if (!acct && line.account) {
          acct =
            (await tx.ledgerAccount.findUnique({ where: { accountNumber: line.account.trim() } })) ||
            (await tx.ledgerAccount.findFirst({
              where: { name: { contains: line.account.trim(), mode: 'insensitive' } },
            }));
        }
        if (!acct) {
          throw new BadRequestException(
            `Ledger account '${line.accountId || line.account}' was not found in Chart of Accounts.`,
          );
        }
        if (!acct.isActive) {
          throw new BadRequestException(`Ledger account ${acct.accountNumber} (${acct.name}) is inactive.`);
        }
        resolvedLineCreates.push({
          accountId: acct.id,
          type: line.type,
          amount: line.amount,
        });
      }

      const entryNumber = `ADJ-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

      return tx.ledgerJournalEntry.create({
        data: {
          entryNumber,
          claimId: resolvedClaimId,
          adjustedFromJournalId: params.adjustedFromJournalId || null,
          description: params.description.trim(),
          status: JournalStatus.POSTED,
          postedById: params.postedById || null,
          lines: {
            create: resolvedLineCreates,
          },
        },
        include: {
          claim: { select: { id: true, claimNumber: true } },
          lines: { include: { account: true } },
        },
      });
    });
  }

  async listJournals() {
    const entries = await this.prisma.ledgerJournalEntry.findMany({
      include: {
        claim: { select: { id: true, claimNumber: true } },
        lines: { include: { account: true } },
      },
      orderBy: { postedAt: 'desc' },
    });

    return entries.map((je) => {
      let debitTotal = new Prisma.Decimal(0);
      let creditTotal = new Prisma.Decimal(0);
      for (const line of je.lines) {
        if (line.type === LedgerEntryType.DEBIT) debitTotal = debitTotal.add(line.amount);
        else creditTotal = creditTotal.add(line.amount);
      }
      return {
        id: je.id,
        entryNumber: je.entryNumber,
        claimId: je.claimId,
        claimNumber: je.claim?.claimNumber || 'MANUAL-ADJ',
        description: je.description,
        status: je.status,
        reversalOfJournalId: je.reversalOfJournalId,
        adjustedFromJournalId: je.adjustedFromJournalId,
        postedAt: je.postedAt.toISOString(),
        postedById: je.postedById,
        voidedAt: je.voidedAt ? je.voidedAt.toISOString() : null,
        voidedById: je.voidedById,
        voidReason: je.voidReason,
        totalDebits: Number(debitTotal.toFixed(2)),
        totalCredits: Number(creditTotal.toFixed(2)),
        isBalanced: debitTotal.equals(creditTotal),
        lines: je.lines.map((l) => ({
          id: l.id,
          accountId: l.accountId,
          accountNumber: l.account.accountNumber,
          accountName: l.account.name,
          accountType: l.account.type,
          type: l.type,
          amount: Number(l.amount),
        })),
      };
    });
  }

  async getTrialBalance() {
    const [accounts, lines] = await Promise.all([
      this.prisma.ledgerAccount.findMany({ orderBy: { accountNumber: 'asc' } }),
      this.prisma.ledgerTransactionLine.findMany({
        include: { journalEntry: { select: { status: true } } },
      }),
    ]);

    const totals = new Map<string, { debits: Prisma.Decimal; credits: Prisma.Decimal }>();
    for (const a of accounts) {
      totals.set(a.id, { debits: new Prisma.Decimal(0), credits: new Prisma.Decimal(0) });
    }

    let grandDebits = new Prisma.Decimal(0);
    let grandCredits = new Prisma.Decimal(0);

    for (const line of lines) {
      // Include POSTED and VOIDED lines (since VOIDED entries have an equal-and-opposite POSTED reversal!)
      if (line.journalEntry.status === JournalStatus.DRAFT) continue;
      const bucket = totals.get(line.accountId) || {
        debits: new Prisma.Decimal(0),
        credits: new Prisma.Decimal(0),
      };
      if (line.type === LedgerEntryType.DEBIT) {
        bucket.debits = bucket.debits.add(line.amount);
        grandDebits = grandDebits.add(line.amount);
      } else {
        bucket.credits = bucket.credits.add(line.amount);
        grandCredits = grandCredits.add(line.amount);
      }
      totals.set(line.accountId, bucket);
    }

    const diff = grandDebits.sub(grandCredits).abs();
    return {
      asOf: new Date().toISOString(),
      totalDebits: Number(grandDebits.toFixed(2)),
      totalCredits: Number(grandCredits.toFixed(2)),
      difference: Number(diff.toFixed(2)),
      isBalanced: grandDebits.equals(grandCredits),
      accounts: accounts.map((a) => {
        const b = totals.get(a.id)!;
        const net = b.debits.sub(b.credits);
        return {
          accountId: a.id,
          accountNumber: a.accountNumber,
          name: a.name,
          type: a.type,
          isActive: a.isActive,
          totalDebits: Number(b.debits.toFixed(2)),
          totalCredits: Number(b.credits.toFixed(2)),
          netBalance: Number(net.toFixed(2)),
        };
      }),
    };
  }
}
