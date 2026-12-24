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

export const APP_VERSION = '2.0.0';

export const RELEASE_HISTORY: ReleaseNote[] = [
  {
    version: '2.0.0',
    releaseDate: '2026-12-24',
    type: 'major',
    title: 'انتشار جامع NEXORA v2.0.0 (فازهای ۲ تا ۶) و اتصال آپدیت به شاخه main',
    title_en: 'NEXORA v2.0.0 Major Release (Phases 2–6) & Main Branch Updater',
    changes: [
      'افزودن کامل ماژول‌های مدیریت مراجعین (VAM)، حوادث و دفتر وقایع، پارکینگ، جابجایی کالا، گشت و نگهبانی، کلیدها و مدیریت بحران (فاز ۶)',
      'یکپارچه‌سازی RBAC، مرکز ممیزی سه‌تب، اعلان‌های داخلی و زمان‌بند گزارش ایمیل در تمامی ماژول‌ها',
      'جابجایی منوی «پایش و آنالیز» به بالای «سیستم و امنیت» در نوار کناری',
      'اتصال مستقیم بررسی و ارتقای پنل به مخزن https://github.com/shahbazimasoud/NexORA و شاخه main با همگام‌سازی کامل شماره نسخه',
    ],
    changes_en: [
      'Delivered complete Visitor & Access Management, Incident & Logbook, Parking, Material Movement, Patrol, Key Management, and Emergency Management (Phase 6)',
      'Unified RBAC, 3-tab Audit & Logs Center, notifications, and Email Reports scheduler across all modules',
      'Moved Monitoring & Analytics menu directly above System & Security in the Sidebar',
      'Fixed panel update check and upgrade pipeline to target https://github.com/shahbazimasoud/NexORA (main branch) with synchronized SemVer versioning',
    ],
  },
  {
    version: '1.4.2',
    releaseDate: '2026-12-24',
    type: 'patch',
    title: 'حذف کامل پرش یک‌فریمی انیمیشن پیش‌فرض در صفحه لاگین',
    title_en: 'Eliminate One-Frame Default Animation Flash on Login Showcase',
    changes: [
      'همگام‌سازی هم‌زمان (Synchronous) تنظیمات دریافتی از سرور در لحظه رندر صفحه لاگین به‌جای تأخیر یک‌فریمی useEffect',
      'نمایش مستقیم انیمیشن یا تصویر انتخاب‌شده بلافاصله پس از پایان لودینگ بدون نمایش لحظه‌ای کره زمین',
    ],
    changes_en: [
      'Synchronously derived effective general settings during render in LoginPage instead of waiting for a post-paint useEffect sync',
      'Eliminated the single-frame flash of the default Earth globe when the scoped loader completes',
    ],
  },
  {
    version: '1.4.1',
    releaseDate: '2026-12-24',
    type: 'patch',
    title: 'رفع پرش انیمیشن پیش‌فرض در صفحه لاگین',
    title_en: 'Fix Flash of Default Animation on Login Page',
    changes: [
      'افزودن لودینگ محدود و اختصاصی فقط برای بخش تصویر/انیمیشن صفحه لاگین تا بارگذاری کامل تنظیمات از سرور',
      'جلوگیری از نمایش لحظه‌ای کره زمین پیش از لود شدن انیمیشن کهکشان/منظومه شمسی، ماتریکس یا تصویر سفارشی',
      'افزودن نمایش نرم (fade-in) برای تصاویر انتخابی و عدم مسدودسازی فرم ورود هنگام بارگذاری نما',
    ],
    changes_en: [
      'Added a scoped loading indicator exclusively inside the login visual showcase panel until server settings finish loading',
      'Eliminated the flash of the default Earth globe before switching to Milky Way/Solar System, Matrix, or custom image mode',
      'Added smooth fade-in on custom images and kept the login form instantly interactive during showcase load',
    ],
  },
  {
    version: '1.4.0',
    releaseDate: '2026-12-24',
    type: 'minor',
    title: 'بازطراحی دکمه و منوی پروفایل در هدر',
    title_en: 'Header Profile Trigger & Account Menu Redesign',
    changes: [
      'بازطراحی کامل دکمه پروفایل هدر با آواتار حروف اول نام، نشانگر وضعیت تمیز و انیمیشن نرم باز و بسته شدن منو',
      'حذف گرادیان‌های شلوغ و برچسب‌های اضافه؛ نمایش ساده و خوانای نام، نقش و ایمیل با چیدمان دوجهته (RTL/LTR)',
      'تبدیل انتخابگر تم به نوار تک‌ردیفه دایره‌ای ۷ رنگ، سوئیچر زبان سگمنتد (EN/FA) و پشتیبانی کامل از تم روشن و تاریک و کلید Escape',
    ],
    changes_en: [
      'Redesigned header profile trigger with monogram initials avatar, quiet status dot, and smooth popover transition',
      'Removed heavy gradients and pill clutter in favor of clean name, role, and email typography with full RTL/LTR support',
      'Replaced crowded theme grid with a single-row 7-swatch picker, segmented language toggle, and Escape keyboard handling across light and dark modes',
    ],
  },
  {
    version: '1.3.0',
    releaseDate: '2026-12-24',
    type: 'minor',
    title: 'بازطراحی سه‌بعدی کهکشان راه شیری، منظومه شمسی و اصلاح ورژنینگ',
    title_en: '3D Milky Way Galaxy & Solar System Redesign and SemVer Fix',
    changes: [
      'بازطراحی کامل انیمیشن کهکشان راه شیری با WebGL و Three.js، بازوهای مارپیچی لگاریتمی، نوارهای غبار تیره، سحابی‌های نشری و هسته درخشان',
      'بازطراحی کامل منظومه شمسی سه‌بعدی با خورشید انیمیشنی و تاج خورشیدی، نورپردازی واقعی روی ۸ سیاره بافت‌دار، حلقه‌های چندباند زحل و اورانوس، ماه زمین و کمربند سیارک‌ها',
      'اصلاح ساختار نسخه‌گذاری استاندارد (SemVer) و همگام‌سازی خودکار نسخه در پنل، بک‌اند، اسکریپت نصب و اسکریپت ارتقای نسخه',
    ],
    changes_en: [
      'Rebuilt Milky Way galaxy animation with Three.js WebGL featuring logarithmic spiral arms, dark dust lanes, emission nebulae, and glowing galactic bar core',
      'Rebuilt 3D Solar System with animated photosphere/corona Sun, real point-light shading on 8 procedurally textured planets, Saturn & Uranus multi-band rings, Earth Moon, and instanced asteroid belt',
      'Standardized SemVer versioning across package.json, frontend, backend, installer script, and added automated bump helper',
    ],
  },
  {
    version: '1.2.0',
    releaseDate: '2026-12-24',
    type: 'minor',
    title: 'بازطراحی کره سه‌بعدی شبکه جهانی و ماهواره‌ها',
    title_en: '3D Global Network Earth Globe Redesign',
    changes: [
      'بازطراحی کامل کره زمین سه‌بعدی با Three.js و نقشه‌های جغرافیایی واقعی بدون وابستگی به اینترنت',
      'افزودن نورپردازی روز و شب، اتمسفر طبیعی، ابرهای متحرک، خطوط تبادل داده زنده و ماهواره‌های مداری',
    ],
    changes_en: [
      'Rebuilt 3D Earth globe using Three.js with offline world-atlas geography',
      'Added day/night terminator lighting, atmospheric halo, moving cloud layer, live data arcs, and orbital satellites',
    ],
  },
  {
    version: '1.1.1',
    releaseDate: '2026-12-24',
    type: 'patch',
    title: 'بهبود لودینگ، حذف ماژول گذرواژه امن و تکمیل حذف‌کننده',
    title_en: 'Loader Cleanup, Vault Removal, and Uninstaller Link',
    changes: [
      'حذف لودر گرافیکی تکراری کارت شبکه و نگهداری یک لودر یکپارچه و سبک',
      'حذف کامل رابط و مودال‌های گذرواژه امن (Password Vault)',
      'افزودن اسکریپت حذف کامل پنل (uninstall.sh) و درج لینک آن در README و انتهای نصب',
    ],
    changes_en: [
      'Removed duplicate RJ45 socket loading animation in favor of a single clean spinner',
      'Removed Password Vault UI modals and navbar entry',
      'Finalized uninstall.sh script and added uninstall commands to README and installer summary',
    ],
  },
  {
    version: '1.1.0',
    releaseDate: '2026-12-24',
    type: 'minor',
    title: 'پاک‌سازی کامل داده‌های قبلی، RBAC و اتصال آپدیت به ریپازیتوری جدید',
    title_en: 'Zero-State Data Purge, RBAC Cleanup & Repository Update Sync',
    changes: [
      'حذف کامل پالیسی‌های پیش‌فرض RBAC، پیام‌های قدیمی اینباکس و موارد اضافی بکاپ و بازیابی',
      'حذف فایل ذخیره‌سازی داده محلی از ردیابی گیت و اعمال ریست تمیز در نصب تازه',
      'اتصال بررسی و دریافت آپدیت در پنل به ریپازیتوری BasePanel برنچ master',
    ],
    changes_en: [
      'Purged legacy default RBAC policies, inbox notifications, and removed-module entries from Backup DR',
      'Removed local database_store.json from git tracking and enforced clean reset on fresh install',
      'Wired panel update check and pull mechanism directly to BasePanel master branch',
    ],
  },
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
