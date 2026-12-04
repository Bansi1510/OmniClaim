'use client';

import React, { useState, useEffect } from 'react';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { DataGrid, type GridColumn } from '@/components/common/data-grid';
import type { GridAction } from '@/components/common/grid-action-menu';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import {
  Download,
  Plus,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Trash2,
  Lock,
} from 'lucide-react';
import { Can } from '@/components/auth/can';
import { usePermissions } from '@/hooks/use-permissions';
import {
  useDynamicStore,
  DynamicJournalEntry,
  DynamicLedgerAccount,
} from '@/hooks/use-dynamic-store';
import { useToast } from '@/components/common/toast-provider';

export default function FinancialLedgerPage() {
  const {
    journalEntries,
    ledgerAccounts,
    reverseJournalEntry,
    postBalancedAdjustment,
    addLedgerAccount,
    updateLedgerAccount,
    deleteLedgerAccount,
    refreshFromBackend,
  } = useDynamicStore();
  const { hasPermission } = usePermissions();
  const { showSuccess, showError } = useToast();

  const canOverrideLedger = hasPermission('ledger:override');
  const canExportLedger = hasPermission('ledger:export') || hasPermission('reports:export');

  const [activeTab, setActiveTab] = useState<'journals' | 'accounts'>('journals');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'accounts') {
        setActiveTab('accounts');
      }
    }
  }, []);

  // Balanced Adjustment Modal state
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [claimNum, setClaimNum] = useState('');
  const [amount, setAmount] = useState('');
  const [debitAccountId, setDebitAccountId] = useState('');
  const [creditAccountId, setCreditAccountId] = useState('');
  const [desc, setDesc] = useState('');
  const [submittingAdjustment, setSubmittingAdjustment] = useState(false);

  // Reversal Modal state
  const [reversingEntry, setReversingEntry] = useState<DynamicJournalEntry | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [submittingReversal, setSubmittingReversal] = useState(false);

  // Account Form
  const [acctNum, setAcctNum] = useState('');
  const [acctName, setAcctName] = useState('');
  const [acctType, setAcctType] = useState<DynamicLedgerAccount['type']>('ASSET');

  const totalDebits = journalEntries
    .filter((e) => e.entryType === 'DEBIT')
    .reduce((sum, e) => sum + e.amount, 0);

  const totalCredits = journalEntries
    .filter((e) => e.entryType === 'CREDIT')
    .reduce((sum, e) => sum + e.amount, 0);

  const isBalanced = Math.abs(totalDebits - totalCredits) < 0.001;

  const handleOpenAddAdjustment = () => {
    setClaimNum('');
    setAmount('');
    setDebitAccountId(ledgerAccounts[0]?.id || '');
    setCreditAccountId(ledgerAccounts[1]?.id || ledgerAccounts[0]?.id || '');
    setDesc('');
    setShowAdjustmentModal(true);
  };

  const handleSaveAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amount);
    if (isNaN(val) || val <= 0) {
      showError('Amount must be strictly positive (> $0.00).');
      return;
    }
    if (!debitAccountId || !creditAccountId) {
      showError('Select both a Debit account and a Credit account.');
      return;
    }
    if (debitAccountId === creditAccountId) {
      showError('Debit account and Credit account must be distinct accounts.');
      return;
    }
    if (!desc.trim()) {
      showError('Audit justification is required for balanced adjusting entries.');
      return;
    }

    setSubmittingAdjustment(true);
    const res = await postBalancedAdjustment({
      claimNumber: claimNum.trim() || undefined,
      description: desc.trim(),
      lines: [
        { accountId: debitAccountId, type: 'DEBIT', amount: val },
        { accountId: creditAccountId, type: 'CREDIT', amount: val },
      ],
    });
    setSubmittingAdjustment(false);

    if (res.ok) {
      showSuccess('Balanced double-entry adjustment posted cleanly.');
      setShowAdjustmentModal(false);
    } else {
      showError(res.error || 'Failed to post balanced adjustment entry.');
    }
  };

  const handleOpenReverseModal = (entry: DynamicJournalEntry) => {
    setReversingEntry(entry);
    setReversalReason('');
  };

  const handleConfirmReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversingEntry) return;
    if (!reversalReason.trim()) {
      showError('A reversal justification reason is required.');
      return;
    }
    setSubmittingReversal(true);
    const res = await reverseJournalEntry(
      reversingEntry.journalId || reversingEntry.id,
      reversalReason.trim(),
    );
    setSubmittingReversal(false);
    if (res.ok) {
      showSuccess(
        `Journal ${reversingEntry.voucherNumber} voided and equal-and-opposite contra reversal posted.`,
      );
      setReversingEntry(null);
    } else {
      showError(res.error || 'Failed to reverse posted journal entry.');
    }
  };

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!acctNum.trim() || !acctName.trim()) return;
    addLedgerAccount({
      accountNumber: acctNum.trim(),
      name: acctName.trim(),
      type: acctType,
      isActive: true,
    });
    setAcctNum('');
    setAcctName('');
    showSuccess(`Chart of Accounts entry ${acctNum} created.`);
  };

  const journalColumns: GridColumn<DynamicJournalEntry>[] = [
    {
      id: 'voucher',
      header: 'Voucher & Date',
      minWidth: 165,
      accessor: (e) => `${e.voucherNumber} ${e.date}`,
      summary: 'count',
      cell: (entry) => (
        <div className="font-mono">
          <span className="block font-bold text-foreground">{entry.voucherNumber}</span>
          <span className="text-[11px] text-muted-foreground">{entry.date}</span>
        </div>
      ),
    },
    {
      id: 'claimNumber',
      header: 'Claim Ref',
      accessor: (e) => e.claimNumber,
      cell: (entry) => <span className="font-mono font-bold text-primary">{entry.claimNumber}</span>,
    },
    {
      id: 'account',
      header: 'Account',
      minWidth: 200,
      accessor: (e) => e.account,
      cell: (entry) => <span className="font-medium text-foreground">{entry.account}</span>,
    },
    {
      id: 'description',
      header: 'Description',
      minWidth: 210,
      accessor: (e) => e.description,
      cell: (entry) => <span className="text-muted-foreground">{entry.description}</span>,
    },
    {
      id: 'entryType',
      header: 'Type',
      align: 'center',
      filterOptions: [
        { label: 'DEBIT', value: 'DEBIT' },
        { label: 'CREDIT', value: 'CREDIT' },
      ],
      accessor: (e) => e.entryType,
      cell: (entry) => (
        <span
          className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
            entry.entryType === 'DEBIT'
              ? 'bg-sky-500/15 text-sky-400'
              : 'bg-emerald-500/15 text-emerald-400'
          }`}
        >
          {entry.entryType}
        </span>
      ),
    },
    {
      id: 'debit',
      header: 'Debit ($)',
      align: 'right',
      accessor: (e) => (e.entryType === 'DEBIT' ? e.amount : 0),
      summary: (rows) => (
        <span className="font-mono">
          ${rows.filter((r) => r.entryType === 'DEBIT').reduce((s, r) => s + r.amount, 0).toFixed(2)}
        </span>
      ),
      cell: (entry) => (
        <span className="font-mono font-bold text-foreground">
          {entry.entryType === 'DEBIT' ? `$${entry.amount.toFixed(2)}` : '—'}
        </span>
      ),
    },
    {
      id: 'credit',
      header: 'Credit ($)',
      align: 'right',
      accessor: (e) => (e.entryType === 'CREDIT' ? e.amount : 0),
      summary: (rows) => (
        <span className="font-mono">
          ${rows.filter((r) => r.entryType === 'CREDIT').reduce((s, r) => s + r.amount, 0).toFixed(2)}
        </span>
      ),
      cell: (entry) => (
        <span className="font-mono font-bold text-foreground">
          {entry.entryType === 'CREDIT' ? `$${entry.amount.toFixed(2)}` : '—'}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Ledger Status',
      align: 'center',
      filterOptions: [
        { label: 'POSTED', value: 'POSTED' },
        { label: 'VOIDED', value: 'VOIDED' },
        { label: 'DRAFT', value: 'DRAFT' },
      ],
      accessor: (e) => e.status || (e.isReconciled ? 'POSTED' : 'DRAFT'),
      cell: (entry) => {
        const status = entry.status || (entry.isReconciled ? 'POSTED' : 'DRAFT');
        return (
          <span
            title={entry.voidReason || 'Immutable posted financial ledger record'}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
              status === 'POSTED'
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-500'
                : status === 'VOIDED'
                  ? 'border-rose-500/20 bg-rose-500/10 text-rose-400'
                  : 'border-amber-500/20 bg-amber-500/10 text-amber-500'
            }`}
          >
            <Lock className="h-2.5 w-2.5" />
            {status}
          </span>
        );
      },
    },
  ];

  const journalActions = (entry: DynamicJournalEntry): GridAction[] => {
    if (!canOverrideLedger) return [];
    const status = entry.status || (entry.isReconciled ? 'POSTED' : 'DRAFT');
    // Posted entries are strictly immutable: only reversal via contra voucher is permitted
    if (status === 'POSTED' && !entry.reversalOfJournalId) {
      return [
        {
          key: 'reverse',
          label: 'Reverse',
          title: 'Reverse Posted Journal (Contra Voucher)',
          icon: RotateCcw,
          tone: 'danger',
          onClick: () => handleOpenReverseModal(entry),
        },
      ];
    }
    return [];
  };

  const accountColumns: GridColumn<DynamicLedgerAccount>[] = [
    {
      id: 'accountNumber',
      header: 'Account #',
      accessor: (a) => a.accountNumber,
      summary: 'count',
      cell: (a) => <span className="font-mono font-bold text-primary">{a.accountNumber}</span>,
    },
    {
      id: 'name',
      header: 'Account Name',
      minWidth: 240,
      accessor: (a) => a.name,
      cell: (a) => <span className="font-semibold text-foreground">{a.name}</span>,
    },
    {
      id: 'type',
      header: 'Type',
      filterOptions: [
        { label: 'ASSET', value: 'ASSET' },
        { label: 'LIABILITY', value: 'LIABILITY' },
        { label: 'EQUITY', value: 'EQUITY' },
        { label: 'REVENUE', value: 'REVENUE' },
        { label: 'EXPENSE', value: 'EXPENSE' },
      ],
      accessor: (a) => a.type,
      cell: (a) => <span className="font-mono">{a.type}</span>,
    },
    {
      id: 'isActive',
      header: 'Active',
      align: 'center',
      filterOptions: [
        { label: 'Active', value: 'Active' },
        { label: 'Disabled', value: 'Disabled' },
      ],
      accessor: (a) => (a.isActive ? 'Active' : 'Disabled'),
      cell: (a) => (
        <button
          type="button"
          disabled={!canOverrideLedger}
          onClick={() => updateLedgerAccount(a.id, { isActive: !a.isActive })}
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold disabled:cursor-not-allowed disabled:opacity-70 ${
            a.isActive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-muted text-muted-foreground'
          }`}
        >
          {a.isActive ? 'Active' : 'Disabled'}
        </button>
      ),
    },
  ];

  const accountActions = (a: DynamicLedgerAccount): GridAction[] =>
    canOverrideLedger
      ? [
          {
            key: 'delete',
            label: 'Delete',
            title: 'Remove Account',
            icon: Trash2,
            tone: 'danger',
            onClick: () => {
              deleteLedgerAccount(a.id);
              showSuccess(`Account ${a.accountNumber} removal requested.`);
            },
          },
        ]
      : [];

  return (
    <RequirePageAccess permission="ledger:read" title="Double-Entry Financial Ledger">
      <div className="space-y-6">
        <Breadcrumb
          title="Double-Entry Financial Ledger"
          items={[{ label: 'Financial' }, { label: 'General Ledger' }]}
        />

        {/* Overview Metric Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <span className="text-xs font-semibold text-muted-foreground">Total Debits</span>
            <div className="mt-1 font-mono text-2xl font-black text-foreground">${totalDebits.toFixed(2)}</div>
            <span className="mt-1 block text-[11px] text-muted-foreground">Incurred claim loss &amp; payable debits</span>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <span className="text-xs font-semibold text-muted-foreground">Total Credits</span>
            <div className="mt-1 font-mono text-2xl font-black text-foreground">${totalCredits.toFixed(2)}</div>
            <span className="mt-1 block text-[11px] text-muted-foreground">Settlement payouts &amp; contra credits</span>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <span className="text-xs font-semibold text-muted-foreground">Ledger Invariant Status</span>
            <div className="mt-1 flex items-center gap-2">
              {isBalanced ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  <span className="font-mono text-lg font-bold text-emerald-500">Balanced ($0.00 Diff)</span>
                </>
              ) : (
                <>
                  <AlertCircle className="h-5 w-5 text-rose-500" />
                  <span className="font-mono text-lg font-bold text-rose-500">
                    Unbalanced (${Math.abs(totalDebits - totalCredits).toFixed(2)})
                  </span>
                </>
              )}
            </div>
            <span className="mt-1 block text-[11px] text-muted-foreground">
              Posted journals are immutable; corrections use contra reversals &amp; balanced adjustments
            </span>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('journals')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                activeTab === 'journals'
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-card text-muted-foreground'
              }`}
            >
              Journal Vouchers ({journalEntries.length})
            </button>
            <button
              onClick={() => setActiveTab('accounts')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-bold ${
                activeTab === 'accounts'
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-card text-muted-foreground'
              }`}
            >
              Chart of Accounts ({ledgerAccounts.length})
            </button>
          </div>
        </div>

        {activeTab === 'journals' && (
          <DataGrid<DynamicJournalEntry>
            title="General Ledger Journal Vouchers"
            subtitle="Immutable double-entry postings, contra reversals, and balanced adjustment entries"
            data={journalEntries}
            columns={journalColumns}
            rowKey={(e) => e.id}
            actions={journalActions}
            selectable={canExportLedger}
            allowExport={canExportLedger}
            pageSize={25}
            exportFileName="omniclaim-gaap-journals"
            searchPlaceholder="Search voucher, claim ref, account..."
            onRefresh={() => refreshFromBackend()}
            toolbar={
              <div className="flex flex-wrap items-center gap-2">
                <Can permission={['ledger:export', 'reports:export']}>
                  <button
                    onClick={() =>
                      showSuccess('GAAP double-entry ledger statement ready via Export menu.')
                    }
                    className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground shadow-sm hover:bg-muted"
                  >
                    <Download className="h-3.5 w-3.5" /> GAAP Ready
                  </button>
                </Can>
                <Can permission="ledger:override">
                  <button
                    onClick={handleOpenAddAdjustment}
                    className="flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground shadow hover:bg-primary/90"
                  >
                    <Plus className="h-3.5 w-3.5" /> Balanced Adjustment
                  </button>
                </Can>
              </div>
            }
          />
        )}

        {activeTab === 'accounts' && (
          <div className="space-y-4">
            <Can permission="ledger:override">
              <form
                onSubmit={handleAddAccount}
                className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 text-xs sm:grid-cols-4"
              >
                <input
                  required
                  placeholder="Account # (e.g. 6010)"
                  value={acctNum}
                  onChange={(e) => setAcctNum(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 font-mono"
                />
                <input
                  required
                  placeholder="Account Name"
                  value={acctName}
                  onChange={(e) => setAcctName(e.target.value)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5"
                />
                <select
                  value={acctType}
                  onChange={(e) => setAcctType(e.target.value as any)}
                  className="rounded-lg border border-border bg-background px-3 py-1.5"
                >
                  <option value="ASSET">ASSET</option>
                  <option value="LIABILITY">LIABILITY</option>
                  <option value="EQUITY">EQUITY</option>
                  <option value="REVENUE">REVENUE</option>
                  <option value="EXPENSE">EXPENSE</option>
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-3 py-1.5 font-bold text-primary-foreground"
                >
                  + Add Account
                </button>
              </form>
            </Can>

            <DataGrid<DynamicLedgerAccount>
              title="Chart of Accounts"
              subtitle="General ledger account master"
              data={ledgerAccounts}
              columns={accountColumns}
              rowKey={(a) => a.id}
              actions={accountActions}
              allowExport={canExportLedger}
              pageSize={25}
              exportFileName="omniclaim-chart-of-accounts"
              searchPlaceholder="Search account #, name, type..."
              onRefresh={() => refreshFromBackend()}
            />
          </div>
        )}

        {/* Balanced Double-Entry Adjustment Modal */}
        {showAdjustmentModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl">
              <h2 className="mb-1 text-lg font-bold text-foreground">
                Post Balanced Double-Entry Adjustment
              </h2>
              <p className="mb-4 text-xs text-muted-foreground">
                Every adjustment posts equal Debit and Credit lines to preserve strict zero-sum GAAP balance.
              </p>

              <form onSubmit={handleSaveAdjustment} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-semibold">Claim Reference # (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. CLM-202611-8401"
                      value={claimNum}
                      onChange={(e) => setClaimNum(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Balanced Amount ($) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-1.5 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-sky-400">Debit Account *</label>
                  <select
                    required
                    value={debitAccountId}
                    onChange={(e) => setDebitAccountId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5"
                  >
                    {ledgerAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.accountNumber} — {a.name} ({a.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-emerald-400">Credit Account *</label>
                  <select
                    required
                    value={creditAccountId}
                    onChange={(e) => setCreditAccountId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5"
                  >
                    {ledgerAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.accountNumber} — {a.name} ({a.type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold">Audit Justification *</label>
                  <textarea
                    rows={2}
                    required
                    placeholder="Reason for adjusting entry..."
                    value={desc}
                    onChange={(e) => setDesc(e.target.value)}
                    className="w-full resize-none rounded-lg border border-border bg-background px-3 py-1.5"
                  />
                </div>

                <div className="flex justify-end gap-3 border-t border-border pt-3">
                  <button
                    type="button"
                    disabled={submittingAdjustment}
                    onClick={() => setShowAdjustmentModal(false)}
                    className="rounded-lg border border-border bg-muted/60 px-4 py-1.5 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingAdjustment}
                    className="rounded-lg bg-primary px-4 py-1.5 font-bold text-primary-foreground disabled:opacity-60"
                  >
                    {submittingAdjustment ? 'Posting...' : 'Post Balanced Entry'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Reverse Posted Journal Modal */}
        {reversingEntry && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-xl border border-rose-500/30 bg-card p-6 shadow-2xl">
              <div className="mb-2 flex items-center gap-2 text-rose-400">
                <RotateCcw className="h-5 w-5" />
                <h2 className="text-lg font-bold text-foreground">
                  Reverse Posted Journal {reversingEntry.voucherNumber}
                </h2>
              </div>
              <p className="mb-4 text-xs text-muted-foreground">
                Posted financial entries cannot be edited or deleted. Reversing marks the original
                journal <strong className="text-rose-400">VOIDED</strong> and posts an equal-and-opposite
                contra voucher automatically.
              </p>

              <form onSubmit={handleConfirmReverse} className="space-y-4 text-xs">
                <div>
                  <label className="mb-1 block font-semibold">Reversal Justification *</label>
                  <textarea
                    rows={3}
                    required
                    placeholder="Explain why this posted journal entry is being reversed..."
                    value={reversalReason}
                    onChange={(e) => setReversalReason(e.target.value)}
                    className="w-full resize-none rounded-lg border border-border bg-background px-3 py-2"
                  />
                </div>

                <div className="flex justify-end gap-3 border-t border-border pt-3">
                  <button
                    type="button"
                    disabled={submittingReversal}
                    onClick={() => setReversingEntry(null)}
                    className="rounded-lg border border-border bg-muted/60 px-4 py-1.5 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReversal}
                    className="rounded-lg bg-rose-600 px-4 py-1.5 font-bold text-white hover:bg-rose-500 disabled:opacity-60"
                  >
                    {submittingReversal ? 'Reversing...' : 'Confirm Contra Reversal'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </RequirePageAccess>
  );
}
