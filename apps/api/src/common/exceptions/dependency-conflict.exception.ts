import { ConflictException } from '@nestjs/common';

export interface DependencyConflictDetails {
  errorCode: 'DEPENDENCY_EXISTS';
  parentType: string;
  parentId: string;
  parentName: string;
  childType: string;
  childCount: number;
  childManagementPath?: string;
  message: string;
}

export class DependencyConflictException extends ConflictException {
  constructor(params: Omit<DependencyConflictDetails, 'errorCode' | 'message'> & { message?: string }) {
    const defaultMessage =
      `Cannot delete this ${params.parentType} ("${params.parentName}") because it has ${params.childCount} ${params.childType} linked to it.\n\n` +
      `Please remove or reassign these ${params.childType} first. Once all dependent records have been handled, you can delete this ${params.parentType}.`;

    super({
      statusCode: 409,
      errorCode: 'DEPENDENCY_EXISTS',
      parentType: params.parentType,
      parentId: params.parentId,
      parentName: params.parentName,
      childType: params.childType,
      childCount: params.childCount,
      ...(params.childManagementPath ? { childManagementPath: params.childManagementPath } : {}),
      message: params.message || defaultMessage,
    });
  }
}
