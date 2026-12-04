/**
 * Centralized Static Application Messages (Success, Info, Warning & Confirmation)
 *
 * Companion to `error-messages.ts` providing numeric codes and reusable static
 * messages for record creation, updates, archival, authentication, workflows,
 * confirmations, and UI status feedback across @omniclaim/api, @omniclaim/web,
 * and @omniclaim/mobile.
 */

export const SuccessCode = Object.freeze({
  // General CRUD & Lifecycle (100–199)
  RECORD_CREATED: 101,
  RECORD_UPDATED: 102,
  RECORD_DELETED: 103,
  RECORD_ARCHIVED: 104,
  RECORD_RESTORED: 105,
  STATUS_UPDATED: 106,
  DATA_REFRESHED: 107,
  EXPORT_READY: 108,

  // Auth & Security (200–299)
  LOGIN_SUCCESS: 201,
  LOGOUT_SUCCESS: 202,
  SESSIONS_REVOKED_ALL: 203,
  PASSWORD_CHANGED: 204,
  MASTER_PASSWORD_ROTATED: 205,
  PERMISSIONS_ASSIGNED: 206,
  ROLES_ASSIGNED: 207,

  // Claims, Policies, Ledger & Audit (300–399)
  CLAIM_CREATED: 301,
  CLAIM_TRANSITIONED: 302,
  CLAIM_SETTLED: 303,
  EVIDENCE_CAPTURED: 304,
  APPLICATION_SUBMITTED: 305,
  QUOTE_GENERATED: 306,
  QUOTE_ACCEPTED: 307,
  POLICY_ISSUED: 308,
  JOURNAL_POSTED: 309,
  JOURNAL_REVERSED: 310,
  AUDIT_CHAIN_VERIFIED: 311,
  AUDIT_LOGS_ARCHIVED: 312,
  THEME_SAVED: 313,
  NOTIFICATIONS_READ: 314,
} as const);
export type SuccessCode = (typeof SuccessCode)[keyof typeof SuccessCode];

export const SuccessMessage = Object.freeze({
  // General CRUD & Lifecycle
  RECORD_CREATED: 'Record created successfully.',
  RECORD_UPDATED: 'Record updated successfully.',
  RECORD_DELETED: 'Record deleted successfully.',
  RECORD_ARCHIVED: 'Record archived successfully while preserving audit history.',
  RECORD_RESTORED: 'Record restored successfully.',
  STATUS_UPDATED: 'Status updated successfully.',
  DATA_REFRESHED: 'Data synchronized with server.',
  EXPORT_READY: 'Export generated successfully.',

  // Auth & Security
  LOGIN_SUCCESS: 'Signed in successfully.',
  LOGOUT_SUCCESS: 'Signed out successfully.',
  SESSIONS_REVOKED_ALL: 'All active sessions have been revoked across all devices.',
  PASSWORD_CHANGED: 'Password updated successfully. All other active sessions have been revoked.',
  MASTER_PASSWORD_ROTATED: 'Super Master Password updated and active immediately.',
  PERMISSIONS_ASSIGNED: 'Role permissions updated successfully.',
  ROLES_ASSIGNED: 'User roles updated successfully.',

  // Claims, Policies, Ledger & Audit
  CLAIM_CREATED: 'Claim created successfully.',
  CLAIM_TRANSITIONED: 'Claim status transitioned successfully.',
  CLAIM_SETTLED: 'Claim settled and balanced double-entry ledger vouchers posted.',
  EVIDENCE_CAPTURED: 'Evidence uploaded and SHA-256 checksum verified.',
  APPLICATION_SUBMITTED: 'Policy application submitted for underwriting review.',
  QUOTE_GENERATED: 'Insurance quote generated successfully.',
  QUOTE_ACCEPTED: 'Quote accepted. Proceed to payment to issue policy.',
  POLICY_ISSUED: 'Policy issued and activated successfully.',
  JOURNAL_POSTED: 'Balanced double-entry journal voucher posted.',
  JOURNAL_REVERSED: 'Journal voided and equal-and-opposite contra reversal posted.',
  AUDIT_CHAIN_VERIFIED: 'SHA-256 tamper-evident audit chain verified with zero discrepancies.',
  AUDIT_LOGS_ARCHIVED: 'Retention-eligible audit logs marked as archived.',
  THEME_SAVED: 'Theme preferences saved.',
  NOTIFICATIONS_READ: 'Notifications marked as read.',
} as const);

export const InfoCode = Object.freeze({
  LOADING_DATA: 401,
  VERIFYING_SESSION: 402,
  PROCESSING_AI: 403,
  NO_RECORDS_FOUND: 404,
  READ_ONLY_ARCHIVED: 405,
  USER_DEACTIVATED_INSTEAD_OF_DELETE: 406,
  IDEMPOTENT_REPLAY: 407,
} as const);
export type InfoCode = (typeof InfoCode)[keyof typeof InfoCode];

export const InfoMessage = Object.freeze({
  LOADING_DATA: 'Loading latest records from server...',
  VERIFYING_SESSION: 'Verifying authentication session...',
  PROCESSING_AI: 'AI damage detection and OCR analysis in progress...',
  NO_RECORDS_FOUND: 'No matching records found.',
  READ_ONLY_ARCHIVED: 'This record is archived and displayed in read-only mode.',
  USER_DEACTIVATED_INSTEAD_OF_DELETE: 'User has historical records and was deactivated instead of permanently deleted to preserve audit integrity.',
  IDEMPOTENT_REPLAY: 'Duplicate request detected; returning existing processed result.',
} as const);

