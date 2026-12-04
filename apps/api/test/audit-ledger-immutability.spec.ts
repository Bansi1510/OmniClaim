import { BadRequestException, ConflictException } from '@nestjs/common';
import { ClaimStatus, JournalStatus, LedgerEntryType } from '@omniclaim/database';
import { AuditController } from '../src/modules/audit/audit.controller';
import { AuditService } from '../src/modules/audit/audit.service';
import {
  computeSystemActivityAuditHash,
  computeSecurityAuditHash,
} from '../src/modules/audit/audit-hash.util';
import { LedgerService } from '../src/modules/ledger/ledger.service';
import { SuperAdminService } from '../src/modules/super-admin/super-admin.service';
import { ClaimsService } from '../src/modules/claims/claims.service';

describe('Phase 0 — Audit Tamper-Evidence, Ledger Immutability & Historical Record Protection', () => {
  describe('Audit Log Protection (F-04)', () => {
    it('does not expose any unrestricted DELETE handler on AuditController or AuditService', () => {
      expect((AuditController.prototype as any).deleteActivityLog).toBeUndefined();
      expect((AuditService.prototype as any).deleteLog).toBeUndefined();
    });

    it('verifies intact SHA-256 hash chains and detects tampering immediately', async () => {
      const t1 = new Date('2026-12-01T10:00:00.000Z');
      const t2 = new Date('2026-12-01T10:01:00.000Z');

      const act1Base = {
        sequenceNo: 1,
        previousHash: 'GENESIS',
        id: 'act-1',
        method: 'POST',
        path: '/api/v1/claims',
        module: 'CLAIMS',
        entityType: 'Claim',
        entityId: 'clm-1',
        action: 'CREATE_CLAIM',
        statusCode: 201,
        success: true,
        userId: 'u-1',
        username: 'superadmin',
        isMasterLogin: false,
        createdAt: t1,
      };
      const act1Hash = computeSystemActivityAuditHash(act1Base);

      const act2Base = {
        sequenceNo: 2,
        previousHash: act1Hash,
        id: 'act-2',
        method: 'PATCH',
        path: '/api/v1/claims/clm-1',
        module: 'CLAIMS',
        entityType: 'Claim',
        entityId: 'clm-1',
        action: 'UPDATE_CLAIM',
        statusCode: 200,
        success: true,
        userId: 'u-1',
        username: 'superadmin',
        isMasterLogin: false,
        createdAt: t2,
      };
      const act2Hash = computeSystemActivityAuditHash(act2Base);

      const sec1Base = {
        sequenceNo: 1,
        previousHash: 'GENESIS',
        id: 'sec-1',
        eventType: 'LOGIN_PASSWORD',
        targetUserId: 'u-1',
        actorIdentifier: 'superadmin',
        platform: 'WEB',
        createdAt: t1,
      };
      const sec1Hash = computeSecurityAuditHash(sec1Base);

      const mockPrisma: any = {
        systemActivityAuditLog: {
          findMany: jest.fn().mockResolvedValue([
            { ...act1Base, entryHash: act1Hash },
            { ...act2Base, entryHash: act2Hash },
          ]),
        },
        securityAuditLog: {
          findMany: jest.fn().mockResolvedValue([{ ...sec1Base, entryHash: sec1Hash }]),
        },
      };

      const service = new AuditService(mockPrisma, {} as any);
      const cleanReport = await service.verifyAuditIntegrity();
      expect(cleanReport.overallValid).toBe(true);
      expect(cleanReport.systemActivityChain.checkedCount).toBe(2);
      expect(cleanReport.securityAuditChain.checkedCount).toBe(1);
      expect(cleanReport.systemActivityChain.headHash).toBe(act2Hash);

      // Tamper with action field on row #1 -> chain verification MUST fail!
      mockPrisma.systemActivityAuditLog.findMany.mockResolvedValue([
        { ...act1Base, action: 'TAMPERED_ACTION', entryHash: act1Hash },
        { ...act2Base, entryHash: act2Hash },
      ]);
      const tamperedReport = await service.verifyAuditIntegrity();
      expect(tamperedReport.overallValid).toBe(false);
      expect(tamperedReport.systemActivityChain.valid).toBe(false);
      expect(tamperedReport.systemActivityChain.brokenEntries[0].id).toBe('act-1');
    });

    it('enforces minimum 90-day retention window on controlled archival and never deletes rows', async () => {
      const mockPrisma: any = {
        systemActivityAuditLog: {
          updateMany: jest.fn().mockResolvedValue({ count: 5 }),
          delete: jest.fn(),
        },
        securityAuditLog: {
          updateMany: jest.fn().mockResolvedValue({ count: 2 }),
          delete: jest.fn(),
        },
      };
      const service = new AuditService(mockPrisma, {} as any);

      await expect(service.archiveExpiredLogs(30)).rejects.toThrow(BadRequestException);

      const archived = await service.archiveExpiredLogs(180);
      expect(archived.success).toBe(true);
      expect(archived.archivedActivityCount).toBe(5);
      expect(archived.archivedSecurityCount).toBe(2);
      expect(mockPrisma.systemActivityAuditLog.delete).not.toHaveBeenCalled();
      expect(mockPrisma.securityAuditLog.delete).not.toHaveBeenCalled();
    });
  });

  describe('Posted Financial Journal Protection & Balanced Adjustments (F-05)', () => {
    it('rejects editing or deleting POSTED and VOIDED journal entries with 409 Conflict', async () => {
      const mockPrisma: any = {
        ledgerJournalEntry: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'je-posted-1',
            entryNumber: 'JRNL-2026-00001',
            status: JournalStatus.POSTED,
          }),
          update: jest.fn(),
          delete: jest.fn(),
        },
      };
      const service = new SuperAdminService(mockPrisma, { del: jest.fn() } as any, {} as any);

      await expect(
        service.updateManualJournal('je-posted-1:line-1', { description: 'Tamper edit' }),
      ).rejects.toThrow(ConflictException);

      await expect(service.deleteJournalEntry('je-posted-1')).rejects.toThrow(ConflictException);
      expect(mockPrisma.ledgerJournalEntry.update).not.toHaveBeenCalled();
      expect(mockPrisma.ledgerJournalEntry.delete).not.toHaveBeenCalled();
    });

    it('rejects single-sided unbalanced manual journals and enforces Debits === Credits', async () => {
      const mockPrisma: any = { $transaction: jest.fn() };
      const ledgerService = new LedgerService(mockPrisma);
      const superAdminService = new SuperAdminService(
        mockPrisma,
        { del: jest.fn() } as any,
        {} as any,
        ledgerService,
      );

      // Single-sided manual journal rejected
      await expect(
        superAdminService.createManualJournal({
          account: '5001',
          entryType: 'DEBIT',
          amount: 500,
          description: 'Unbalanced single side',
        }),
      ).rejects.toThrow(BadRequestException);

      // Multi-line unbalanced adjustment rejected
      await expect(
        ledgerService.createBalancedJournalEntry({
          description: 'Mismatched debit and credit',
          lines: [
            { accountId: 'acct-1', type: LedgerEntryType.DEBIT, amount: 300 },
            { accountId: 'acct-2', type: LedgerEntryType.CREDIT, amount: 250 },
          ],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Historical Claims, Policies & Users Protection (F-06)', () => {
    it('blocks hard-deleting settled/submitted claims and allows archiving while preserving history', async () => {
      const mockPrisma: any = {
        claim: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'clm-settled-1',
            claimNumber: 'CLM-202611-8401',
            status: ClaimStatus.SETTLED,
            reconciliation: null,
            actuarialAssessment: null,
            aiAssessment: null,
            fraudScorecard: null,
            settlementVoucher: { id: 'v-1' },
            _count: {
              evidences: 2,
              detectedDamages: 1,
              billDocuments: 1,
              disbursements: 1,
              supplements: 0,
              amountRevisions: 0,
              journalEntries: 2,
              auditLogs: 3,
              transitionLogs: 4,
            },
          }),
          delete: jest.fn(),
        },
      };

      const claimsService = new ClaimsService(mockPrisma, {} as any);
      await expect(claimsService.deleteClaim('clm-settled-1')).rejects.toThrow(ConflictException);
      expect(mockPrisma.claim.delete).not.toHaveBeenCalled();
    });

    it('deactivates users with historical records instead of deleting or rewriting audit attribution', async () => {
      const mockTx: any = {
        claimLock: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
        refreshToken: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
        user: { update: jest.fn().mockResolvedValue({ id: 'u-adj-1', isActive: false }), delete: jest.fn() },
        claimAuditLog: { updateMany: jest.fn() },
        claimTransitionLog: { updateMany: jest.fn() },
      };

      const zero = jest.fn().mockResolvedValue(0);
      const mockPrisma: any = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'u-adj-1',
            username: 'sarah.jenkins',
            email: 'adjuster.senior@omniclaim.internal',
            fullName: 'Sarah Jenkins',
            isActive: true,
          }),
        },
        claim: { count: jest.fn().mockResolvedValue(2) },
        claimTransitionLog: { count: jest.fn().mockResolvedValue(3) },
        claimAuditLog: { count: jest.fn().mockResolvedValue(4) },
        securityAuditLog: { count: jest.fn().mockResolvedValue(1) },
        policyApplication: { count: zero },
        underwritingReview: { count: zero },
        policy: { count: zero },
        paymentDisbursement: { count: zero },
        policyPayment: { count: zero },
        claimSupplement: { count: zero },
        claimAmountRevision: { count: zero },
        systemActivityAuditLog: { count: zero },
        $transaction: jest.fn((cb) => cb(mockTx)),
      };
      const mockRedis: any = { del: jest.fn().mockResolvedValue(undefined) };
      const mockAuth: any = { recordSecurityAudit: jest.fn().mockResolvedValue(undefined) };

      const service = new SuperAdminService(mockPrisma, mockRedis, mockAuth);
      const res = await service.deleteUser('u-adj-1');

      expect(res.action).toBe('DEACTIVATED');
      expect(res.preservedRecords).toBe(10);
      expect(mockTx.user.delete).not.toHaveBeenCalled();
      expect(mockTx.claimAuditLog.updateMany).not.toHaveBeenCalled();
      expect(mockTx.claimTransitionLog.updateMany).not.toHaveBeenCalled();
      expect(mockTx.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'u-adj-1' },
          data: expect.objectContaining({
            isActive: false,
            tokenVersion: { increment: 1 },
          }),
        }),
      );
      expect(mockTx.refreshToken.updateMany).toHaveBeenCalled();
      expect(mockRedis.del).toHaveBeenCalledWith('user_session_state:u-adj-1');
    });
  });
});
