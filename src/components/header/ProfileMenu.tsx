import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  RotateCcw,
  ShieldCheck,
  UserCog,
} from 'lucide-react';
import { APP_VERSION } from '../../appVersion';
import type { ThemeType } from '../Navbar';

export interface ThemeSwatchOption {
  id: ThemeType;
  color: string;
  surface: string;
  nameEn: string;
  nameFa: string;
}

export interface ProfileMenuProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  panelTheme: ThemeType;
  themeOptions: ThemeSwatchOption[];
  onChangeTheme: (theme: ThemeType) => void;
  isThemeCustomized: boolean;
  onResetThemeToDefault?: () => void;
  language: 'en' | 'fa';
  isRtl: boolean;
  isEn: boolean;
  isLanguageCustomized: boolean;
  onChangeLanguage: (lang: 'en' | 'fa') => void;
  onResetLanguageToDefault: () => void;
  displayName: string;
  displayRole: string;
  displayEmail: string;
  userType?: 'local' | 'ad';
  isSuperAdmin: boolean;
  hasUpdate: boolean;
  latestVersion?: string;
  onOpenProfileSecurity?: () => void;
  onOpenUpdates?: () => void;
  onLogout: () => void;
  menuTitle: string;
  updateTitle: string;
}

function getInitials(name: string): string {
  const clean = (name || '').trim();
  if (!clean) return 'U';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const first = Array.from(parts[0])[0] || '';
    const last = Array.from(parts[parts.length - 1])[0] || '';
    return `${first}${last}`.toUpperCase();
  }
  return Array.from(clean).slice(0, 2).join('').toUpperCase();
}

