import type { VntezUser } from '../../types';

export type PermissionSubject = Pick<VntezUser, 'roles' | 'permissions'> & {
  role?: string;
  app_id?: string | null;
};

function matchesSinglePermission(granted: string, required: string): boolean {
  if (granted === required || granted === '*:*' || granted === '*') return true;

  const gParts = granted.split(':');
  const rParts = required.split(':');

  // Support app-scoped wildcard e.g. "appId:*:*" matching "appId:resource:action"
  if (gParts.length === 3 && rParts.length === 3) {
    return (
      (gParts[0] === '*' || gParts[0] === rParts[0]) &&
      (gParts[1] === '*' || gParts[1] === rParts[1]) &&
      (gParts[2] === '*' || gParts[2] === rParts[2])
    );
  }

  // Support 2-part wildcard e.g. "users:*" or "*:read" matching "users:read"
  if (gParts.length === 2 && rParts.length === 2) {
    return (
      (gParts[0] === '*' || gParts[0] === rParts[0]) &&
      (gParts[1] === '*' || gParts[1] === rParts[1])
    );
  }

  // Support prefix wildcard e.g. "users:read:*" matching "users:read:all"
  if (gParts[gParts.length - 1] === '*') {
    const prefix = granted.slice(0, -1);
    return required.startsWith(prefix);
  }

  return false;
}

export function hasPermission(
  user: PermissionSubject | null | undefined,
  permission: string,
): boolean {
  if (!user || !permission) return false;
  const granted = Array.isArray(user.permissions) ? user.permissions : [];
  return granted.some((g) => matchesSinglePermission(g, permission));
}

export function hasAnyPermission(
  user: PermissionSubject | null | undefined,
  permissions: readonly string[],
): boolean {
  if (!user || permissions.length === 0) return false;
  return permissions.some((p) => hasPermission(user, p));
}

export function hasAllPermissions(
  user: PermissionSubject | null | undefined,
  permissions: readonly string[],
): boolean {
  if (!user || permissions.length === 0) return false;
  return permissions.every((p) => hasPermission(user, p));
}

export function hasRole(
  user: PermissionSubject | null | undefined,
  role: string,
): boolean {
  if (!user || !role) return false;
  if (user.role === role) return true;
  return Array.isArray(user.roles) && user.roles.includes(role);
}

export function hasAnyRole(
  user: PermissionSubject | null | undefined,
  roles: readonly string[],
): boolean {
  if (!user || roles.length === 0) return false;
  return roles.some((r) => hasRole(user, r));
}

export function isGlobalAdmin(
  user: PermissionSubject | null | undefined,
): boolean {
  if (!user) return false;
  return (user.app_id === null || user.app_id === undefined) && hasRole(user, 'admin');
}
