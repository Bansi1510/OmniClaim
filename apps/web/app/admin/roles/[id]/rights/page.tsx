'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Breadcrumb } from '@/components/common/breadcrumb';
import { useDynamicStore } from '@/hooks/use-dynamic-store';
import { usePermissions } from '@/hooks/use-permissions';
import { Can } from '@/components/auth/can';
import { RequirePageAccess } from '@/components/auth/require-page-access';
import {
  Shield,
  ChevronDown,
  ChevronRight,
  Save,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Search,
  ChevronsDownUp,
  ChevronsUpDown,
} from 'lucide-react';

function formatPermissionTitle(slug: string, fallbackAction?: string): string {
  const actionPart = slug.includes(':') ? slug.split(':')[1] : fallbackAction || slug;
  return actionPart
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function RoleRightsAssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  const unwrappedParams = React.use(params);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { roles, permissionsCatalog, updateRolePermissions } = useDynamicStore();
  const { hasAnyPermission } = usePermissions();
  const canEditRights = hasAnyPermission(['rbac:roles_assign', 'rbac:roles_update']);

  const targetRole = useMemo(
    () =>
      roles.find((r) => r.id === unwrappedParams.id || r.slug === searchParams.get('slug')) ||
      roles[0],
    [roles, unwrappedParams.id, searchParams]
  );

  const roleName = targetRole?.name || searchParams.get('name') || 'Role';
  const roleSlug = targetRole?.slug || searchParams.get('slug') || 'ROLE';

  const [searchQuery, setSearchQuery] = useState('');

  const groupSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const groups = new Map<string, Map<string, typeof permissionsCatalog>>();

    for (const p of permissionsCatalog) {
      if (q) {
        const hay = `${p.groupName || ''} ${p.module || ''} ${p.slug} ${p.action || ''} ${p.description || ''}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      const mod = p.module || 'GENERAL';
      const groupName = p.groupName || 'Operations';
      if (!groups.has(groupName)) {
        groups.set(groupName, new Map());
      }
      const modMap = groups.get(groupName)!;
      if (!modMap.has(mod)) {
        modMap.set(mod, []);
      }
      modMap.get(mod)!.push(p);
    }

    const orderedNames = [
      'Operations',
      'Administration',
      ...Array.from(groups.keys()).filter((g) => g !== 'Operations' && g !== 'Administration'),
    ];
    return orderedNames
      .filter((g) => groups.has(g))
      .map((groupName) => {
        const modMap = groups.get(groupName)!;
        const modules = Array.from(modMap.entries()).map(([module, permissions]) => ({
          module,
          permissions,
        }));
        const allPermissions = modules.flatMap((m) => m.permissions);
        return { groupName, modules, allPermissions };
      });
  }, [permissionsCatalog, searchQuery]);

  const [selectedSlugs, setSelectedSlugs] = useState<Set<string>>(new Set());
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!targetRole) return;
    if (targetRole.permissions.includes('*')) {
      setSelectedSlugs(new Set(permissionsCatalog.map((p) => p.slug)));
    } else {
      setSelectedSlugs(new Set(targetRole.permissions));
    }
    setIsDirty(false);
  }, [targetRole, permissionsCatalog]);

  const toggleGroup = (groupName: string) => {
    setOpenGroups((prev) => ({ ...prev, [groupName]: !(prev[groupName] ?? true) }));
  };

  const toggleModule = (modKey: string) => {
    setOpenModules((prev) => ({ ...prev, [modKey]: !(prev[modKey] ?? false) }));
  };

  const setAllExpanded = (expanded: boolean) => {
    const nextGroups: Record<string, boolean> = {};
    const nextMods: Record<string, boolean> = {};
    for (const g of groupSections) {
      nextGroups[g.groupName] = expanded;
      for (const m of g.modules) {
        nextMods[`${g.groupName}::${m.module}`] = expanded;
      }
    }
    setOpenGroups(nextGroups);
    setOpenModules(nextMods);
  };

  const handleToggleSingle = (slug: string) => {
    if (!canEditRights) return;
    setIsDirty(true);
    setSelectedSlugs((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const handleToggleAll = (perms: typeof permissionsCatalog) => {
    if (!canEditRights) return;
    setIsDirty(true);
    const allSlugs = perms.map((p) => p.slug);
    const allSelected = allSlugs.every((s) => selectedSlugs.has(s));

    setSelectedSlugs((prev) => {
      const next = new Set(prev);
      if (allSelected) allSlugs.forEach((s) => next.delete(s));
      else allSlugs.forEach((s) => next.add(s));
      return next;
    });
  };

  const handleSave = () => {
    if (!targetRole) return;
    const nextPerms =
      targetRole.slug === 'SUPER_ADMIN' ? ['*'] : Array.from(selectedSlugs);
    updateRolePermissions(targetRole.id, nextPerms);
    setToastMessage(`Rights for '${roleName}' updated live! Redirecting to Roles...`);
    setIsDirty(false);
    setTimeout(() => {
      router.push('/admin/roles');
    }, 600);
  };

  return (
    <RequirePageAccess
      permission={['rbac:roles_read', 'rbac:roles_assign', 'rbac:roles_update']}
      title="Assign Role Rights"
    >
      <div className="pb-24 space-y-5">
        <Breadcrumb
          title={`Assign Rights: ${roleName}`}
          items={[{ label: 'Setup' }, { label: 'Role & Rights', href: '/admin/roles' }]}
        />

        {/* Role Summary + Search & Expand Controls */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <Shield className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-bold text-foreground">{roleName}</h2>
                <span className="rounded bg-primary/10 border border-primary/30 px-2 py-0.5 text-xs font-mono font-bold text-primary">
                  {roleSlug}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Expand any category or module dropdown below to assign granular permissions.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-lg border border-border bg-muted/40 px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                Authorized:{' '}
                <span className="text-primary font-mono font-bold">
                  {selectedSlugs.size} / {permissionsCatalog.length}
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter modules or rights (e.g. claims, garages)..."
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAllExpanded(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                <ChevronsUpDown className="h-3.5 w-3.5" />
                Expand All
              </button>
              <button
                type="button"
                onClick={() => setAllExpanded(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
              >
                <ChevronsDownUp className="h-3.5 w-3.5" />
                Collapse All
              </button>
            </div>
          </div>
        </div>

        {toastMessage && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 text-xs font-semibold text-emerald-600">
            <CheckCircle2 className="h-4 w-4" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Clean Collapsible Dropdown Hierarchy: Group -> Module -> Rights */}
        <div className="space-y-4">
          {groupSections.map((group) => {
            const isGroupOpen = searchQuery ? true : (openGroups[group.groupName] ?? true);
            const groupSlugs = group.allPermissions.map((p) => p.slug);
            const groupSelectedCount = groupSlugs.filter((s) => selectedSlugs.has(s)).length;
            const groupAllSelected = groupSlugs.length > 0 && groupSelectedCount === groupSlugs.length;
            const groupSomeSelected = groupSelectedCount > 0 && !groupAllSelected;

            return (
              <div key={group.groupName} className="rounded-xl border border-border bg-card shadow-sm overflow-hidden">
                {/* Level 1: Group Dropdown Header */}
                <div
                  onClick={() => toggleGroup(group.groupName)}
                  className="flex items-center justify-between px-4 py-3.5 bg-muted/50 border-b border-border cursor-pointer select-none hover:bg-muted/70 transition"
                >
                  <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      id={`select-group-${group.groupName}`}
                      checked={groupAllSelected}
                      disabled={!canEditRights}
                      ref={(el) => {
                        if (el) el.indeterminate = groupSomeSelected;
                      }}
                      onChange={() => handleToggleAll(group.allPermissions)}
                      className="h-4 w-4 rounded border-border text-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <label
                      htmlFor={`select-group-${group.groupName}`}
                      className="font-bold text-sm text-foreground cursor-pointer hover:text-primary"
                    >
                      {group.groupName}
                    </label>
                    <span className="rounded-full bg-background border border-border px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {group.modules.length} Modules · {groupSelectedCount}/{group.allPermissions.length} Rights
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    {isGroupOpen ? (
                      <ChevronDown className="h-4 w-4 text-foreground" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-foreground" />
                    )}
                  </span>
                </div>

                {/* Level 2: Module Dropdowns */}
                {isGroupOpen && (
                  <div className="divide-y divide-border">
                    {group.modules.map((mod) => {
                      const modKey = `${group.groupName}::${mod.module}`;
                      const modSlugs = mod.permissions.map((p) => p.slug);
                      const modSelectedCount = modSlugs.filter((s) => selectedSlugs.has(s)).length;
                      const modAllSelected = modSlugs.length > 0 && modSelectedCount === modSlugs.length;
                      const modSomeSelected = modSelectedCount > 0 && !modAllSelected;
                      // Auto-open modules that have active selections or search match, otherwise collapsible dropdown
                      const isModOpen = searchQuery
                        ? true
                        : (openModules[modKey] ?? modSelectedCount > 0);

                      return (
                        <div key={modKey} className="bg-card">
                          <div
                            onClick={() => toggleModule(modKey)}
                            className="flex items-center justify-between px-5 py-3 cursor-pointer select-none hover:bg-muted/30 transition"
                          >
                            <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                id={`select-mod-${modKey}`}
                                checked={modAllSelected}
                                disabled={!canEditRights}
                                ref={(el) => {
                                  if (el) el.indeterminate = modSomeSelected;
                                }}
                                onChange={() => handleToggleAll(mod.permissions)}
                                className="h-4 w-4 rounded border-border text-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                              />
                              <label
                                htmlFor={`select-mod-${modKey}`}
                                className="text-xs font-bold tracking-wide text-foreground cursor-pointer uppercase"
                              >
                                {mod.module.replace(/_/g, ' ')}
                              </label>
                            </div>

                            <div className="flex items-center gap-3">
                              <span
                                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                  modSelectedCount > 0
                                    ? 'bg-primary/10 text-primary border border-primary/20'
                                    : 'bg-muted text-muted-foreground'
                                }`}
                              >
                                {modSelectedCount} / {mod.permissions.length} enabled
                              </span>
                              {isModOpen ? (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                              )}
                            </div>
                          </div>

                          {/* Level 3: Individual Rights Dropdown Body */}
                          {isModOpen && (
                            <div className="bg-muted/20 border-t border-border/60 px-6 py-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                              {mod.permissions.map((perm) => {
                                const isChecked = selectedSlugs.has(perm.slug);
                                const label = formatPermissionTitle(perm.slug, perm.action);
                                return (
                                  <label
                                    key={perm.slug}
                                    className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 transition select-none ${
                                      canEditRights ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
                                    } ${
                                      isChecked
                                        ? 'border-primary/40 bg-primary/5 text-foreground shadow-xs'
                                        : 'border-border bg-card text-foreground hover:bg-muted/40'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      disabled={!canEditRights}
                                      onChange={() => handleToggleSingle(perm.slug)}
                                      className="mt-0.5 h-4 w-4 rounded border-border text-primary shrink-0"
                                    />
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold leading-tight text-foreground">
                                        {label}
                                      </div>
                                      <div className="mt-0.5 truncate text-[11px] font-mono text-muted-foreground">
                                        {perm.slug}
                                      </div>
                                    </div>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sticky Save Footer */}
        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 backdrop-blur p-4 shadow-lg">
          <div className="container max-w-screen-2xl flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs">
              {isDirty ? (
                <span className="flex items-center gap-1.5 font-semibold text-amber-600">
                  <AlertTriangle className="h-4 w-4" /> Unsaved permission modifications detected.
                </span>
              ) : (
                <span className="text-muted-foreground">All rights synchronized live.</span>
              )}
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/admin/roles"
                className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/60 hover:bg-muted text-foreground px-4 py-2 text-xs font-semibold"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Roles
              </Link>
              <Can
                permission="rbac:roles_update"
                fallback={
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground italic">
                    <Lock className="h-3.5 w-3.5" /> Update rights required
                  </span>
                }
              >
                <button
                  onClick={handleSave}
                  className="flex items-center gap-1.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground px-5 py-2 text-xs font-bold shadow-md"
                >
                  <Save className="h-3.5 w-3.5" /> Save Rights
                </button>
              </Can>
            </div>
          </div>
        </div>
      </div>
    </RequirePageAccess>
  );
}
