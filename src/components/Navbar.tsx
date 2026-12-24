import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Check,
  Globe,
  ShieldCheck,
  Network,
  Router,
  Server,
  Cpu,
  Menu,
  X,
  Bell,
  CheckCheck,
  ArrowUpRight,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import { useUpdate } from '../context/UpdateContext';
import { ProfileMenu, ThemeSwatchOption } from './header/ProfileMenu';
import { useAuth } from '../context/AuthContext';
import { canUserCheckUpdate, isUserSuperAdmin } from '../utils/rbac';
import { CommsNotificationItem } from '../types';
import {
  fetchCommsNotifications,
  markAllCommsNotificationsRead,
  markCommsNotificationRead,
} from '../services/commsApi';

export type ThemeType = 'obsidian' | 'emerald' | 'cobalt' | 'rose' | 'amber' | 'light' | 'google-dark';

interface NavbarProps {
  panelTheme: ThemeType;
  onChangeTheme: (theme: ThemeType) => void;
  onResetThemeToDefault?: () => void;
  onOpenReleaseNotes?: () => void;
  onOpenSettings?: () => void;
  onOpenUpdateSettings?: () => void;
  customTitle?: string;
  customSubtitle?: string;
  logoType?: 'default' | 'preset' | 'custom_url';
  logoPreset?: string;
  logoCustomUrl?: string;
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
  unreadCommsCount?: number;
  commsLiveRevision?: number;
  onOpenCommunications?: (notificationId?: string) => void;
  onUnreadCountSync?: (count: number) => void;
  onOpenProfileSecurity?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  panelTheme,
  onChangeTheme,
  onResetThemeToDefault,
  onOpenReleaseNotes,
  onOpenSettings,
  onOpenUpdateSettings,
  customTitle,
  customSubtitle,
  logoType = 'default',
  logoPreset = 'network',
  logoCustomUrl,
  isMobileMenuOpen = false,
  onToggleMobileMenu,
  unreadCommsCount = 0,
  commsLiveRevision = 0,
  onOpenCommunications,
  onUnreadCountSync,
  onOpenProfileSecurity,
}) => {
  const { t, language, setLanguage, resetToDefaultLanguage, isCustomizedByUser, isRtl, isEn } = useLanguage();
  const { updateInfo, checking, checkUpdate, checkFeedback, dismissFeedback } = useUpdate();
  const { user, logout, effectivePolicy } = useAuth();
  const isSuperAdmin = isUserSuperAdmin(user, effectivePolicy);
  const hasUpdate = Boolean(updateInfo?.hasUpdate);
  const canCheck = canUserCheckUpdate(user, effectivePolicy);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const [commsOpen, setCommsOpen] = useState(false);
  const [commsPreview, setCommsPreview] = useState<CommsNotificationItem[]>([]);
  const [commsPreviewLoading, setCommsPreviewLoading] = useState(false);
  const commsRef = useRef<HTMLDivElement>(null);

  const canViewComms = isSuperAdmin || effectivePolicy?.canViewCommunications !== false;

  const isThemeCustomized = typeof window !== 'undefined' && localStorage.getItem('user_customized_theme') === 'true';
  const isLightMode = panelTheme === 'light';

  const displayName = user?.fullName || user?.username || (isEn ? 'Admin' : 'مدیر');
  const displayRole = user?.role || (isEn ? 'Super Administrator' : 'مدیر ارشد سیستم');
  const displayEmail = user?.email || 'admin@basepanel.internal';

  useEffect(() => {
    if (!profileOpen && !commsOpen) return;
    const handleOutsideClick = (event: Event) => {
      const target = event.target as Node | null;
      if (profileOpen && profileRef.current && target && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
      if (commsOpen && commsRef.current && target && !commsRef.current.contains(target)) {
        setCommsOpen(false);
      }
    };
    window.addEventListener('pointerdown', handleOutsideClick, true);
    window.addEventListener('mousedown', handleOutsideClick, true);
    window.addEventListener('touchstart', handleOutsideClick, true);
    return () => {
      window.removeEventListener('pointerdown', handleOutsideClick, true);
      window.removeEventListener('mousedown', handleOutsideClick, true);
      window.removeEventListener('touchstart', handleOutsideClick, true);
    };
  }, [profileOpen, commsOpen]);

  const loadCommsTrayPreview = useCallback(async () => {
    setCommsPreviewLoading(true);
    try {
      const res = await fetchCommsNotifications({ folder: 'unread', limit: 12, forceRefresh: true });
      setCommsPreview(res.items || []);
      onUnreadCountSync?.(res.unreadCount ?? 0);
    } catch {}
    setCommsPreviewLoading(false);
  }, [onUnreadCountSync]);

  const handleToggleCommsPopover = async () => {
    const nextState = !commsOpen;
    setCommsOpen(nextState);
    if (nextState) {
      setProfileOpen(false);
      await loadCommsTrayPreview();
    }
  };

  useEffect(() => {
    if (commsOpen && commsLiveRevision > 0) {
      void loadCommsTrayPreview();
    }
  }, [commsOpen, commsLiveRevision, loadCommsTrayPreview]);

  const themeOptions: ThemeSwatchOption[] = [
    { id: 'obsidian', color: '#6366f1', surface: '#6366f1', nameEn: 'Obsidian', nameFa: 'آبسیدین' },
    { id: 'emerald', color: '#10b981', surface: '#10b981', nameEn: 'Emerald', nameFa: 'زمردی' },
    { id: 'cobalt', color: '#0284c7', surface: '#0284c7', nameEn: 'Cobalt', nameFa: 'کبالت' },
    { id: 'rose', color: '#f43f5e', surface: '#f43f5e', nameEn: 'Rose', nameFa: 'رز سرخ' },
    { id: 'amber', color: '#f59e0b', surface: '#f59e0b', nameEn: 'Amber', nameFa: 'کهربایی' },
    { id: 'light', color: '#cbd5e1', surface: '#f8fafc', nameEn: 'Light', nameFa: 'روشن' },
    { id: 'google-dark', color: '#8ab4f8', surface: '#202124', nameEn: 'Google Dark', nameFa: 'گوگل دارک' },
  ];

  const getTitleInitials = (title?: string): string => {
    if (!title || !title.trim()) return 'BP';
    const clean = title.trim();
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return (words[0].slice(0, 1) + words[1].slice(0, 1)).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  };

  const activeTitle = customTitle || t('app_title');
  const dynamicInitials = getTitleInitials(activeTitle);

  return (
    <header className={`h-14 spatial-glass flex items-center justify-between px-2.5 sm:px-4 lg:px-6 gap-2 shrink-0 border-b sticky top-0 z-50 backdrop-blur-xl ${
      isLightMode
        ? 'text-slate-900 border-slate-200 shadow-sm'
        : 'text-white border-white/10 shadow-xl'
    }`}>
      {/* Brand & Identity + Mobile/Tablet Menu Toggle */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className={`lg:hidden p-1.5 sm:p-2 rounded-xl border transition active:scale-95 cursor-pointer shrink-0 ${
              isLightMode
                ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700 hover:text-slate-900'
                : 'bg-white/5 hover:bg-white/15 border-white/15 text-slate-200 hover:text-white'
            }`}
            title={isMobileMenuOpen ? (isEn ? 'Close navigation menu' : 'بستن منوی دسترسی') : (isEn ? 'Open navigation menu' : 'باز کردن منوی دسترسی')}
            aria-label={isMobileMenuOpen ? (isEn ? 'Close navigation menu' : 'بستن منوی دسترسی') : (isEn ? 'Open navigation menu' : 'باز کردن منوی دسترسی')}
            aria-expanded={Boolean(isMobileMenuOpen)}
            id="navbar-mobile-menu-btn"
          >
            {isMobileMenuOpen ? (
              <X className={`w-4 h-4 ${isLightMode ? 'text-indigo-600' : 'text-cyan-400'}`} />
            ) : (
              <Menu className={`w-4 h-4 ${isLightMode ? 'text-indigo-600' : 'text-cyan-400'}`} />
            )}
          </button>
        )}

        {logoType === 'custom_url' && logoCustomUrl ? (
          <img
            src={logoCustomUrl}
            alt="Logo"
            className="w-8 h-8 min-w-8 min-h-8 max-w-8 max-h-8 rounded-xl object-contain shadow-[0_0_15px_rgba(99,102,241,0.5)] border border-white/20 p-0.5 bg-black/40 shrink-0"
          />
        ) : logoType === 'preset' ? (
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 flex items-center justify-center font-bold text-white shadow-[0_0_15px_rgba(99,102,241,0.5)] text-xs border border-white/20 shrink-0">
            {logoPreset === 'shield' ? (
              <ShieldCheck className="w-4 h-4 text-white" />
            ) : logoPreset === 'server' ? (
              <Server className="w-4 h-4 text-white" />
            ) : logoPreset === 'router' ? (
              <Router className="w-4 h-4 text-white" />
            ) : logoPreset === 'cpu' ? (
              <Cpu className="w-4 h-4 text-white" />
            ) : logoPreset === 'globe' ? (
              <Globe className="w-4 h-4 text-white" />
            ) : (
              <Network className="w-4 h-4 text-white" />
            )}
          </div>
        ) : (
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 flex items-center justify-center font-bold text-white shadow-[0_0_15px_rgba(99,102,241,0.5)] text-xs font-mono pulse-glow-cyan border border-white/20 shrink-0">
            {dynamicInitials}
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <h1 className="text-xs sm:text-base font-bold tracking-tight text-white font-mono glow-text-cyan flex items-center gap-1.5 min-w-0">
              <span className="truncate">{activeTitle}</span>
              {!customTitle && (
                <span className="hidden sm:inline-block text-indigo-400 text-[11px] font-semibold px-1.5 py-0.2 rounded bg-indigo-500/20 border border-indigo-500/30 shrink-0">
                  {t('app_edition')}
                </span>
              )}
            </h1>
          </div>
          <p className="text-[10px] text-slate-400 hidden md:block font-sans truncate max-w-[320px]">
            {customSubtitle || t('app_subtitle')}
          </p>
        </div>
      </div>

      {/* Clean Uncluttered Header Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* Communications & Notifications Bell */}
        {canViewComms && onOpenCommunications && (
          <div className="relative" ref={commsRef}>
            <button
              type="button"
              onClick={handleToggleCommsPopover}
              className={`relative flex items-center justify-center p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border font-medium text-xs shadow-xs transition active:scale-95 cursor-pointer ${
                isLightMode
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800 hover:text-indigo-700'
                  : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200 hover:text-indigo-300'
              }`}
              title={isEn ? 'Inbox & Notifications' : 'مرکز پیام‌ها و اعلانات'}
              id="navbar-comms-bell-btn"
            >
              <Bell className={`w-4 h-4 ${isLightMode ? 'text-indigo-600' : 'text-indigo-400'}`} />
              {unreadCommsCount > 0 && (
                <span
                  className={`ms-1 inline-flex items-center justify-center rounded-full bg-rose-600 text-white font-bold font-mono tabular-nums leading-none shrink-0 shadow-xs ${
                    unreadCommsCount > 99
                      ? 'min-w-[18px] h-[16px] px-1 text-[8px]'
                      : unreadCommsCount >= 10
                      ? 'w-[17px] h-[17px] text-[8.5px]'
                      : 'w-4 h-4 text-[9px]'
                  }`}
                >
                  {unreadCommsCount > 99 ? '99+' : unreadCommsCount}
                </span>
              )}
            </button>

            {commsOpen && (
              <div
                className={`absolute ${isRtl ? 'left-0 text-right' : 'right-0 text-left'} mt-2 w-[min(22rem,calc(100vw-1rem))] rounded-2xl border shadow-2xl z-50 backdrop-blur-2xl overflow-hidden ${
                  isLightMode
                    ? 'bg-white border-slate-200 ring-1 ring-slate-200/80 text-slate-900'
                    : 'bg-slate-900/95 border-white/15 ring-1 ring-white/10 text-slate-100'
                }`}
              >
                <div
                  className={`flex items-center justify-between px-3.5 py-2.5 border-b ${
                    isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold">
                      {isEn ? 'Inbox & Notifications' : 'پیام‌ها و اعلانات'}
                    </span>
                    {unreadCommsCount > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-rose-500 font-semibold">
                        ({unreadCommsCount})
                      </span>
                    )}
                  </div>
                  {(unreadCommsCount > 0 || commsPreview.length > 0) && (
                    <button
                      type="button"
                      onClick={async () => {
                        setCommsPreview([]);
                        onUnreadCountSync?.(0);
                        try {
                          const res = await markAllCommsNotificationsRead('all');
                          onUnreadCountSync?.(res.unreadCount);
                        } catch {}
                      }}
                      title={
                        isEn
                          ? 'Mark all read & clear header tray (items remain in Inbox Center)'
                          : 'خواندن و پاک‌سازی لیست هدر (اعلانات در مرکز پیام‌ها باقی می‌مانند)'
                      }
                      className={`flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-semibold transition cursor-pointer ${
                        isLightMode
                          ? 'bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-50'
                          : 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/25'
                      }`}
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Clear All' : 'پاک‌سازی همه'}</span>
                    </button>
                  )}
                </div>

                <div className="max-h-72 overflow-y-auto custom-scrollbar divide-y divide-slate-100 dark:divide-white/5">
                  {commsPreviewLoading && commsPreview.length === 0 ? (
                    <div className="p-4 text-center text-xs text-slate-400">
                      {isEn ? 'Loading feed...' : 'در حال دریافت...'}
                    </div>
                  ) : commsPreview.length === 0 ? (
                    <div className="p-5 text-center space-y-1">
                      <div className={`text-xs font-semibold ${isLightMode ? 'text-slate-700' : 'text-slate-200'}`}>
                        {isEn ? 'No unread notifications' : 'اعلان خوانده‌نشده‌ای وجود ندارد'}
                      </div>
                      <div className={`text-[11px] leading-relaxed ${isLightMode ? 'text-slate-500' : 'text-slate-400'}`}>
                        {isEn
                          ? 'Previously read alerts remain accessible inside Inbox & Notifications Center.'
                          : 'پیام‌ها و اعلانات قبلی همچنان در مرکز پیام‌ها و اعلانات نگهداری می‌شوند.'}
                      </div>
                    </div>
                  ) : (
                    commsPreview.map((item) => (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onClick={async () => {
                          setCommsPreview((prev) => prev.filter((n) => n.id !== item.id));
                          if (!item.isRead) {
                            onUnreadCountSync?.(Math.max(0, unreadCommsCount - 1));
                            try {
                              const res = await markCommsNotificationRead(item.id, true);
                              onUnreadCountSync?.(res.unreadCount);
                            } catch {}
                          }
                          setCommsOpen(false);
                          onOpenCommunications(item.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            (e.currentTarget as HTMLDivElement).click();
                          }
                        }}
                        className={`group w-full px-3.5 py-2.5 flex items-start gap-2.5 text-start transition cursor-pointer ${
                          isLightMode
                            ? 'bg-indigo-50/40 hover:bg-indigo-50'
                            : 'bg-indigo-500/10 hover:bg-indigo-500/15'
                        }`}
                      >
                        <span
                          className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                            item.severity === 'critical' ? 'bg-rose-500' : 'bg-indigo-500'
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <div
                            dir={item.metadata?.subjectDir || 'auto'}
                            className="text-xs font-semibold truncate"
                          >
                            {isEn ? item.titleEn || item.title : item.title || item.titleEn}
                          </div>
                          <div
                            dir={item.metadata?.bodyDir || 'auto'}
                            className="text-[11px] opacity-75 line-clamp-1 mt-0.5"
                          >
                            {isEn ? item.summaryEn || item.summary : item.summary || item.summaryEn}
                          </div>
                          <div className="text-[10px] opacity-60 mt-0.5 font-mono tabular-nums">
                            {item.senderName} ·{' '}
                            {new Date(item.createdAt).toLocaleTimeString(isEn ? 'en-US' : 'fa-IR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            setCommsPreview((prev) => prev.filter((n) => n.id !== item.id));
                            if (!item.isRead) {
                              onUnreadCountSync?.(Math.max(0, unreadCommsCount - 1));
                              try {
                                const res = await markCommsNotificationRead(item.id, true);
                                onUnreadCountSync?.(res.unreadCount);
                              } catch {}
                            }
                          }}
                          title={
                            isEn
                              ? 'Clear from header tray (stays in Inbox Center)'
                              : 'حذف از لیست هدر (در مرکز پیام‌ها باقی می‌ماند)'
                          }
                          className={`p-1 rounded-md opacity-70 group-hover:opacity-100 shrink-0 transition cursor-pointer ${
                            isLightMode
                              ? 'hover:bg-indigo-100 text-indigo-700'
                              : 'hover:bg-white/10 text-indigo-300'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div
                  className={`p-2 border-t ${
                    isLightMode ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setCommsOpen(false);
                      onOpenCommunications();
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer transition"
                  >
                    <span>
                      {isEn ? 'Open Inbox & Notifications Center' : 'مشاهده کامل مرکز پیام‌ها و اعلانات'}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}


        {/* Separator */}
        <div className={`hidden sm:block h-5 w-px ${isLightMode ? 'bg-slate-300' : 'bg-white/10'}`}></div>

        {/* Redesigned Profile & Preferences Menu */}
        <div ref={profileRef}>
          <ProfileMenu
            open={profileOpen}
            onToggle={() => {
              const next = !profileOpen;
              setProfileOpen(next);
              if (next) setCommsOpen(false);
            }}
            onClose={() => setProfileOpen(false)}
            panelTheme={panelTheme}
            themeOptions={themeOptions}
            onChangeTheme={onChangeTheme}
            isThemeCustomized={isThemeCustomized}
            onResetThemeToDefault={onResetThemeToDefault}
            language={language}
            isRtl={isRtl}
            isEn={isEn}
            isLanguageCustomized={isCustomizedByUser}
            onChangeLanguage={setLanguage}
            onResetLanguageToDefault={resetToDefaultLanguage}
            displayName={displayName}
            displayRole={displayRole}
            displayEmail={displayEmail}
            userType={user?.userType}
            isSuperAdmin={isSuperAdmin}
            hasUpdate={hasUpdate}
            latestVersion={updateInfo?.latestVersion}
            onOpenProfileSecurity={onOpenProfileSecurity}
            onOpenUpdates={onOpenUpdateSettings || onOpenReleaseNotes}
            onLogout={logout}
            menuTitle={t('profile_menu_title')}
            updateTitle={t('update_available_title')}
          />
        </div>
      </div>
    </header>
  );
};

