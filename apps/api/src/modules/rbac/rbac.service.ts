import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { CreateRoleDto, UpdateRoleDto, AssignPermissionsDto, AssignRolesDto } from './dto/rbac.dto';
import { CreatePermissionDto } from './dto/permission.dto';
import { DependencyConflictException } from '../../common/exceptions/dependency-conflict.exception';

export interface MenuItem {
  id: string;
  title: string;
  navLink?: string;
  icon?: string;
  requiredPermission?: string;
  badgeName?: string;
  badgeColor?: string;
  children?: MenuItem[];
}

export interface ModulePermissionsGroup {
  groupName: string;
  module: string;
  displayName: string;
  description: string;
  permissions: Array<{ id: string; slug: string; action: string; description: string }>;
}

@Injectable()
export class RbacService {
  private readonly logger = new Logger(RbacService.name);

  // Full enterprise master menu navigation tree matching college erp module_master menu
  private readonly masterNavigationMenu: MenuItem[] = [/* ...existing menu... */];

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async listAllPermissions() {
    const permissions = await this.prisma.moduleMaster.findMany({
      where: { type: '3' },
      include: { parent: { include: { parent: true } } },
      orderBy: { slug: 'asc' },
    });
    return permissions.map((p) => {
      const slug = p.slug || '';
      const parts = slug.split(':');
      return {
        id: p.id,
        slug,
        name: p.name,
        groupName: p.parent?.parent?.name || 'Operations',
        module: (p.parent?.name || parts[0] || 'GENERAL').toUpperCase(),
        action: (p.label || parts[1] || 'ACCESS').replace(/_/g, ' ').toUpperCase(),
        description: p.description || p.name,
      };
    });
  }

