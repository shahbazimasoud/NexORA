export type VersionType = 'major' | 'minor' | 'patch';

export interface ReleaseNote {
  version: string;
  releaseDate: string;
  type: VersionType;
  title: string;
  title_en?: string;
  changes: string[];
  changes_en?: string[];
}

export const APP_VERSION = '1.0.0';

export const RELEASE_HISTORY: ReleaseNote[] = [
  {
    version: '1.0.0',
    releaseDate: '2026-12-24',
    type: 'major',
    title: 'نسخه پایه BasePanel',
    title_en: 'BasePanel Initial Release',
    changes: [
      'ساختار تمیز و سبک پایه با تمرکز بر تنظیمات سیستم، مدیریت کاربران، اکتیو دایرکتوری و RBAC',
      'مرکز پیام و چت تیمی در فوتر به همراه پروفایل و امنیت حساب (2FA)',
      'مرکز ممیزی، لاگ‌ها شامل گزارش ورود کاربران، کاربران و آی‌پی‌های مسدود شده و گزارش‌های ایمیل',
      'پشتیبانی از بکاپ و بازیابی، تنظیمات SMTP، هشدارهای تلگرام، LDAP، مدیریت سرویس‌ها و به‌روزرسانی',
      'حذف ماژول‌های شبکه، سرورها، ضبط جلسات و دیتابیس‌های غیرضروری',
    ],
    changes_en: [
      'Clean and lightweight BasePanel foundation focused on system settings, local users, Active Directory, and RBAC',
      'Message Center with footer team chat dock plus Profile & Account Security (2FA)',
      'Audit & Logs Center with User Login Reports, Blocked Users & IPs, and scheduled Email Reports',
      'Backup & Disaster Recovery, SMTP email, Telegram alerts, LDAP, panel services, and update manager',
      'Removed unused network, server, session recording, and legacy database modules',
    ],
  },
];
