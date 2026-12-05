import { Controller, Get, Post, Param, Query, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DocumentsService } from './documents.service';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Document Management System')
@ApiBearerAuth()
@Controller('api/v1/documents')
@UseGuards(DynamicPermissionsGuard)
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @RequirePermissions('documents:read')
  @ApiOperation({ summary: 'List managed documents with immutable version history' })
  list(@Query('entityType') entityType?: string, @Query('entityId') entityId?: string) {
    return this.documentsService.listDocuments(entityType, entityId);
  }

  @Post()
  @RequirePermissions('documents:verify')
  @ApiOperation({ summary: 'Upload a new managed document (magic-byte & malware validated)' })
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      entityType: string;
      entityId: string;
      title: string;
      category: string;
      fileName: string;
      base64Content: string;
      expiresAt?: string;
    },
  ) {
    return this.documentsService.uploadDocument(user.id, body);
  }

  @Post(':id/versions')
  @RequirePermissions('documents:verify')
  @ApiOperation({ summary: 'Append a new immutable version to an existing document' })
  addVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { fileName: string; base64Content: string },
  ) {
    return this.documentsService.addNewVersion(user.id, id, body);
  }

  @Post(':id/verify')
  @RequirePermissions('documents:verify')
  @ApiOperation({ summary: 'Verify or reject a managed document' })
  verify(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: { status: 'VERIFIED' | 'REJECTED'; rejectionReason?: string },
  ) {
    return this.documentsService.verifyDocument(user.id, id, body);
  }
}