  async createPermission(dto: CreatePermissionDto) {
    const existing = await this.prisma.moduleMaster.findFirst({
      where: { OR: [{ slug: dto.slug.toLowerCase() }] },
    });
    if (existing) {
      throw new BadRequestException(`Permission slug '${dto.slug}' already exists`);
    }

    const cleanMod = dto.module.trim().toUpperCase();
    const modSlug = `module:${cleanMod.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    let modNode = await this.prisma.moduleMaster.findUnique({ where: { slug: modSlug } });
    if (!modNode) {
      const groupNode = await this.prisma.moduleMaster.upsert({
        where: { slug: 'group:operations' },
        update: {},
        create: { name: 'Operations', label: 'Operations', slug: 'group:operations', type: '1', level: 1 },
      });
      modNode = await this.prisma.moduleMaster.create({
        data: { name: cleanMod, label: cleanMod, slug: modSlug, type: '2', level: 2, parentId: groupNode.id },
      });
    }

    const permission = await this.prisma.moduleMaster.create({
      data: {
        slug: dto.slug.toLowerCase(),
        name: dto.displayName,
        label: dto.slug.split(':')[1] || dto.slug,
        description: dto.description,
        type: '3',
        level: 3,
        parentId: modNode.id,
      },
      include: { parent: { include: { parent: true } } },
    });

    await this.redis.deletePattern('user_permissions:*');
    return permission;
  }

  async getUserPermissions(userId: string): Promise<string[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: {
                    moduleMaster: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!user) return [];
    if (user.isSuperAdmin || user.roles.some((ur) => ur.role.slug === 'SUPER_ADMIN' || ur.role.isSystemAdmin)) {
      return ['*'];
    }
    const set = new Set<string>();
    for (const ur of user.roles) {
      for (const rp of ur.role.permissions) {
        if (rp.moduleMaster && rp.moduleMaster.slug) {
          set.add(rp.moduleMaster.slug);
        }
      }
    }
    return Array.from(set);
  }

  async getNavigationMenuForUser(userId: string) {
    const perms = await this.getUserPermissions(userId);
    const items = await this.prisma.dynamicMenuItem.findMany({
      where: { isVisible: true },
      orderBy: { sortOrder: 'asc' },
    });
    if (perms.includes('*')) return items;
    return items.filter((m) => !m.requiredPermission || perms.includes(m.requiredPermission));
  }

  async listRoles(search?: string) {
    return this.prisma.role.findMany({
      where: search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { slug: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: {
        _count: { select: { users: true, permissions: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async getRoleById(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { permissions: { include: { moduleMaster: true } } },
    });
    if (!role) throw new NotFoundException(`Role ${id} not found.`);
    return role;
  }

  async createRole(dto: CreateRoleDto) {
    const role = await this.prisma.role.create({
      data: {
        name: dto.name,
        slug: dto.slug.toUpperCase(),
        description: dto.description || dto.name,
        isSystem: false,
      },
    });
    if (dto.permissionSlugs?.length) {
      await this.assignPermissionsToRole(role.id, { permissionSlugs: dto.permissionSlugs });
    }
    return role;
  }

  async updateRole(id: string, dto: UpdateRoleDto) {
    return this.prisma.role.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
      },
    });
  }

  async deleteRole(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { _count: { select: { users: true } } },
    });
    if (!role) throw new NotFoundException(`Role ${id} not found.`);
    if (role.isSystem) throw new BadRequestException('System roles cannot be deleted.');
    if (role._count.users > 0) {
      throw new DependencyConflictException({
        parentType: 'Role',
        parentId: id,
        parentName: role.name,
        childType: 'Assigned Users',
        childCount: role._count.users,
        childManagementPath: '/master-setup/users',
      });
    }
    await this.prisma.role.delete({ where: { id } });
    return { success: true, deletedId: id };
  }

  async listGroupedPermissions(): Promise<ModulePermissionsGroup[]> {
    const all = await this.prisma.moduleMaster.findMany({
      where: { type: '3' },
      include: { parent: { include: { parent: true } } },
      orderBy: [{ slug: 'asc' }],
    });
    const map = new Map<string, ModulePermissionsGroup>();
    for (const p of all) {
      const slug = p.slug || '';
      const mod = (p.parent?.name || slug.split(':')[0] || 'GENERAL').toUpperCase();
      const groupName = p.parent?.parent?.name || 'Operations';
      const key = `${groupName}::${mod}`;
      if (!map.has(key)) {
        map.set(key, {
          groupName,
          module: mod,
          displayName: mod,
          description: `${mod} permissions`,
          permissions: [],
        });
      }
      map.get(key)!.permissions.push({
        id: p.id,
        slug,
        action: p.label || slug.split(':')[1] || slug,
        description: p.description || p.name,
      });
    }
    return Array.from(map.values());
  }

  async listModuleHierarchy() {
    const nodes = await this.prisma.moduleMaster.findMany({
      where: { status: '1' },
      orderBy: [{ level: 'asc' }, { name: 'asc' }],
    });
    const byId = new Map<string, any>();
    for (const n of nodes) {
      byId.set(n.id, { ...n, children: [] });
    }
    const roots: any[] = [];
    for (const n of nodes) {
      const item = byId.get(n.id);
      if (n.parentId && byId.has(n.parentId)) {
        byId.get(n.parentId).children.push(item);
      } else {
        roots.push(item);
      }
    }
    return { data: roots };
  }

  async assignPermissionsToRole(roleId: string, dto: AssignPermissionsDto) {
    const role = await this.prisma.role.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundException(`Role ${roleId} not found.`);
    const perms = await this.prisma.moduleMaster.findMany({
      where: { slug: { in: dto.permissionSlugs || [] } },
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      if (perms.length > 0) {
        await tx.rolePermission.createMany({
          data: perms.map((p) => ({ roleId, moduleMasterId: p.id })),
        });
      }
    });
    await this.redis.deletePattern('user_permissions:*');
    return { success: true, assignedCount: perms.length };
  }

  async listUsers() {
    return this.prisma.user.findMany({
      include: { roles: { include: { role: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async assignRolesToUser(userId: string, dto: AssignRolesDto) {
    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId } });
      if (dto.roleIds?.length) {
        await tx.userRole.createMany({
          data: dto.roleIds.map((roleId) => ({ userId, roleId })),
        });
      }
      await tx.user.update({
        where: { id: userId },
        data: { tokenVersion: { increment: 1 } },
      });
    });
    await Promise.all([
      this.redis.del(`user_permissions:${userId}`),
      this.redis.del(`user_session_state:${userId}`),
    ]);
    return { success: true };
  }
}
