# OmniClaim Enterprise — Evidence Storage Architecture

## 1. Storage Abstraction (`StorageModule`)

`apps/api/src/modules/storage/storage.service.ts` provides a unified storage layer separating development and production behavior:

- **Production (`STORAGE_PROVIDER=S3`):** Uses an AWS Signature V4 (`AWS4-HMAC-SHA256`) REST client compatible with AWS S3, Cloudflare R2, MinIO, and LocalStack. In `NODE_ENV=production`, local disk fallback is **disabled by default** (fails closed with `503 ServiceUnavailableException` unless `STORAGE_ALLOW_LOCAL_IN_PROD=true` is explicitly set).
- **Development (`STORAGE_PROVIDER=LOCAL`):** Stores binaries under `uploads/evidence/<claimId>/<evidenceId>.<ext>` using exclusive write (`flag: 'wx'`) so existing originals can never be overwritten.

## 2. File Security & Integrity Controls

- **Magic-Byte Validation:** Inspects raw binary headers (`FF D8 FF` JPEG, `89 50 4E 47` PNG, `RIFF....WEBP` WEBP, optional `%PDF-` PDF) rather than trusting filenames or MIME headers.
- **Size & Path Traversal Guards:** Enforces `MAX_EVIDENCE_BYTES` (default 8 MB) and sanitizes all namespace/owner/object path segments (`path.basename` + canonical prefix containment check).
- **Malware Scanning Hook:** Supports external HTTP scanning (`FILE_SCANNER_URL`) plus local EICAR signature detection; quarantined payloads are rejected before persistence and `scanStatus` (`CLEAN` / `QUARANTINED` / `FAILED`) + `scannedAt` are recorded on `ClaimEvidence`.
- **Immutable Originals & SHA-256 Checksums:** `ClaimEvidence.checksumSha256`, `storageProvider`, `storageBucket`, `isImmutableOriginal`, and optional `processedVariantKey` ensure original evidence is preserved intact and served strictly through RBAC- and ownership-gated endpoints (`GET /api/v1/claims/:id/evidence/:evidenceId/file`).
