import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { translations, TranslationKey, Language } from './translations';
import {
  CalendarSystem,
  formatPanelDate,
  formatPanelDateTime,
  formatPanelTime,
  getCalendarSystem,
  setActivePanelLanguage,
} from '../utils/dateLocale';

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language, isUserAction?: boolean) => void;
  resetToDefaultLanguage: () => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  isRtl: boolean;
  isEn: boolean;
  isFa: boolean;
  calendarSystem: CalendarSystem;
  formatDate: (value: string | Date | number | null | undefined, fallback?: string) => string;
  formatDateTime: (value: string | Date | number | null | undefined, options?: { withSeconds?: boolean; fallback?: string }) => string;
  formatTime: (value: string | Date | number | null | undefined, options?: { withSeconds?: boolean; fallback?: string }) => string;
  isCustomizedByUser: boolean;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    let initialLang: Language = 'fa';
    try {
      const userCustomized = localStorage.getItem('user_customized_language') === 'true';
      const saved = localStorage.getItem('app_language') as Language;
      if (userCustomized && (saved === 'fa' || saved === 'en')) {
        initialLang = saved;
      } else {
        const rawSettings = localStorage.getItem('nettopology_general_settings_v1');
        if (rawSettings) {
          const parsed = JSON.parse(rawSettings);
          if (parsed?.defaultLanguage === 'fa' || parsed?.defaultLanguage === 'en') {
            initialLang = parsed.defaultLanguage;
          } else if (saved === 'fa' || saved === 'en') {
            initialLang = saved;
          }
        } else if (saved === 'fa' || saved === 'en') {
          initialLang = saved;
        }
      }
    } catch (e) {}
    if (typeof document !== 'undefined') {
      document.documentElement.lang = initialLang;
      document.documentElement.dir = initialLang === 'fa' ? 'rtl' : 'ltr';
    }
    setActivePanelLanguage(initialLang);
    return initialLang; // Default fallback language aligns with system default (fa)
  });

  const [isCustomizedByUser, setIsCustomizedByUser] = useState<boolean>(() => {
    try {
      return localStorage.getItem('user_customized_language') === 'true';
    } catch {
      return false;
    }
  });

  const setLanguage = useCallback((lang: Language, isUserAction: boolean = true) => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
    }
    setLanguageState((prev) => {
      if (prev === lang) return prev;
      return lang;
    });
    try {
      localStorage.setItem('app_language', lang);
      if (isUserAction) {
        localStorage.setItem('user_customized_language', 'true');
        setIsCustomizedByUser(true);
      }
    } catch (e) {}
  }, []);

  const resetToDefaultLanguage = useCallback(() => {
    try {
      localStorage.removeItem('user_customized_language');
      setIsCustomizedByUser(false);
      const rawSettings = localStorage.getItem('nettopology_general_settings_v1');
      let fallbackLang: Language = 'fa';
      if (rawSettings) {
        const parsed = JSON.parse(rawSettings);
        if (parsed?.defaultLanguage === 'fa' || parsed?.defaultLanguage === 'en') {
          fallbackLang = parsed.defaultLanguage;
        }
      }
      setLanguageState((prev) => (prev === fallbackLang ? prev : fallbackLang));
      localStorage.setItem('app_language', fallbackLang);
    } catch (e) {}
  }, []);

  // Listen for system-wide settings updates broadcast by Super Admin
  useEffect(() => {
    const handleSettingsChanged = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const newLang = detail?.settings?.defaultLanguage;
      if (newLang === 'fa' || newLang === 'en') {
        // STRICT RULE: Super Admin sets DEFAULT language for uncustomized users/sessions.
        // If current user explicitly chose their own language, NEVER override it!
        const userCustomized = localStorage.getItem('user_customized_language') === 'true';
        if (!userCustomized) {
          setLanguageState((prev) => (prev === newLang ? prev : newLang));
          try {
            localStorage.setItem('app_language', newLang);
          } catch (err) {}
        }
      }
    };
    window.addEventListener('nettopology_general_settings_changed', handleSettingsChanged);
    return () => {
      window.removeEventListener('nettopology_general_settings_changed', handleSettingsChanged);
    };
  }, []);

  const isRtl = language === 'fa';
  const isEn = language === 'en';
  const isFa = language === 'fa';

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    setActivePanelLanguage(language);
  }, [language, isRtl]);

  const calendarSystem = useMemo(() => getCalendarSystem(language), [language]);
  const formatDate = useCallback(
    (value: string | Date | number | null | undefined, fallback?: string) =>
      formatPanelDate(value, language, fallback),
    [language]
  );
  const formatDateTime = useCallback(
    (value: string | Date | number | null | undefined, options?: { withSeconds?: boolean; fallback?: string }) =>
      formatPanelDateTime(value, language, options),
    [language]
  );
  const formatTime = useCallback(
    (value: string | Date | number | null | undefined, options?: { withSeconds?: boolean; fallback?: string }) =>
      formatPanelTime(value, language, options),
    [language]
  );

  const t = useCallback((key: TranslationKey, params?: Record<string, string | number>): string => {
    const dict = translations[language] || translations.en;
    let text: string = (dict as any)[key] || (translations.en as any)[key] || key;

    if (params) {
      Object.entries(params).forEach(([paramKey, paramVal]) => {
        text = text.replace(new RegExp(`{${paramKey}}`, 'g'), String(paramVal));
      });
    }

    return text;
  }, [language]);

  const contextValue = useMemo(() => ({
    language,
    setLanguage,
    resetToDefaultLanguage,
    t,
    isRtl,
    isEn,
    isFa,
    calendarSystem,
    formatDate,
    formatDateTime,
    formatTime,
    isCustomizedByUser,
  }), [language, setLanguage, resetToDefaultLanguage, t, isRtl, isEn, isFa, calendarSystem, formatDate, formatDateTime, formatTime, isCustomizedByUser]);

  return (
    <LanguageContext.Provider value={contextValue}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = (): LanguageContextType => {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
