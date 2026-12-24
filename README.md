# NEXORA (based on BasePanel v1.4.2)

پلتفرم یکپارچه امنیت و عملیات سازمانی (**NEXORA — Enterprise Security & Operations Platform**)، بر پایه `BasePanel` (شاخه `master` نسخه `v1.4.2`).

## امکانات موجود
- **مدیریت مراجعان و تردد (Phase 2 — Visitor & Access Management)**
- **مدیریت حوادث و دفتر وقایع (Phase 3 — Incident Management & Occurrence Logbook)**
- **مرکز پیام و اعلانات** + چت تیمی در فوتر
- **مرکز ممیزی، لاگ‌ها** (گزارش ورود کاربران، کاربران و آی‌پی‌های مسدود شده، گزارش‌های ایمیل)
- **پروفایل و امنیت حساب** (تغییر رمز، نشست‌های فعال، احراز هویت دو مرحله‌ای 2FA)
- **مدیریت کاربران و گروه‌های محلی**، **اکتیو دایرکتوری (AD)** و **کنترل دسترسی (RBAC)**
- **تنظیمات کامل پنل**: هویت و برندینگ، ظاهر و قالب، نمای صفحه لاگین سه‌بعدی (Three.js)، امنیت و نشست، شبکه و پورت، API، زمان و NTP، پشتیبان‌گیری و بازیابی (DR)، نگهداری لاگ‌ها، مدیریت سرویس‌ها، اتصال LDAP، به‌روزرسانی پنل، درگاه ایمیل SMTP و هشدارهای تلگرام.

## نصب سریع (Ubuntu / Debian)
```bash
curl -fsSL https://raw.githubusercontent.com/shahbazimasoud/NexORA/main/install.sh | sudo bash
```

یا به صورت دستی:
```bash
git clone -b main https://github.com/shahbazimasoud/NexORA.git
cd NexORA
npm install
npm run build
npm start
```

## حذف پنل (Uninstall)
حذف سرویس، فایل‌های پنل و تنظیمات Nginx (با پرسش درباره حذف دیتابیس):
```bash
curl -fsSL https://raw.githubusercontent.com/shahbazimasoud/NexORA/main/uninstall.sh | sudo bash
```

حذف کامل پنل به همراه پاک‌سازی خودکار دیتابیس PostgreSQL:
```bash
curl -fsSL https://raw.githubusercontent.com/shahbazimasoud/NexORA/main/uninstall.sh | sudo DROP_DB=true bash
```

## نسخه‌گذاری (SemVer)
برای ارتقای هماهنگ نسخه در تمام فایل‌ها پیش از هر انتشار:
```bash
npm run version:bump -- patch   # یا minor / major
```
