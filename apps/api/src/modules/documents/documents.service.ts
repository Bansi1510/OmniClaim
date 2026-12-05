import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly storageService: StorageService,
  ) {}

  async listDocuments(entityType?: string, entityId?: string) {
    return this.prisma.managedDocument.findMany({
      where: {
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
      },
      include: { versions: { orderBy: { versionNumber: 'desc' } } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
  }

  async uploadDocument(
    userId: string,
    dto: {
      entityType: string;
      entityId: string;
      title: string;
      category: string;
      fileName: string;
      base64Content: string;
      expiresAt?: string;
    },
  ) {
    if (!dto.title || !dto.entityId || !dto.base64Content) {
      throw new BadRequestException('entityId, title, and base64Content are required.');
    }

    const stored = await this.storageService.storeImmutableBase64({
      namespace: 'managed-documents',
      ownerId: dto.entityId,
      objectId: `doc-${Date.now()}`,
      base64Input: dto.base64Content,
      allowPdf: true,
    });

    const doc = await this.prisma.managedDocument.create({
      data: {
        entityType: dto.entityType || 'CLAIM',
        entityId: dto.entityId,
        title: dto.title,
        category: dto.category || 'OTHER',
        currentVersion: 1,
        status: 'PENDING',
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        retentionUntil: new Date(Date.now() + 7 * 365 * 86400 * 1000),
        uploadedById: userId,
        versions: {
          create: {
            versionNumber: 1,
            fileName: dto.fileName || stored.storageKey.split('/').pop() || 'document',
            mimeType: stored.mimeType,
            sizeBytes: stored.fileSizeBytes,
            storageKey: stored.storageKey,
            sha256Checksum: stored.checksumSha256,
            uploadedById: userId,
          },
        },
      },
      include: { versions: true },
    });

    await this.auditService.recordActivity({
      userId,
      action: 'DOCUMENT_UPLOADED',
      entityType: 'ManagedDocument',
      entityId: doc.id,
      metadata: { title: doc.title, version: 1, sha256: stored.checksumSha256 },
    });

    return doc;
  }

  async addNewVersion(
    userId: string,
    documentId: string,
    dto: { fileName: string; base64Content: string },
  ) {
    const existing = await this.prisma.managedDocument.findUnique({ where: { id: documentId } });
    if (!existing) throw new NotFoundException('Managed document not found.');

    const nextVersion = existing.currentVersion + 1;
    const stored = await this.storageService.storeImmutableBase64({
      namespace: 'managed-documents',
      ownerId: existing.entityId,
      objectId: `doc-${documentId}-v${nextVersion}`,
      base64Input: dto.base64Content,
      allowPdf: true,
    });

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.documentVersion.create({
        data: {
          documentId,
          versionNumber: nextVersion,
          fileName: dto.fileName || `v${nextVersion}`,
          mimeType: stored.mimeType,
          sizeBytes: stored.fileSizeBytes,
          storageKey: stored.storageKey,
          sha256Checksum: stored.checksumSha256,
          uploadedById: userId,
        },
      });
      return tx.managedDocument.update({
        where: { id: documentId },
        data: { currentVersion: nextVersion, status: 'PENDING', verifiedById: null, verifiedAt: null },
        include: { versions: { orderBy: { versionNumber: 'desc' } } },
      });
    });

    await this.auditService.recordActivity({
      userId,
      action: 'DOCUMENT_VERSION_ADDED',
      entityType: 'ManagedDocument',
      entityId: documentId,
      metadata: { version: nextVersion, sha256: stored.checksumSha256 },
    });

    return updated;
  }

  async verifyDocument(
    userId: string,
    documentId: string,
    dto: { status: 'VERIFIED' | 'REJECTED'; rejectionReason?: string },
  ) {
    const existing = await this.prisma.managedDocument.findUnique({ where: { id: documentId } });
    if (!existing) throw new NotFoundException('Managed document not found.');
    if (dto.status === 'REJECTED' && !dto.rejectionReason) {
      throw new BadRequestException('rejectionReason is required when rejecting a document.');
    }

    const updated = await this.prisma.managedDocument.update({
      where: { id: documentId },
      data: {
        status: dto.status,
        verifiedById: userId,
        verifiedAt: new Date(),
        rejectionReason: dto.status === 'REJECTED' ? dto.rejectionReason : null,
      },
      include: { versions: { orderBy: { versionNumber: 'desc' } } },
    });

    await this.auditService.recordActivity({
      userId,
      action: `DOCUMENT_${dto.status}`,
      entityType: 'ManagedDocument',
      entityId: documentId,
      metadata: { rejectionReason: dto.rejectionReason || null },
    });

    return updated;
  }
}
