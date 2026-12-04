/**
 * Centralized Static Error Codes & Standard Error Messages
 *
 * Provides numeric ErrorCode enums and immutable ErrorMessage constants
 * so backend services and frontend views can reuse consistent error messages
 * without duplicating string literals.
 *
 * Shared across @omniclaim/api, @omniclaim/web, and @omniclaim/mobile.
 */

export const ErrorCode = Object.freeze({
  // General & CRUD (1000–1099)
  DUPLICATE_RECORD: 1001,
  RECORD_NOT_FOUND: 1002,
  VALIDATION_FAILED: 1003,
  DEPENDENCY_EXISTS: 1004,
  OPTIMISTIC_LOCK_CONFLICT: 1005,
  IMMUTABLE_RECORD: 1006,
  ARCHIVED_RECORD: 1007,
  OPERATION_NOT_ALLOWED: 1008,

  // Auth & RBAC (2000–2099)
  UNAUTHORIZED: 2001,
  FORBIDDEN: 2002,
  INVALID_CREDENTIALS: 2003,
  ACCOUNT_DEACTIVATED: 2004,
  SESSION_REVOKED: 2005,
  INVALID_REFRESH_TOKEN: 2006,
  PROTECTED_SYSTEM_ACCOUNT: 2007,
  INVALID_HMAC_SIGNATURE: 2008,

  // Claims, Policies & Financial Ledger (3000–3099)
  INACTIVE_OR_ARCHIVED_POLICY: 3001,
  INVALID_FSM_TRANSITION: 3002,
  CLAIM_DELETE_REQUIRES_DRAFT: 3003,
  UNBALANCED_JOURNAL_ENTRY: 3004,
  POSTED_JOURNAL_IMMUTABLE: 3005,
  JOURNAL_ALREADY_VOIDED: 3006,
  AUDIT_LOG_APPEND_ONLY: 3007,
  INVALID_RETENTION_WINDOW: 3008,
  FILE_VALIDATION_FAILED: 3009,
} as const);
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const ErrorMessage = Object.freeze({
  // General & CRUD
  DUPLICATE_RECORD: 'A record with the same unique identifier already exists.',
  RECORD_NOT_FOUND: 'The requested record was not found.',
  VALIDATION_FAILED: 'Input validation failed. Please review the highlighted fields.',
  DEPENDENCY_EXISTS: 'Cannot delete this record while dependent child records exist.',
  OPTIMISTIC_LOCK_CONFLICT: 'Record was modified by another user. Please refresh and retry.',
  IMMUTABLE_RECORD: 'This record is immutable and cannot be modified or deleted.',
  ARCHIVED_RECORD: 'This record is archived and read-only.',
  OPERATION_NOT_ALLOWED: 'This operation is not permitted in the current state.',

  // Auth & RBAC
  UNAUTHORIZED: 'Authentication required. Please sign in to continue.',
  FORBIDDEN: 'Insufficient permissions to perform this action.',
  INVALID_CREDENTIALS: 'Invalid username/email or password.',
  ACCOUNT_DEACTIVATED: 'Account is deactivated. Contact a Super Administrator.',
  SESSION_REVOKED: 'Session has been revoked. Please sign in again.',
  INVALID_REFRESH_TOKEN: 'Refresh token is invalid or expired. Please sign in again.',
  PROTECTED_SYSTEM_ACCOUNT: 'Protected system account cannot be deleted or deactivated.',
  INVALID_HMAC_SIGNATURE: 'Invalid HMAC-SHA256 webhook signature.',

  // Claims, Policies & Financial Ledger
  INACTIVE_OR_ARCHIVED_POLICY: 'Policy is inactive, archived, or lapsed.',
  INVALID_FSM_TRANSITION: 'Illegal claim status transition requested.',
  CLAIM_DELETE_REQUIRES_DRAFT: 'Only empty DRAFT claims can be deleted; archive historical claims instead.',
  UNBALANCED_JOURNAL_ENTRY: 'Double-entry violation: total Debits must equal total Credits.',
  POSTED_JOURNAL_IMMUTABLE: 'Posted or voided financial journal entries cannot be edited or deleted; use a reversal or balanced adjustment.',
  JOURNAL_ALREADY_VOIDED: 'This journal entry has already been voided/reversed.',
  AUDIT_LOG_APPEND_ONLY: 'Audit logs are append-only and cannot be deleted.',
  INVALID_RETENTION_WINDOW: 'Controlled audit archival requires a minimum retention window of 90 days.',
  FILE_VALIDATION_FAILED: 'Uploaded file failed size, type, or integrity validation.',
} as const);
export type ErrorMessageKey = keyof typeof ErrorMessage;