export const ProfileMenu: React.FC<ProfileMenuProps> = ({
  open,
  onToggle,
  onClose,
  panelTheme,
  themeOptions,
  onChangeTheme,
  isThemeCustomized,
  onResetThemeToDefault,
  language,
  isRtl,
  isEn,
  isLanguageCustomized,
  onChangeLanguage,
  onResetLanguageToDefault,
  displayName,
  displayRole,
  displayEmail,
  userType,
  isSuperAdmin,
  hasUpdate,
  latestVersion,
  onOpenProfileSecurity,
  onOpenUpdates,
  onLogout,
  menuTitle,
  updateTitle,
}) => {
  const isLightMode = panelTheme === 'light';
  const triggerRef = useRef<HTMLButtonElement>(null);
  const currentTheme = themeOptions.find((opt) => opt.id === panelTheme) || themeOptions[0];
  const initials = getInitials(displayName);
  const TrailingChevron = isRtl ? ChevronLeft : ChevronRight;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const avatarToneClass = isLightMode
    ? 'bg-slate-900 text-white'
    : 'bg-white/[0.1] text-white ring-1 ring-inset ring-white/15';

  const rowClass = isLightMode
    ? 'text-slate-700 hover:text-slate-950 hover:bg-slate-900/[0.045]'
    : 'text-slate-200 hover:text-white hover:bg-white/[0.06]';

  return (
    <div className="relative">
      {/* Minimal Header Trigger */}
      <button
        ref={triggerRef}
        type="button"
        onClick={onToggle}
        id="profile-dropdown-btn"
        title={menuTitle}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`group flex items-center gap-2 rounded-full p-1 sm:pe-2.5 sm:ps-1 transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 ${
          isLightMode
            ? `focus-visible:ring-slate-400 ${
                open
                  ? 'bg-slate-900/[0.07] text-slate-950'
                  : 'hover:bg-slate-900/[0.05] text-slate-800'
              }`
            : `focus-visible:ring-white/30 ${
                open
                  ? 'bg-white/[0.1] text-white'
                  : 'hover:bg-white/[0.06] text-slate-200'
              }`
        }`}
      >
        <span
          className={`relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tracking-tight ${avatarToneClass}`}
        >
          <span className="leading-none">{initials}</span>
          <span
            title={hasUpdate ? updateTitle : isEn ? 'Online' : 'آنلاین'}
            className={`absolute -bottom-0.5 -end-0.5 h-2.5 w-2.5 rounded-full ring-2 ${
              isLightMode ? 'ring-white' : 'ring-slate-950'
            } ${hasUpdate ? 'bg-rose-500' : 'bg-emerald-500'}`}
          />
        </span>

        <span className="hidden sm:flex flex-col items-start text-start leading-none max-w-[132px]">
          <span
            className={`text-[12.5px] font-medium truncate w-full ${
              isLightMode ? 'text-slate-900' : 'text-slate-100'
            }`}
          >
            {displayName}
          </span>
          <span
            className={`mt-0.5 text-[10px] truncate w-full ${
              isLightMode ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            {displayRole}
          </span>
        </span>

        <ChevronDown
          className={`hidden sm:block w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          } ${isLightMode ? 'text-slate-400 group-hover:text-slate-700' : 'text-slate-500 group-hover:text-slate-300'}`}
        />
      </button>

      {/* Dropdown Panel */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="profile-menu-panel"
            role="menu"
            aria-label={menuTitle}
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute ${
              isRtl ? 'left-0 text-right' : 'right-0 text-left'
            } top-full mt-2 w-[min(18.75rem,calc(100vw-1rem))] max-h-[calc(100dvh-4.75rem)] overflow-y-auto custom-scrollbar rounded-2xl border shadow-2xl z-50 backdrop-blur-2xl ${
              isLightMode
                ? 'bg-white/98 border-slate-200/90 text-slate-900 shadow-slate-900/12'
                : 'bg-[#10131a]/95 border-white/[0.1] text-slate-100 shadow-black/55'
            }`}
          >
            {/* Identity Header */}
            <div className="px-4 pt-4 pb-3.5 flex items-center gap-3">
              <div
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tracking-tight ${avatarToneClass}`}
              >
                <span>{initials}</span>
                <span
                  className={`absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full ring-2 ${
                    isLightMode ? 'ring-white' : 'ring-[#10131a]'
                  } bg-emerald-500`}
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[13.5px] font-semibold truncate ${
                      isLightMode ? 'text-slate-950' : 'text-white'
                    }`}
                  >
                    {displayName}
                  </span>
                  {userType === 'ad' && (
                    <span
                      className={`text-[10px] font-mono font-medium shrink-0 ${
                        isLightMode ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    >
                      AD
                    </span>
                  )}
                </div>
                <p
                  className={`text-[11.5px] truncate mt-0.5 ${
                    isLightMode ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  {displayRole}
                </p>
                <p
                  dir="ltr"
                  className={`text-[11px] font-mono truncate mt-0.5 ${
                    isRtl ? 'text-right' : 'text-left'
                  } ${isLightMode ? 'text-slate-400' : 'text-slate-500'}`}
                >
                  {displayEmail}
                </p>
              </div>
            </div>

            {/* Subtle Update Banner (only when a newer release exists) */}
            {isSuperAdmin && hasUpdate && onOpenUpdates && (
              <div className="px-2 pb-2">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onClose();
                    onOpenUpdates();
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[12px] font-medium transition cursor-pointer ${
                    isLightMode
                      ? 'bg-rose-50 hover:bg-rose-100/80 text-rose-700'
                      : 'bg-rose-500/12 hover:bg-rose-500/20 text-rose-200'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                    <span className="truncate">
                      {isEn
                        ? `Update v${latestVersion || ''} available`
                        : `نسخه جدید v${latestVersion || ''} آماده نصب`}
                    </span>
                  </span>
                  <TrailingChevron className="w-3.5 h-3.5 shrink-0 opacity-75" />
                </button>
              </div>
            )}

            <div
              className={`h-px mx-4 ${
                isLightMode ? 'bg-slate-200/80' : 'bg-white/[0.07]'
              }`}
            />

            {/* Primary Account Action */}
            <div className="p-1.5">
              {onOpenProfileSecurity && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onClose();
                    onOpenProfileSecurity();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-[12.5px] font-medium transition-colors cursor-pointer ${rowClass}`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <UserCog
                      className={`w-4 h-4 shrink-0 ${
                        isLightMode ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">
                      {isEn ? 'Profile & Security (2FA)' : 'پروفایل، امنیت و 2FA'}
                    </span>
                  </span>
                  <TrailingChevron
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isLightMode ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  />
                </button>
              )}

              {isSuperAdmin && onOpenUpdates && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onClose();
                    onOpenUpdates();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-[12.5px] font-medium transition-colors cursor-pointer ${rowClass}`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <ArrowUpCircle
                      className={`w-4 h-4 shrink-0 ${
                        isLightMode ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">
                      {isEn ? 'Updates & Changelog' : 'به‌روزرسانی و تغییرات'}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    {hasUpdate && (
                      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                    )}
                    <span
                      className={`text-[11px] font-mono tabular-nums ${
                        isLightMode ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      v{APP_VERSION}
                    </span>
                  </span>
                </button>
              )}
            </div>

            <div
              className={`h-px mx-4 ${
                isLightMode ? 'bg-slate-200/80' : 'bg-white/[0.07]'
              }`}
            />

            {/* Preferences: Language Segmented Control & Theme Swatches */}
            <div className="px-4 py-3 space-y-3.5">
              {/* Language */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-medium ${
                      isLightMode ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {isEn ? 'Language' : 'زبان'}
                  </span>
                  {isLanguageCustomized && (
                    <button
                      type="button"
                      onClick={onResetLanguageToDefault}
                      className={`inline-flex items-center gap-1 text-[10.5px] font-medium transition cursor-pointer ${
                        isLightMode
                          ? 'text-slate-500 hover:text-slate-900'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>{isEn ? 'Reset' : 'بازنشانی'}</span>
                    </button>
                  )}
                </div>

                <div
                  className={`grid grid-cols-2 p-0.5 rounded-lg ${
                    isLightMode ? 'bg-slate-100' : 'bg-white/[0.055]'
                  }`}
                >
                  {(
                    [
                      { code: 'en' as const, label: 'English' },
                      { code: 'fa' as const, label: 'فارسی' },
                    ] as const
                  ).map((opt) => {
                    const active = language === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => onChangeLanguage(opt.code)}
                        aria-pressed={active}
                        className={`relative py-1.5 px-2.5 rounded-[7px] text-[12px] transition-all cursor-pointer ${
                          active
                            ? isLightMode
                              ? 'bg-white text-slate-950 font-semibold shadow-sm'
                              : 'bg-white/[0.14] text-white font-semibold shadow-sm'
                            : isLightMode
                            ? 'text-slate-600 hover:text-slate-900 font-medium'
                            : 'text-slate-400 hover:text-slate-200 font-medium'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Appearance / Theme Swatches */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-medium ${
                      isLightMode ? 'text-slate-500' : 'text-slate-400'
                    }`}
                  >
                    {isEn ? 'Appearance' : 'ظاهر'}{' '}
                    <span
                      className={`ms-1 ${
                        isLightMode ? 'text-slate-800' : 'text-slate-200'
                      }`}
                    >
                      · {isEn ? currentTheme.nameEn : currentTheme.nameFa}
                    </span>
                  </span>

                  {isThemeCustomized && onResetThemeToDefault && (
                    <button
                      type="button"
                      onClick={onResetThemeToDefault}
                      className={`inline-flex items-center gap-1 text-[10.5px] font-medium transition cursor-pointer ${
                        isLightMode
                          ? 'text-slate-500 hover:text-slate-900'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>{isEn ? 'Reset' : 'بازنشانی'}</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  {themeOptions.map((opt) => {
                    const active = panelTheme === opt.id;
                    const label = isEn ? opt.nameEn : opt.nameFa;
                    const isLightSwatch = opt.id === 'light';
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeTheme(opt.id)}
                        title={label}
                        aria-label={label}
                        aria-pressed={active}
                        className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-transform duration-150 cursor-pointer hover:scale-105 ${
                          active
                            ? isLightMode
                              ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-white'
                              : 'ring-2 ring-white/90 ring-offset-2 ring-offset-[#10131a]'
                            : ''
                        }`}
                      >
                        <span
                          className={`h-full w-full rounded-full flex items-center justify-center border ${
                            isLightSwatch
                              ? 'border-slate-300'
                              : isLightMode
                              ? 'border-black/10'
                              : 'border-white/15'
                          }`}
                          style={{
                            background:
                              opt.id === 'google-dark'
                                ? 'linear-gradient(135deg, #202124 48%, #8ab4f8 52%)'
                                : opt.id === 'light'
                                ? 'linear-gradient(135deg, #f8fafc 45%, #cbd5e1 100%)'
                                : opt.surface,
                          }}
                        >
                          {active && (
                            <Check
                              className={`w-3 h-3 stroke-[3] ${
                                isLightSwatch ? 'text-slate-800' : 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]'
                              }`}
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div
              className={`h-px mx-4 ${
                isLightMode ? 'bg-slate-200/80' : 'bg-white/[0.07]'
              }`}
            />

            {/* Footer Sign Out */}
            <div className="p-1.5 flex items-center justify-between gap-2">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onLogout();
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[12.5px] font-medium transition-colors cursor-pointer ${
                  isLightMode
                    ? 'text-slate-600 hover:text-rose-700 hover:bg-rose-50'
                    : 'text-slate-300 hover:text-rose-300 hover:bg-rose-500/12'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <LogOut className="w-4 h-4 shrink-0 opacity-85" />
                  <span>{isEn ? 'Sign out' : 'خروج از حساب'}</span>
                </span>
                {isSuperAdmin && (
                  <ShieldCheck
                    className={`w-3.5 h-3.5 opacity-40`}
                    aria-hidden="true"
                  />
                )}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