export const WarningCode = Object.freeze({
  UNSAVED_CHANGES: 501,
  PASSWORD_CHANGE_REQUIRED: 502,
  HIGH_FRAUD_RISK: 503,
  HUMAN_REVIEW_REQUIRED: 504,
  LOCK_HELD_BY_OTHER: 505,
} as const);
export type WarningCode = (typeof WarningCode)[keyof typeof WarningCode];

export const WarningMessage = Object.freeze({
  UNSAVED_CHANGES: 'You have unsaved changes. Please save before leaving.',
  PASSWORD_CHANGE_REQUIRED: 'Please update your temporary password before continuing.',
  HIGH_FRAUD_RISK: 'High fraud risk indicators detected. Manual SIU review recommended.',
  HUMAN_REVIEW_REQUIRED: 'Low-confidence AI output requires human adjuster review.',
  LOCK_HELD_BY_OTHER: 'Another adjuster currently holds an active edit lock on this claim.',
} as const);

export const ConfirmMessage = Object.freeze({
  DELETE_DRAFT: 'Are you sure you want to permanently delete this draft record? This action cannot be undone.',
  ARCHIVE_RECORD: 'Are you sure you want to archive this record? Historical audit and financial data will be preserved.',
  DEACTIVATE_USER: 'Are you sure you want to deactivate this user and revoke all active sessions?',
  REVERSE_JOURNAL: 'Reversing this posted journal will mark it VOIDED and post an equal-and-opposite contra entry. Continue?',
  LOGOUT_ALL: 'This will sign you out across all browsers and devices. Continue?',
} as const);

export const SUCCESS_MESSAGE_BY_CODE: Readonly<Record<SuccessCode, string>> = Object.freeze({
  [SuccessCode.RECORD_CREATED]: SuccessMessage.RECORD_CREATED,
  [SuccessCode.RECORD_UPDATED]: SuccessMessage.RECORD_UPDATED,
  [SuccessCode.RECORD_DELETED]: SuccessMessage.RECORD_DELETED,
  [SuccessCode.RECORD_ARCHIVED]: SuccessMessage.RECORD_ARCHIVED,
  [SuccessCode.RECORD_RESTORED]: SuccessMessage.RECORD_RESTORED,
  [SuccessCode.STATUS_UPDATED]: SuccessMessage.STATUS_UPDATED,
  [SuccessCode.DATA_REFRESHED]: SuccessMessage.DATA_REFRESHED,
  [SuccessCode.EXPORT_READY]: SuccessMessage.EXPORT_READY,
  [SuccessCode.LOGIN_SUCCESS]: SuccessMessage.LOGIN_SUCCESS,
  [SuccessCode.LOGOUT_SUCCESS]: SuccessMessage.LOGOUT_SUCCESS,
  [SuccessCode.SESSIONS_REVOKED_ALL]: SuccessMessage.SESSIONS_REVOKED_ALL,
  [SuccessCode.PASSWORD_CHANGED]: SuccessMessage.PASSWORD_CHANGED,
  [SuccessCode.MASTER_PASSWORD_ROTATED]: SuccessMessage.MASTER_PASSWORD_ROTATED,
  [SuccessCode.PERMISSIONS_ASSIGNED]: SuccessMessage.PERMISSIONS_ASSIGNED,
  [SuccessCode.ROLES_ASSIGNED]: SuccessMessage.ROLES_ASSIGNED,
  [SuccessCode.CLAIM_CREATED]: SuccessMessage.CLAIM_CREATED,
  [SuccessCode.CLAIM_TRANSITIONED]: SuccessMessage.CLAIM_TRANSITIONED,
  [SuccessCode.CLAIM_SETTLED]: SuccessMessage.CLAIM_SETTLED,
  [SuccessCode.EVIDENCE_CAPTURED]: SuccessMessage.EVIDENCE_CAPTURED,
  [SuccessCode.APPLICATION_SUBMITTED]: SuccessMessage.APPLICATION_SUBMITTED,
  [SuccessCode.QUOTE_GENERATED]: SuccessMessage.QUOTE_GENERATED,
  [SuccessCode.QUOTE_ACCEPTED]: SuccessMessage.QUOTE_ACCEPTED,
  [SuccessCode.POLICY_ISSUED]: SuccessMessage.POLICY_ISSUED,
  [SuccessCode.JOURNAL_POSTED]: SuccessMessage.JOURNAL_POSTED,
  [SuccessCode.JOURNAL_REVERSED]: SuccessMessage.JOURNAL_REVERSED,
  [SuccessCode.AUDIT_CHAIN_VERIFIED]: SuccessMessage.AUDIT_CHAIN_VERIFIED,
  [SuccessCode.AUDIT_LOGS_ARCHIVED]: SuccessMessage.AUDIT_LOGS_ARCHIVED,
  [SuccessCode.THEME_SAVED]: SuccessMessage.THEME_SAVED,
  [SuccessCode.NOTIFICATIONS_READ]: SuccessMessage.NOTIFICATIONS_READ,
});

export function getSuccessMessage(code: SuccessCode, entityLabel?: string): string {
  const base = SUCCESS_MESSAGE_BY_CODE[code] || SuccessMessage.RECORD_UPDATED;
  return entityLabel ? `${entityLabel}: ${base}` : base;
}