export const ERROR_MESSAGE_BY_CODE: Readonly<Record<ErrorCode, string>> = Object.freeze({
  [ErrorCode.DUPLICATE_RECORD]: ErrorMessage.DUPLICATE_RECORD,
  [ErrorCode.RECORD_NOT_FOUND]: ErrorMessage.RECORD_NOT_FOUND,
  [ErrorCode.VALIDATION_FAILED]: ErrorMessage.VALIDATION_FAILED,
  [ErrorCode.DEPENDENCY_EXISTS]: ErrorMessage.DEPENDENCY_EXISTS,
  [ErrorCode.OPTIMISTIC_LOCK_CONFLICT]: ErrorMessage.OPTIMISTIC_LOCK_CONFLICT,
  [ErrorCode.IMMUTABLE_RECORD]: ErrorMessage.IMMUTABLE_RECORD,
  [ErrorCode.ARCHIVED_RECORD]: ErrorMessage.ARCHIVED_RECORD,
  [ErrorCode.OPERATION_NOT_ALLOWED]: ErrorMessage.OPERATION_NOT_ALLOWED,
  [ErrorCode.UNAUTHORIZED]: ErrorMessage.UNAUTHORIZED,
  [ErrorCode.FORBIDDEN]: ErrorMessage.FORBIDDEN,
  [ErrorCode.INVALID_CREDENTIALS]: ErrorMessage.INVALID_CREDENTIALS,
  [ErrorCode.ACCOUNT_DEACTIVATED]: ErrorMessage.ACCOUNT_DEACTIVATED,
  [ErrorCode.SESSION_REVOKED]: ErrorMessage.SESSION_REVOKED,
  [ErrorCode.INVALID_REFRESH_TOKEN]: ErrorMessage.INVALID_REFRESH_TOKEN,
  [ErrorCode.PROTECTED_SYSTEM_ACCOUNT]: ErrorMessage.PROTECTED_SYSTEM_ACCOUNT,
  [ErrorCode.INVALID_HMAC_SIGNATURE]: ErrorMessage.INVALID_HMAC_SIGNATURE,
  [ErrorCode.INACTIVE_OR_ARCHIVED_POLICY]: ErrorMessage.INACTIVE_OR_ARCHIVED_POLICY,
  [ErrorCode.INVALID_FSM_TRANSITION]: ErrorMessage.INVALID_FSM_TRANSITION,
  [ErrorCode.CLAIM_DELETE_REQUIRES_DRAFT]: ErrorMessage.CLAIM_DELETE_REQUIRES_DRAFT,
  [ErrorCode.UNBALANCED_JOURNAL_ENTRY]: ErrorMessage.UNBALANCED_JOURNAL_ENTRY,
  [ErrorCode.POSTED_JOURNAL_IMMUTABLE]: ErrorMessage.POSTED_JOURNAL_IMMUTABLE,
  [ErrorCode.JOURNAL_ALREADY_VOIDED]: ErrorMessage.JOURNAL_ALREADY_VOIDED,
  [ErrorCode.AUDIT_LOG_APPEND_ONLY]: ErrorMessage.AUDIT_LOG_APPEND_ONLY,
  [ErrorCode.INVALID_RETENTION_WINDOW]: ErrorMessage.INVALID_RETENTION_WINDOW,
  [ErrorCode.FILE_VALIDATION_FAILED]: ErrorMessage.FILE_VALIDATION_FAILED,
});

/**
 * Resolves a standardized message by numeric ErrorCode with optional entity context.
 */
export function getErrorMessage(code: ErrorCode, context?: string): string {
  const base = ERROR_MESSAGE_BY_CODE[code] || ErrorMessage.OPERATION_NOT_ALLOWED;
  return context ? `${base} (${context})` : base;
}
