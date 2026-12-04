import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { RbacService } from './rbac.service';
import { CreateRoleDto, UpdateRoleDto, AssignPermissionsDto, AssignRolesDto } from './dto/rbac.dto';
import { CreatePermissionDto } from './dto/permission.dto';
import { DynamicPermissionsGuard } from '../../common/guards/dynamic-permissions.guard';
import { RequirePermissions } from '../../common/decorators/require-permissions.decorator';
import { CurrentUser, AuthenticatedUser } from '../../common/decorators/current-user.decorator';

@ApiTags('RBAC & Dynamic Navigation (Exact College ERP Contract)')
@Controller('api/v1/rbac')
@UseGuards(DynamicPermissionsGuard)
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @Get('navigation-menu')
  @ApiOperation({ summary: 'Get dynamic navigation menu filtered by user permissions (college erp GET /menu)' })
  async getNavigationMenu(@CurrentUser() user?: AuthenticatedUser) {
    if (!user?.id) {
      throw new UnauthorizedException('Valid Bearer JWT token is required.');
    }
    return this.rbacService.getNavigationMenuForUser(user.id);
  }

  @Get('permissions/master')
  @RequirePermissions('rbac:roles_create')
  @ApiOperation({ summary: 'List all permissions (Permission Master)' })
  async getMasterPermissions() {
    return this.rbacService.listAllPermissions();
  }

  @Post('permissions')
  @RequirePermissions('rbac:roles_create')
  @ApiOperation({ summary: 'Create a new permission entry in Master' })
  async createPermission(@Body() dto: CreatePermissionDto) {
    return this.rbacService.createPermission(dto);
  }

  @Get('roles')
  @RequirePermissions('rbac:roles_create')
  @ApiOperation({ summary: 'List all roles with user counts and permission counts' })
  @ApiQuery({ name: 'search', required: false, type: String })
  async getRoles(@Query('search') search?: string) {
    return this.rbacService.listRoles(search);
  }

  @Get('roles/:id')
  @RequirePermissions('rbac:roles_create')
  @ApiOperation({ summary: 'Get single role details and its assigned permissions' })
  async getRole(@Param('id') id: string) {
    return this.rbacService.getRoleById(id);
  }

  @Post('roles')
  @RequirePermissions('rbac:roles_create')
  @ApiOperation({ summary: 'Create a new custom runtime role' })
  async createRole(@Body() dto: CreateRoleDto) {
    return this.rbacService.createRole(dto);
  }

  @Patch('roles/:id')
  @RequirePermissions('rbac:roles_update')
  @ApiOperation({ summary: 'Update custom role name or description' })
  async updateRole(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    return this.rbacService.updateRole(id, dto);
  }

  @Delete('roles/:id')
  @RequirePermissions('rbac:roles_delete')
  @ApiOperation({ summary: 'Delete a non-system custom role' })
  async deleteRole(@Param('id') id: string) {
    return this.rbacService.deleteRole(id);
  }

  @Get('permissions')
  @ApiOperation({ summary: 'List all granular system permissions grouped by Module (for Accordion Rights view)' })
  async getPermissions() {
    return this.rbacService.listGroupedPermissions();
  }

  @Get('modules')
  @ApiOperation({ summary: 'Return hierarchical Group -> Module -> Right tree from ModuleMaster' })
  async getModules() {
    return this.rbacService.listModuleHierarchy();
  }

  @Get('roles/:id/permissions')
  @RequirePermissions('rbac:roles_update')
  @ApiOperation({ summary: 'Get assigned permissions for a given role (college erp GET /permission/:roleId)' })
  async getRolePermissions(@Param('id') id: string) {
    return this.rbacService.getRoleById(id);
  }

  @Post('roles/:id/permissions')
  @RequirePermissions('rbac:roles_update')
  @ApiOperation({ summary: 'Assign / replace rights for a role (college erp POST /permission/:roleId)' })
  async assignPermissions(
    @Param('id') id: string,
    @Body() dto: AssignPermissionsDto,
  ) {
    return this.rbacService.assignPermissionsToRole(id, dto);
  }

  @Get('user-permissions')
  @ApiOperation({ summary: 'Get current logged-in user permissions array (college erp GET /permission)' })
  async getCurrentUserPermissions(@CurrentUser() user?: AuthenticatedUser) {
    if (!user?.id) {
      throw new UnauthorizedException('Valid Bearer JWT token is required.');
    }
    return this.rbacService.getUserPermissions(user.id);
  }

  @Get('users')
  @RequirePermissions('rbac:users_assign')
  @ApiOperation({ summary: 'List users with their assigned roles' })
  async listUsers() {
    return this.rbacService.listUsers();
  }

  @Post('users/:id/roles')
  @RequirePermissions('rbac:users_assign')
  @ApiOperation({ summary: 'Assign or revoke roles from a user' })
  async assignUserRoles(
    @Param('id') id: string,
    @Body() dto: AssignRolesDto,
  ) {
    return this.rbacService.assignRolesToUser(id, dto);
  }
}
