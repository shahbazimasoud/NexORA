import { SccPermissionKey } from '../types/commandCenter';
import { AccessPolicy } from '../types';
import { isSuperAdminUser } from './vamPermissions';

export interface SccPermissionDescriptor {
  key: SccPermissionKey;
  group: 'view' | 'alerts' | 'intelligence' | 'ai' | 'config';
  labelEn: string;
  labelFa: string;
  sensitive?: boolean;
}

export const SCC_PERMISSIONS_CATALOG: SccPermissionDescriptor[] = [
  { key: 'command_center.view', group: 'view', labelEn: 'View Security Command Center', labelFa: 'مشاهده مرکز فرماندهی امنیت' },
  { key: 'command_center.view_all_buildings', group: 'view', labelEn: 'View All Buildings in Command Center', labelFa: 'مشاهده همه ساختمان‌ها در مرکز فرماندهی', sensitive: true },
  { key: 'command_center.view_analytics', group: 'intelligence', labelEn: 'View Security Analytics & Reports', labelFa: 'مشاهده تحلیل‌های امنیتی و گزارش‌ها' },
  { key: 'command_center.manage_alerts', group: 'alerts', labelEn: 'Manage Alert Lifecycle (Ack/Resolve/Close)', labelFa: 'مدیریت چرخه عمر هشدارها (تایید/حل/بستن)', sensitive: true },
  { key: 'command_center.assign_alerts', group: 'alerts', labelEn: 'Assign & Reassign Alerts', labelFa: 'ارجاع و تغییر مسئول هشدارها', sensitive: true },
  { key: 'command_center.escalate_alerts', group: 'alerts', labelEn: 'Escalate Alerts & Manage Escalation Rules', labelFa: 'ارتقاء سطح هشدار و مدیریت قوانین ارتقاء', sensitive: true },
  { key: 'command_center.view_risk_analysis', group: 'intelligence', labelEn: 'View Risk Intelligence & Pattern Detection', labelFa: 'مشاهده تحلیل ریسک و تشخیص الگوها' },
  { key: 'command_center.use_ai_assistant', group: 'ai', labelEn: 'Use Security AI Assistant (Q&A)', labelFa: 'استفاده از دستیار هوشمند امنیت (پرسش‌وپاسخ)' },
  { key: 'command_center.generate_ai_reports', group: 'ai', labelEn: 'Generate AI Briefs & Advisory Recommendations', labelFa: 'تولید گزارش و توصیه‌های مشورتی هوش مصنوعی', sensitive: true },
  { key: 'command_center.export_reports', group: 'intelligence', labelEn: 'Export Command Center Reports', labelFa: 'خروجی گرفتن از گزارش‌های مرکز فرماندهی', sensitive: true },
  { key: 'command_center.configure_dashboards', group: 'config', labelEn: 'Configure Command Center Widgets', labelFa: 'پیکربندی ویجت‌های داشبورد مرکز فرماندهی' },
];

export const ALL_SCC_PERMISSION_KEYS: SccPermissionKey[] = SCC_PERMISSIONS_CATALOG.map((p) => p.key);

export function hasSccPermission(
  permission: SccPermissionKey,
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  if (!policy) return false;
  const map = policy.sccPermissions || {};
  if (typeof map[permission] === 'boolean') return map[permission];
  if (permission === 'command_center.view') {
    return Object.values(map).some(Boolean);
  }
  return false;
}

export function getResolvedSccPermissions(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): Record<SccPermissionKey, boolean> {
  const result = {} as Record<SccPermissionKey, boolean>;
  for (const key of ALL_SCC_PERMISSION_KEYS) {
    result[key] = hasSccPermission(key, policy, user);
  }
  return result;
}

export function hasAnySccPermission(
  policy?: Partial<AccessPolicy> | any | null,
  user?: any | null
): boolean {
  if (isSuperAdminUser(user, policy)) return true;
  return ALL_SCC_PERMISSION_KEYS.some((key) => hasSccPermission(key, policy, user));
}
