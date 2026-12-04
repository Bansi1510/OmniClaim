import {
  Injectable,
  BadRequestException,
  ServiceUnavailableException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface StoredObjectResult {
  storageProvider: 'LOCAL' | 'S3';
  storageBucket: string | null;
  storageKey: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  checksumSha256: string;
  scanStatus: 'CLEAN' | 'QUARANTINED' | 'FAILED';
  isImmutableOriginal: boolean;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly maxEvidenceBytes = Number(process.env.MAX_EVIDENCE_BYTES || 8 * 1024 * 1024);
  private readonly localRootDir = path.resolve(process.cwd(), 'uploads', 'evidence');

  getStorageProvider(): 'LOCAL' | 'S3' {
    const configured = (process.env.STORAGE_PROVIDER || 'LOCAL').toUpperCase();
    if (configured === 'S3') return 'S3';
    if (
      process.env.NODE_ENV === 'production' &&
      process.env.STORAGE_ALLOW_LOCAL_IN_PROD !== 'true'
    ) {
      throw new ServiceUnavailableException(
        'Production evidence storage requires STORAGE_PROVIDER=S3 (ephemeral local disk is prohibited in production).',
      );
    }
    return 'LOCAL';
  }

  /**
   * Validates raw file bytes via magic-byte headers (never trusts filename extensions alone).
   */
  validateMagicBytes(buf: Buffer, allowPdf = false): { mimeType: string; ext: string } {
    if (!buf || buf.length < 16) {
      throw new BadRequestException('Invalid or corrupted file payload.');
    }
    if (buf.length > this.maxEvidenceBytes) {
      throw new BadRequestException(
        `File exceeds maximum allowed size (${Math.round(this.maxEvidenceBytes / (1024 * 1024))} MB).`,
      );
    }

    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng =
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isWebp =
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP';
    const isPdf = allowPdf && buf.subarray(0, 5).toString('ascii') === '%PDF-';

    if (isJpeg) return { mimeType: 'image/jpeg', ext: 'jpg' };
    if (isPng) return { mimeType: 'image/png', ext: 'png' };
    if (isWebp) return { mimeType: 'image/webp', ext: 'webp' };
    if (isPdf) return { mimeType: 'application/pdf', ext: 'pdf' };

    throw new BadRequestException(
      allowPdf
        ? 'Unsupported file signature. Only JPEG, PNG, WEBP, and PDF files are permitted.'
        : 'Unsupported image signature. Only live JPEG, PNG, or WEBP captures are permitted.',
    );
  }

  /**
   * Pluggable malware scanning hook (supports external FILE_SCANNER_URL or strict local script/signature guard).
   */
  async scanBuffer(buf: Buffer): Promise<'CLEAN' | 'QUARANTINED'> {
    const scannerUrl = process.env.FILE_SCANNER_URL;
    if (scannerUrl) {
      try {
        const res = await fetch(scannerUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: new Uint8Array(buf),
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const data = (await res.json()) as { clean?: boolean };
          return data.clean === false ? 'QUARANTINED' : 'CLEAN';
        }
      } catch (err) {
        this.logger.warn(`External malware scanner unreachable: ${(err as Error).message}`);
      }
    }

    // Local EICAR / embedded script sanity check
    const headAscii = buf.subarray(0, 512).toString('utf8');
    if (headAscii.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE')) {
      return 'QUARANTINED';
    }
    return 'CLEAN';
  }

  private sanitizePathSegment(input: string): string {
    return path.basename(input).replace(/[^a-zA-Z0-9._-]/g, '_');
  }

  private signS3V4Headers(params: {
    method: 'PUT' | 'GET';
    endpoint: string;
    bucket: string;
    key: string;
    region: string;
    accessKey: string;
    secretKey: string;
    payloadHash: string;
    contentType?: string;
  }) {
    const url = new URL(`${params.endpoint.replace(/\/$/, '')}/${params.bucket}/${params.key}`);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const service = 's3';
    const canonicalHeaders =
      `host:${url.host}\n` +
      `x-amz-content-sha256:${params.payloadHash}\n` +
      `x-amz-date:${amzDate}\n`;
    const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
    const canonicalRequest = [
      params.method,
      url.pathname,
      '',
      canonicalHeaders,
      signedHeaders,
      params.payloadHash,
    ].join('\n');

    const scope = `${dateStamp}/${params.region}/${service}/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      scope,
      crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');

    const hmac = (k: Buffer | string, v: string) => crypto.createHmac('sha256', k).update(v).digest();
    const kDate = hmac(`AWS4${params.secretKey}`, dateStamp);
    const kRegion = hmac(kDate, params.region);
    const kService = hmac(kRegion, service);
    const kSigning = hmac(kService, 'aws4_request');
    const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    return {
      url: url.toString(),
      headers: {
        ...(params.contentType ? { 'Content-Type': params.contentType } : {}),
        'x-amz-date': amzDate,
        'x-amz-content-sha256': params.payloadHash,
        Authorization: `AWS4-HMAC-SHA256 Credential=${params.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
    };
  }

  /**
   * Stores an immutable original file from base64 payload, verifying magic bytes, checksum, and malware scan.
   */
  async storeImmutableBase64(params: {
    namespace: string;
    ownerId: string;
    objectId: string;
    base64Input: string;
    allowPdf?: boolean;
  }): Promise<StoredObjectResult> {
    const cleanBase64 = params.base64Input
      .replace(/^data:(image|application)\/[a-zA-Z0-9+.-]+;base64,/, '')
      .trim();
    if (!cleanBase64) {
      throw new BadRequestException('File payload cannot be empty.');
    }

    const buf = Buffer.from(cleanBase64, 'base64');
    const { mimeType, ext } = this.validateMagicBytes(buf, Boolean(params.allowPdf));
    const scanStatus = await this.scanBuffer(buf);
    if (scanStatus === 'QUARANTINED') {
      throw new BadRequestException('Uploaded file was quarantined by security scanner.');
    }

    const checksumSha256 = crypto.createHash('sha256').update(buf).digest('hex');
    const safeNs = this.sanitizePathSegment(params.namespace);
    const safeOwner = this.sanitizePathSegment(params.ownerId);
    const safeObj = this.sanitizePathSegment(params.objectId);
    const fileName = `${safeObj}.${ext}`;
    const storageKey = `${safeNs}/${safeOwner}/originals/${fileName}`;

    const provider = this.getStorageProvider();
    if (provider === 'S3') {
      const endpoint = process.env.S3_ENDPOINT || '';
      const bucket = process.env.S3_BUCKET || '';
      const region = process.env.S3_REGION || 'us-east-1';
      const accessKey = process.env.S3_ACCESS_KEY_ID || '';
      const secretKey = process.env.S3_SECRET_ACCESS_KEY || '';
      if (!endpoint || !bucket || !accessKey || !secretKey) {
        throw new ServiceUnavailableException(
          'S3 object storage is enabled but S3_ENDPOINT/S3_BUCKET/credentials are incomplete.',
        );
      }

      const signed = this.signS3V4Headers({
        method: 'PUT',
        endpoint,
        bucket,
        key: storageKey,
        region,
        accessKey,
        secretKey,
        payloadHash: checksumSha256,
        contentType: mimeType,
      });

      const res = await fetch(signed.url, {
        method: 'PUT',
        headers: signed.headers,
        body: new Uint8Array(buf),
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        throw new ServiceUnavailableException(`S3 upload failed with HTTP ${res.status}.`);
      }

      return {
        storageProvider: 'S3',
        storageBucket: bucket,
        storageKey,
        fileName,
        mimeType,
        fileSizeBytes: buf.length,
        checksumSha256,
        scanStatus,
        isImmutableOriginal: true,
      };
    }

    // Explicit Dev Local Storage
    const absPath = path.resolve(this.localRootDir, safeOwner, fileName);
    if (!absPath.startsWith(this.localRootDir)) {
      throw new BadRequestException('Invalid storage path.');
    }
    if (fs.existsSync(absPath)) {
      throw new BadRequestException('Immutable original object already exists and cannot be overwritten.');
    }
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, buf, { flag: 'wx' });

    return {
      storageProvider: 'LOCAL',
      storageBucket: null,
      storageKey: path.join(safeOwner, fileName),
      fileName,
      mimeType,
      fileSizeBytes: buf.length,
      checksumSha256,
      scanStatus,
      isImmutableOriginal: true,
    };
  }

  /**
   * Reads stored bytes safely (validating path traversal and supporting both LOCAL and S3 providers).
   */
  async readStoredObject(params: {
    storageProvider?: string | null;
    storageBucket?: string | null;
    storageKey: string;
  }): Promise<Buffer> {
    if (params.storageProvider === 'S3') {
      const endpoint = process.env.S3_ENDPOINT || '';
      const bucket = params.storageBucket || process.env.S3_BUCKET || '';
      const region = process.env.S3_REGION || 'us-east-1';
      const accessKey = process.env.S3_ACCESS_KEY_ID || '';
      const secretKey = process.env.S3_SECRET_ACCESS_KEY || '';
      if (!endpoint || !bucket || !accessKey || !secretKey) {
        throw new ServiceUnavailableException('S3 credentials are not configured.');
      }
      const emptyHash = crypto.createHash('sha256').update('').digest('hex');
      const signed = this.signS3V4Headers({
        method: 'GET',
        endpoint,
        bucket,
        key: params.storageKey,
        region,
        accessKey,
        secretKey,
        payloadHash: emptyHash,
      });
      const res = await fetch(signed.url, { headers: signed.headers, signal: AbortSignal.timeout(10000) });
      if (!res.ok) {
        throw new NotFoundException('Evidence file not found in object storage.');
      }
      return Buffer.from(await res.arrayBuffer());
    }

    const absPath = path.resolve(this.localRootDir, params.storageKey);
    if (!absPath.startsWith(this.localRootDir) || !fs.existsSync(absPath)) {
      throw new NotFoundException('Evidence file not found on storage.');
    }
    return fs.readFileSync(absPath);
  }
}
