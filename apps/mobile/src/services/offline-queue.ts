export type OfflineQueueStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';

export interface QueuedEvidenceItem {
  id: string;
  idempotencyKey: string;
  claimId: string;
  angleStep: string;
  photoUri: string;
  timestamp: string;
  latitude: number;
  longitude: number;
  isMockLocation: boolean;
  gyroscope: { x: number; y: number; z: number };
  status?: OfflineQueueStatus;
  attempts?: number;
  lastError?: string | null;
  nextRetryAt?: string | null;
}

const STORAGE_KEY = 'omniclaim_mobile_offline_queue_v1';

/**
 * Resolves a persistent key-value store across React Native (AsyncStorage / Expo FileSystem)
 * and Expo Web (localStorage), falling back to an in-memory map only if no storage API exists.
 */
class PersistentStore {
  private static memoryFallback = new Map<string, string>();

  static async getItem(key: string): Promise<string | null> {
    try {
      // Dynamic require so TypeScript / Expo builds without crashing when optional native modules vary
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const asyncStorage = require('@react-native-async-storage/async-storage')?.default;
      if (asyncStorage?.getItem) {
        return await asyncStorage.getItem(key);
      }
    } catch {
      // Not installed or running on web
    }
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
      return (globalThis as any).localStorage.getItem(key);
    }
    return this.memoryFallback.get(key) ?? null;
  }

  static async setItem(key: string, value: string): Promise<void> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const asyncStorage = require('@react-native-async-storage/async-storage')?.default;
      if (asyncStorage?.setItem) {
        await asyncStorage.setItem(key, value);
        return;
      }
    } catch {
      // Fallback
    }
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
      (globalThis as any).localStorage.setItem(key, value);
      return;
    }
    this.memoryFallback.set(key, value);
  }
}

export class OfflineQueueService {
  private static queue: QueuedEvidenceItem[] = [];
  private static hydrated = false;
  private static syncing = false;

  static async ensureHydrated(): Promise<void> {
    if (this.hydrated) return;
    const raw = await PersistentStore.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          // Recover any item left in PROCESSING during an app crash back to PENDING
          this.queue = parsed.map((item) => ({
            ...item,
            status: item.status === 'PROCESSING' ? 'PENDING' : item.status || 'PENDING',
          }));
        }
      } catch {
        this.queue = [];
      }
    }
    this.hydrated = true;
  }

  private static async persist(): Promise<void> {
    await PersistentStore.setItem(STORAGE_KEY, JSON.stringify(this.queue));
  }

  static async enqueue(item: Omit<QueuedEvidenceItem, 'idempotencyKey'> & { idempotencyKey?: string }): Promise<void> {
    await this.ensureHydrated();
    const idempotencyKey = item.idempotencyKey || `${item.claimId}:${item.angleStep}:${item.id}`;
    if (this.queue.some((q) => q.id === item.id || q.idempotencyKey === idempotencyKey)) {
      return;
    }
    this.queue.push({
      ...item,
      idempotencyKey,
      status: 'PENDING',
      attempts: 0,
      lastError: null,
      nextRetryAt: null,
    });
    await this.persist();
  }

  static async getPendingItems(): Promise<QueuedEvidenceItem[]> {
    await this.ensureHydrated();
    return this.queue.filter((i) => i.status !== 'COMPLETED');
  }

  static getPendingCount(): number {
    return this.queue.filter((i) => i.status !== 'COMPLETED').length;
  }

  static async processQueue(
    uploader: (item: QueuedEvidenceItem) => Promise<boolean>,
    maxAttempts = 5,
  ): Promise<number> {
    await this.ensureHydrated();
    if (this.syncing) return 0;
    this.syncing = true;

    let synced = 0;
    try {
      const now = Date.now();
      const updatedQueue: QueuedEvidenceItem[] = [];

      for (const item of this.queue) {
        if (item.status === 'COMPLETED') continue;
        if (item.nextRetryAt && new Date(item.nextRetryAt).getTime() > now) {
          updatedQueue.push(item);
          continue;
        }
        if ((item.attempts || 0) >= maxAttempts) {
          updatedQueue.push({ ...item, status: 'FAILED' });
          continue;
        }

        item.status = 'PROCESSING';
        await this.persist();

        try {
          const ok = await uploader(item);
          if (ok) {
            synced++;
            // Remove confirmed items only after server acknowledgement
          } else {
            const nextAttempts = (item.attempts || 0) + 1;
            const backoffMs = Math.min(300000, Math.pow(2, nextAttempts) * 2000);
            updatedQueue.push({
              ...item,
              status: nextAttempts >= maxAttempts ? 'FAILED' : 'PENDING',
              attempts: nextAttempts,
              lastError: 'Upload rejected or unacknowledged by server.',
              nextRetryAt: new Date(Date.now() + backoffMs).toISOString(),
            });
          }
        } catch (err) {
          const nextAttempts = (item.attempts || 0) + 1;
          const backoffMs = Math.min(300000, Math.pow(2, nextAttempts) * 2000);
          updatedQueue.push({
            ...item,
            status: nextAttempts >= maxAttempts ? 'FAILED' : 'PENDING',
            attempts: nextAttempts,
            lastError: (err as Error).message,
            nextRetryAt: new Date(Date.now() + backoffMs).toISOString(),
          });
        }
      }

      this.queue = updatedQueue;
      await this.persist();
      return synced;
    } finally {
      this.syncing = false;
    }
  }
}
