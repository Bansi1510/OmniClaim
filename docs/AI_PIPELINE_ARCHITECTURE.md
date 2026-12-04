# OmniClaim Enterprise — AI Pipeline Architecture

## 1. Durable Asynchronous Job Flow

1. **Enqueue (`POST /api/v1/ai-jobs/claims/:claimId/enqueue`):**
   - `AiJobsService` creates a persistent `AiProcessingJob` row in PostgreSQL with a deterministic `idempotencyKey`, `status = QUEUED`, `modelVersion`, and `ruleVersion`.
   - Transitions the claim to `AI_PROCESSING` via `ClaimFsmService`.
   - Dispatches the analysis request (with `jobId`, `idempotencyKey`, `callbackUrl`, evidence URLs, and bill document URLs) to FastAPI `POST /api/v1/analyze/claim`.
2. **Processing & Retries:**
   - Upon HTTP `202` acceptance from FastAPI, the job transitions to `PROCESSING`.
   - On dispatch/execution failure, `recordJobFailure()` applies exponential backoff (`RETRYING`) up to `maxAttempts` (`3`).
   - Once exhausted, the job transitions to `DEAD_LETTER` and automatically moves the claim from `AI_PROCESSING` to `AI_ANALYSIS_FAILED` so adjusters can route it to `MANUAL_REVIEW` or trigger `POST /api/v1/ai-jobs/:id/retry`.
3. **Timeout Reaper:**
   - A background sweep (`reapTimedOutJobs()`, every 60s) detects stale `QUEUED`/`PROCESSING` jobs older than 5 minutes, ensuring no claim remains permanently stuck in `AI_PROCESSING`.

## 2. Idempotent Webhook & Human-in-the-Loop Review

- **Callback (`POST /api/v1/webhooks/ai-completion`):**
  - Verifies timing-safe HMAC-SHA256 signature (`x-omniclaim-signature`).
  - Checks `AiProcessingJob.status === COMPLETED` by `jobId` or `idempotencyKey`; duplicate callbacks return `{ idempotentReplay: true }` without inserting duplicate `DetectedDamage` or `BillLineItem` rows.
  - Preserves immutable raw AI output in `AIDamageAssessment.originalAssessmentJson` separately from adjuster overrides, tagging `modelVersion` and `aiJobId` on `DetectedDamage` and `AIDamageAssessment`.
  - **Confidence Gating:** Computes `avgConfidence` across detected damages. Results with `avgConfidence < 0.75` or `FAILED` status set `requiresHumanReview = true` and route `AI_PROCESSING → MANUAL_REVIEW`; higher-confidence results route to `TRIAGE_PENDING` for adjuster/STP review.
  - AI failures or low-confidence scores **never** automatically reject a claim or execute financial disbursement without authorized approval.
