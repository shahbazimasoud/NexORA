import { AccessPolicy } from '../types';

/**
 * Universally evaluates whether an active session user and/or effective AccessPolicy
 * corresponds to a Super Administrator with supreme system authority.
 */
export function isUserSuperAdmin(
  user?: { username?: string; role?: string } | null | undefined,
  policy?: AccessPolicy | any | null | undefined
): boolean {
  if (!user && !policy) return false;
  const username = (user?.username || '').toLowerCase().trim();
  const role = (user?.role || '').toLowerCase().trim();
  return (
    username === 'admin' ||
    role.includes('super admin') ||
    role.includes('administrator') ||
    policy?.id === 'policy-super-admin'
  );
}

/**
 * Evaluates whether an active session user belongs to Active Directory
 * Domain Admins or Enterprise Admins.
 */
export function isUserDomainAdmin(
  user?: { role?: string; groups?: any[]; groupIds?: any[] } | null | undefined
): boolean {
  if (!user) return false;
  const roleLow = String(user.role || '').toLowerCase().trim();
  if (roleLow.includes('domain admin') || roleLow.includes('enterprise admin')) {
    return true;
  }
  const allGroups = [
    ...(Array.isArray(user.groups) ? user.groups : []),
    ...(Array.isArray(user.groupIds) ? user.groupIds : []),
  ];
  for (const item of allGroups) {
    const raw =
      typeof item === 'string'
        ? item
        : String((item as any)?.name || (item as any)?.cn || (item as any)?.dn || '');
    const low = raw.toLowerCase().trim();
    if (!low) continue;
    if (
      low === 'domain admins' ||
      low === 'enterprise admins' ||
      low.startsWith('cn=domain admins,') ||
      low.startsWith('cn=enterprise admins,') ||
      /(^|\\|\/|,)domain admins($|,)/i.test(low) ||
      /(^|\\|\/|,)enterprise admins($|,)/i.test(low)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Strict RBAC rule: Super Administrator or users granted `canViewSettings`
 * possess authority to access System Settings.
 */
export function canUserAccessSettings(
  user?: { username?: string; role?: string } | null | undefined,
  policy?: AccessPolicy | any | null | undefined
): boolean {
  if (isUserSuperAdmin(user, policy)) return true;
  return Boolean(policy?.canViewSettings);
}

/**
 * Evaluates whether a user or active policy is authorized to check for software updates.
 */
export function canUserCheckUpdate(
  user?: { username?: string; role?: string } | null | undefined,
  policy?: AccessPolicy | any | null | undefined
): boolean {
  if (!user && !policy) return false;
  if (isUserSuperAdmin(user, policy)) return policy?.canCheckUpdate !== false;
  return Boolean(policy?.canCheckUpdate);
}

/**
 * Evaluates whether a user or active policy is authorized to trigger software updates.
 */
export function canUserPerformUpdate(
  user?: { username?: string; role?: string } | null | undefined,
  policy?: AccessPolicy | any | null | undefined
): boolean {
  if (!user && !policy) return false;
  if (isUserSuperAdmin(user, policy)) return policy?.canPerformUpdate !== false;
  return Boolean(policy?.canPerformUpdate);
}
