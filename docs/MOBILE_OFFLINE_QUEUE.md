# Mobile Offline Queue (`apps/mobile/src/services/offline-queue.ts`)

- **Storage:** `PersistentStorageAdapter` supporting `@react-native-async-storage/async-storage` (native), `localStorage` (Expo Web), and an isolated in-memory fallback for headless Jest tests.
- **Reliability:** `idempotencyKey` deduplication (`claimId:angleStep:id`), `PENDING` / `PROCESSING` / `COMPLETED` / `FAILED` states, exponential backoff (`Math.min(300000, 2^attempts * 1000)` up to 5 retries), and automatic `PROCESSING → PENDING` recovery on app restart (`hydrate()`).
- **Upload Safety:** Queued evidence items are removed only after confirmed `uploader(item) === true` server acknowledgement.
