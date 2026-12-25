import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Navbar, ThemeType } from './components/Navbar';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ReleaseNotesModal } from './components/ReleaseNotesModal';
import { LoginPage } from './components/login/LoginPage';
import { CommunicationsCenterView } from './components/comms/CommunicationsCenterView';
import { FooterTeamChatDock } from './components/comms/FooterTeamChatDock';
import { AuditLogsView, ActiveLogSection } from './components/logs/AuditLogsView';
import { UserProfileSecurityView, ProfileSubTab } from './components/profile/UserProfileSecurityView';
import { SettingsView } from './components/settings/SettingsView';
import { ActiveDirectoryTab } from './components/settings/ActiveDirectoryTab';
import { GeneralSettingsView } from './components/settings/GeneralSettingsView';
import { PanelServicesView } from './components/settings/PanelServicesView';
import { LdapConnectionSettingsView } from './components/settings/LdapConnectionSettingsView';
import { PanelUpdateSettingsView } from './components/settings/PanelUpdateSettingsView';
import { EmailSettingsView } from './components/settings/EmailSettingsView';
import { LogRetentionSettingsView } from './components/settings/LogRetentionSettingsView';
import { LocationsAndParkingTypesPanel } from './components/common/LocationsAndParkingTypesPanel';
import { VamDashboardPage } from './components/visitor/VamDashboardPage';
import { VamVisitorsPage } from './components/visitor/VamVisitorsPage';
import { VamRequestsPage } from './components/visitor/VamRequestsPage';
import { VamGuardOpsPage } from './components/visitor/VamGuardOpsPage';
import { VamCalendarPage } from './components/visitor/VamCalendarSection';
import { VamRestrictionsPage } from './components/visitor/VamRestrictionsPage';
import { VamVehiclesPage } from './components/visitor/VamVehiclesPage';
import { IncDashboardPage } from './components/incident/IncDashboardPage';
import { IncListPage } from './components/incident/IncListPage';
import { IncDetailPage } from './components/incident/IncDetailPage';
import { IncInvestigationsPage } from './components/incident/IncInvestigationsPage';
import { IncLogbookPage } from './components/incident/IncLogbookPage';
import { IncReportsPage } from './components/incident/IncReportsPage';
import { PrkDashboardPage } from './components/parking/PrkDashboardPage';
import { PrkAreasPage } from './components/parking/PrkAreasPage';
import { PrkPermissionsPage } from './components/parking/PrkPermissionsPage';
import { PrkAssignmentsPage } from './components/parking/PrkAssignmentsPage';
import { PrkOperationsPage } from './components/parking/PrkOperationsPage';
import { PrkViolationsPage } from './components/parking/PrkViolationsPage';
import { PrkReportsPage } from './components/parking/PrkReportsPage';
import { MovDashboardPage } from './components/movement/MovDashboardPage';
import { MovRequestsPage } from './components/movement/MovRequestsPage';
import { MovDetailPage } from './components/movement/MovDetailPage';
import { MovOperationsPage } from './components/movement/MovOperationsPage';
import { MovReturnsPage } from './components/movement/MovReturnsPage';
import { MovDiscrepanciesPage } from './components/movement/MovDiscrepanciesPage';
import { MovReportsPage } from './components/movement/MovReportsPage';
import { PatDashboardPage } from './components/patrol/PatDashboardPage';
import { PatConfigPage } from './components/patrol/PatConfigPage';
import { PatPlanningPage } from './components/patrol/PatPlanningPage';
import { PatOperationsPage } from './components/patrol/PatOperationsPage';
import { PatObservationsPage } from './components/patrol/PatObservationsPage';
import { PatReportsPage } from './components/patrol/PatReportsPage';
import { KeyDashboardPage } from './components/keys/KeyDashboardPage';
import { KeyRegistryPage } from './components/keys/KeyRegistryPage';
import { KeyOperationsPage } from './components/keys/KeyOperationsPage';
import { KeyIncidentsPage } from './components/keys/KeyIncidentsPage';
import { KeyReportsPage } from './components/keys/KeyReportsPage';
import { EmgDashboardPage } from './components/emergency/EmgDashboardPage';
import { EmgPlansPage } from './components/emergency/EmgPlansPage';
import { EmgTeamsPage } from './components/emergency/EmgTeamsPage';
import { EmgCommandPage } from './components/emergency/EmgCommandPage';
import { EmgAccountabilityPage } from './components/emergency/EmgAccountabilityPage';
import { EmgDrillsPage } from './components/emergency/EmgDrillsPage';
import { EmgReviewReportsPage } from './components/emergency/EmgReviewReportsPage';
import { SccDashboardPage } from './components/commandCenter/SccDashboardPage';
import { SccMonitoringPage } from './components/commandCenter/SccMonitoringPage';
import { SccAlertsPage } from './components/commandCenter/SccAlertsPage';
import { SccRiskPage } from './components/commandCenter/SccRiskPage';
import { SccAiPage } from './components/commandCenter/SccAiPage';
import { SccAnalyticsPage } from './components/commandCenter/SccAnalyticsPage';
import { hasSccPermission } from './utils/sccPermissions';
import { MyWorkPage } from './components/workflow/MyWorkPage';
import { OrgApprovalMatrixPage } from './components/workflow/OrgApprovalMatrixPage';
import { WorkflowTemplatesPage } from './components/workflow/WorkflowTemplatesPage';
import { DelegationManagementPage } from './components/workflow/DelegationManagementPage';
import { useLanguage } from './i18n';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UpdateProvider } from './context/UpdateContext';
import { ModalDockProvider } from './context/ModalDockContext';
import { APP_VERSION } from './appVersion';
import {
  ActiveDirectoryConfig,
  PanelGeneralSettings,
} from './types';
import {
  loadActiveDirectoryConfig,
  saveActiveDirectoryConfig,
  syncActiveDirectoryConfigFromDatabase,
  syncAccessPoliciesFromDatabase,
  syncLocalGroupsFromDatabase,
  syncLocalUsersFromDatabase,
  syncGeneralSettingsFromDatabase,
  isTabAllowed,
} from './services/settingsStorage';
import { fetchUnreadCommsCounts, connectCommsWebSocket } from './services/commsApi';
import { updateDocumentFavicon } from './utils/favicon';
import { isUserSuperAdmin } from './utils/rbac';

const THEME_STORAGE_KEY = 'nettopology_theme';
const SIDEBAR_COLLAPSED_KEY = 'basepanel_sidebar_collapsed';
const SIDEBAR_WIDTH_KEY = 'basepanel_sidebar_width_px';

const VALID_TABS: ActiveTab[] = [
  'communications',
  'logs',
  'profile-security',
  'settings',
  'settings-users',
  'settings-ad',
  'settings-rbac',
  'settings-backup',
  'settings-log-retention',
  'general-settings',
  'settings-services',
  'settings-ldap',
  'settings-update',
  'settings-email',
  'settings-alerts',
  'settings-locations',
  'vam-dashboard',
  'vam-visitors',
  'vam-requests',
  'vam-today',
  'vam-calendar',
  'vam-inside',
  'vam-history',
  'vam-restrictions',
  'vam-restriction-history',
  'vam-vehicles',
  'vam-vehicle-history',
  'inc-dashboard',
  'inc-all',
  'inc-mine',
  'inc-open',
  'inc-review',
  'inc-closed',
  'inc-detail',
  'inc-logbook-daily',
  'inc-logbook-all',
  'inc-investigations',
  'inc-actions',
  'inc-reports',
  'prk-dashboard',
  'prk-areas',
  'prk-permissions',
  'prk-assignments',
  'prk-operations',
  'prk-violations',
  'prk-reports',
  'mov-dashboard',
  'mov-requests',
  'mov-operations',
  'mov-external',
  'mov-returns',
  'mov-discrepancies',
  'mov-reports',
  'mov-detail',
  'pat-dashboard',
  'pat-config',
  'pat-planning',
  'pat-operations',
  'pat-observations',
  'pat-reports',
  'key-dashboard',
  'key-registry',
  'key-operations',
  'key-incidents',
  'key-reports',
  'emg-dashboard',
  'emg-plans',
  'emg-teams',
  'emg-live',
  'emg-accountability',
  'emg-drills',
  'emg-reviews',
  'scc-dashboard',
  'scc-buildings',
  'scc-timeline',
  'scc-operations',
  'scc-alerts',
  'scc-alerts-critical',
  'scc-alerts-mine',
  'scc-risk',
  'scc-patterns',
  'scc-risk-history',
  'scc-ai-ask',
  'scc-ai-reports',
  'scc-ai-recommendations',
  'scc-analytics',
  'scc-performance',
  'scc-building-reports',
  'wf-inbox',
  'wf-pending',
  'wf-tasks',
  'wf-submitted',
  'wf-completed',
  'wf-watching',
  'wf-matrix',
  'wf-templates',
  'wf-delegations',
];

function getInitialTheme(): ThemeType {
  if (typeof window === 'undefined') return 'obsidian';
  const stored = localStorage.getItem(THEME_STORAGE_KEY) as ThemeType | null;
  if (
    stored &&
    ['obsidian', 'emerald', 'cobalt', 'rose', 'amber', 'light', 'google-dark'].includes(stored)
  ) {
    return stored;
  }
  return 'obsidian';
}

function applyThemeClass(theme: ThemeType) {
  if (typeof document === 'undefined') return;
  const themeClasses = [
    'theme-obsidian',
    'theme-emerald',
    'theme-cobalt',
    'theme-rose',
    'theme-amber',
    'theme-light',
    'theme-google-dark',
  ];
  document.body.classList.remove(...themeClasses);
  document.body.classList.add(`theme-${theme}`);
}

const DEFAULT_GENERAL_SETTINGS: PanelGeneralSettings = {
  panelTitle: 'BasePanel',
  panelSubtitle: 'Enterprise Base Management Panel',
  defaultTheme: 'obsidian',
  defaultLanguage: 'fa',
  logoType: 'default',
  logoPreset: 'shield',
  logoCustomUrl: '',
  faviconType: 'default',
  faviconCustomUrl: '',
} as PanelGeneralSettings;

function MainShell() {
  const { t, isRtl, isEn, setLanguage } = useLanguage();
  const { user, isAuthenticated, isLoading: authLoading, effectivePolicy } = useAuth();
  const isSuperAdmin = isUserSuperAdmin(user, effectivePolicy);

  const [panelTheme, setPanelTheme] = useState<ThemeType>(getInitialTheme);
  const isLightMode = panelTheme === 'light';

  const [generalSettings, setGeneralSettings] = useState<PanelGeneralSettings>(
    DEFAULT_GENERAL_SETTINGS
  );
  const [generalSettingsLoaded, setGeneralSettingsLoaded] = useState<boolean>(false);
  const [adConfig, setAdConfig] = useState<ActiveDirectoryConfig>(() => loadActiveDirectoryConfig());

  const [activeTab, setActiveTab] = useState<ActiveTab>('communications');
  const [visitedTabs, setVisitedTabs] = useState<ActiveTab[]>(['communications']);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  });
  const [sidebarWidthPx, setSidebarWidthPx] = useState<number>(() => {
    if (typeof window === 'undefined') return 256;
    const raw = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    return Number.isFinite(raw) ? Math.min(600, Math.max(160, raw)) : 256;
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const [isReleaseNotesOpen, setIsReleaseNotesOpen] = useState(false);

  // Communications live state
  const [unreadCommsCount, setUnreadCommsCount] = useState(0);
  const [commsLiveRevision, setCommsLiveRevision] = useState(0);
  const [focusedCommsId, setFocusedCommsId] = useState<string | null>(null);
  const [focusedCommsViewMode, setFocusedCommsViewMode] = useState<
    'inbox' | 'channels' | 'tracker' | 'approvals' | null
  >(null);
  const [focusedCommsChannelId, setFocusedCommsChannelId] = useState<string | null>(null);

  // Profile & Audit initial sub-tab states
  const [profileInitialSubTab, setProfileInitialSubTab] = useState<ProfileSubTab | null>(null);
  const [auditInitialSection, setAuditInitialSection] = useState<ActiveLogSection | null>(null);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [lastIncListTab, setLastIncListTab] = useState<ActiveTab>('inc-all');
  const [selectedMovementId, setSelectedMovementId] = useState<string | null>(null);
  const [lastMovListTab, setLastMovListTab] = useState<ActiveTab>('mov-requests');

  const commsSocketRef = useRef<{ close: () => void } | null>(null);

  // Apply theme to <body>
  useEffect(() => {
    applyThemeClass(panelTheme);
  }, [panelTheme]);

  // Keep visited tabs tracked for smooth switching & notify active tab to refresh stale lists
  useEffect(() => {
    setVisitedTabs((prev) => (prev.includes(activeTab) ? prev : [...prev, activeTab]));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexora:tab-activated', { detail: { tab: activeTab } }));
    }
  }, [activeTab]);

  // Load general settings (publicly before login too, for branding & login visual)
  const refreshGeneralSettings = useCallback(async () => {
    try {
      const cfg = await syncGeneralSettingsFromDatabase();
      if (cfg && typeof cfg === 'object') {
        const merged = { ...DEFAULT_GENERAL_SETTINGS, ...cfg };
        setGeneralSettings(merged);
        if (merged.panelTitle) {
          document.title = merged.panelTitle;
        }
        updateDocumentFavicon(merged as any);
        if (
          typeof window !== 'undefined' &&
          localStorage.getItem('user_customized_theme') !== 'true' &&
          merged.defaultTheme
        ) {
          setPanelTheme(merged.defaultTheme as ThemeType);
        }
        if (
          typeof window !== 'undefined' &&
          localStorage.getItem('user_customized_language') !== 'true' &&
          (merged.defaultLanguage === 'fa' || merged.defaultLanguage === 'en')
        ) {
          setLanguage(merged.defaultLanguage);
        }
      }
    } catch {
      // keep defaults
    } finally {
      setGeneralSettingsLoaded(true);
    }
  }, [setLanguage]);

  useEffect(() => {
    void refreshGeneralSettings();
  }, [refreshGeneralSettings]);

  // Sync admin/settings state when authenticated
  const refreshAdminStores = useCallback(async () => {
    await Promise.allSettled([
      syncActiveDirectoryConfigFromDatabase().then((cfg) => {
        if (cfg) setAdConfig(cfg);
      }),
      syncAccessPoliciesFromDatabase(),
      syncLocalGroupsFromDatabase(),
      syncLocalUsersFromDatabase(),
    ]);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshAdminStores();
    fetchUnreadCommsCounts(true)
      .then((res) => setUnreadCommsCount(res.unreadCount ?? 0))
      .catch(() => {});

    const socket = connectCommsWebSocket(() => {
      setCommsLiveRevision((prev) => prev + 1);
      fetchUnreadCommsCounts(true)
        .then((res) => setUnreadCommsCount(res.unreadCount ?? 0))
        .catch(() => {});
    });
    commsSocketRef.current = socket;
    return () => {
      try {
        commsSocketRef.current?.close();
      } catch {}
      commsSocketRef.current = null;
    };
  }, [isAuthenticated, refreshAdminStores]);

  // Redirect away from disallowed tab based on RBAC
  useEffect(() => {
    if (!isAuthenticated) return;
    if (!VALID_TABS.includes(activeTab)) {
      setActiveTab('communications');
      return;
    }
    if (!isSuperAdmin && (activeTab.startsWith('settings') || activeTab === 'general-settings')) {
      setActiveTab('profile-security');
      return;
    }
    if (!isTabAllowed(activeTab, effectivePolicy, user)) {
      setActiveTab('profile-security');
    }
  }, [isAuthenticated, activeTab, isSuperAdmin, effectivePolicy, user]);

  const handleChangeTheme = (nextTheme: ThemeType) => {
    setPanelTheme(nextTheme);
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    localStorage.setItem('user_customized_theme', 'true');
  };

  const handleResetThemeToDefault = () => {
    localStorage.removeItem('user_customized_theme');
    const def = (generalSettings.defaultTheme as ThemeType) || 'obsidian';
    setPanelTheme(def);
    localStorage.setItem(THEME_STORAGE_KEY, def);
  };

  const handleToggleSidebarCollapse = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      return next;
    });
  };

  const handleSidebarResizeCommit = (widthPx: number, shouldExpand?: boolean) => {
    const clamped = Math.min(600, Math.max(160, Math.round(widthPx)));
    setSidebarWidthPx(clamped);
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(clamped));
    if (shouldExpand) {
      setIsSidebarCollapsed(false);
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, 'false');
    }
  };

  const handleSaveAdConfig = (newConfig: ActiveDirectoryConfig, skipBackendPost = false) => {
    setAdConfig(newConfig);
    saveActiveDirectoryConfig(newConfig, { skipBackendPost });
  };

  const openNotificationSettings = () => {
    setProfileInitialSubTab('notifications');
    setActiveTab('profile-security');
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-200">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-2 border-indigo-500/30 border-t-cyan-400 animate-spin" />
          <span className="text-xs font-mono text-slate-400">
            {isEn ? 'Loading BasePanel...' : 'در حال بارگذاری BasePanel...'}
          </span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginPage
        currentTheme={panelTheme as any}
        onThemeChange={(theme) => handleChangeTheme(theme as ThemeType)}
        initialSettings={generalSettings}
        isSettingsLoading={!generalSettingsLoaded}
      />
    );
  }

  const isSettingsGroupTab =
    activeTab === 'settings-users' ||
    activeTab === 'settings-rbac' ||
    activeTab === 'settings-backup' ||
    activeTab === 'settings-alerts';

  const settingsSubTab =
    activeTab === 'settings-rbac'
      ? 'rbac'
      : activeTab === 'settings-backup'
      ? 'backup'
      : activeTab === 'settings-alerts'
      ? 'alerts'
      : 'users';

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className={`h-dvh w-screen overflow-hidden flex flex-col font-sans ${
        isLightMode ? 'bg-slate-100 text-slate-900' : 'bg-[#060911] text-slate-100'
      }`}
    >
      {/* Header Navbar (Quick LLDP Scan removed) */}
      <Navbar
        panelTheme={panelTheme}
        onChangeTheme={handleChangeTheme}
        onResetThemeToDefault={handleResetThemeToDefault}
        onOpenReleaseNotes={() => setIsReleaseNotesOpen(true)}
        onOpenSettings={isSuperAdmin ? () => setActiveTab('general-settings') : undefined}
        onOpenUpdateSettings={isSuperAdmin ? () => setActiveTab('settings-update') : undefined}
        customTitle={generalSettings.panelTitle || 'BasePanel'}
        customSubtitle={generalSettings.panelSubtitle || ''}
        logoType={(generalSettings.logoType as any) || 'default'}
        logoPreset={generalSettings.logoPreset || 'shield'}
        logoCustomUrl={generalSettings.logoCustomUrl}
        isMobileMenuOpen={isMobileMenuOpen}
        onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
        unreadCommsCount={unreadCommsCount}
        commsLiveRevision={commsLiveRevision}
        onOpenCommunications={(notificationId) => {
          if (notificationId) {
            setFocusedCommsId(notificationId);
          }
          setFocusedCommsViewMode('inbox');
          setActiveTab('communications');
        }}
        onUnreadCountSync={(count) => setUnreadCommsCount(count)}
        onOpenProfileSecurity={() => setActiveTab('profile-security')}
      />

      {/* Main Content Shell */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        <Sidebar
          activeTab={activeTab}
          setActiveTab={(tab) => setActiveTab(tab)}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={handleToggleSidebarCollapse}
          sidebarWidthPx={sidebarWidthPx}
          onSidebarResizeCommit={handleSidebarResizeCommit}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          onOpenReleaseNotes={() => setIsReleaseNotesOpen(true)}
          effectivePolicy={effectivePolicy}
          user={user}
          isLightMode={isLightMode}
          unreadCommsCount={unreadCommsCount}
        />

        <main className="flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar">
          <ErrorBoundary>
            {/* Monitor & Analysis */}
            <div className={activeTab === 'communications' ? 'contents' : 'hidden'}>
              <CommunicationsCenterView
                isLightMode={isLightMode}
                onNavigateToTab={(tab) => setActiveTab(tab)}
                onOpenNotificationSettings={openNotificationSettings}
                onUnreadCountSync={(count) => setUnreadCommsCount(count)}
                liveRevision={commsLiveRevision}
                initialSelectedId={focusedCommsId}
                onConsumeInitialSelectedId={() => setFocusedCommsId(null)}
                initialViewMode={focusedCommsViewMode}
                initialChannelId={focusedCommsChannelId}
                onConsumeInitialApprovalView={() => {
                  setFocusedCommsViewMode(null);
                  setFocusedCommsChannelId(null);
                }}
              />
            </div>

            {visitedTabs.includes('logs') && (
              <div className={activeTab === 'logs' ? 'contents' : 'hidden'}>
                <AuditLogsView
                  isLightMode={isLightMode}
                  onNavigateToRetentionSettings={
                    isSuperAdmin ? () => setActiveTab('settings-log-retention') : undefined
                  }
                  initialSection={auditInitialSection}
                  onConsumeInitialFilter={() => setAuditInitialSection(null)}
                  effectivePolicy={effectivePolicy}
                  currentUser={user}
                />
              </div>
            )}

            {visitedTabs.includes('profile-security') && (
              <div className={activeTab === 'profile-security' ? 'contents' : 'hidden'}>
                <UserProfileSecurityView
                  isLightMode={isLightMode}
                  onNavigateToCommunications={() => setActiveTab('communications')}
                  initialSubTab={profileInitialSubTab}
                  onConsumeInitialSubTab={() => setProfileInitialSubTab(null)}
                />
              </div>
            )}

            {/* NEXORA Phase 2: Visitor & Access Management (RBAC-guarded per tab) */}
            {visitedTabs.includes('vam-dashboard') && isTabAllowed('vam-dashboard', effectivePolicy, user) && (
              <div className={activeTab === 'vam-dashboard' ? 'contents' : 'hidden'}>
                <VamDashboardPage
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onNavigate={(tab) => {
                    if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                      setActiveTab(tab as ActiveTab);
                    }
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('vam-visitors') && isTabAllowed('vam-visitors', effectivePolicy, user) && (
              <div className={activeTab === 'vam-visitors' ? 'contents' : 'hidden'}>
                <VamVisitorsPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('vam-requests') && isTabAllowed('vam-requests', effectivePolicy, user) && (
              <div className={activeTab === 'vam-requests' ? 'contents' : 'hidden'}>
                <VamRequestsPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('vam-today') && isTabAllowed('vam-today', effectivePolicy, user) && (
              <div className={activeTab === 'vam-today' ? 'contents' : 'hidden'}>
                <VamGuardOpsPage mode="today" isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('vam-calendar') && isTabAllowed('vam-calendar', effectivePolicy, user) && (
              <div className={activeTab === 'vam-calendar' ? 'contents' : 'hidden'}>
                <VamCalendarPage
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onNavigate={(tab) => {
                    if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                      setActiveTab(tab as ActiveTab);
                    }
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('vam-inside') && isTabAllowed('vam-inside', effectivePolicy, user) && (
              <div className={activeTab === 'vam-inside' ? 'contents' : 'hidden'}>
                <VamGuardOpsPage mode="inside" isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('vam-history') && isTabAllowed('vam-history', effectivePolicy, user) && (
              <div className={activeTab === 'vam-history' ? 'contents' : 'hidden'}>
                <VamGuardOpsPage mode="history" isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('vam-restrictions') && isTabAllowed('vam-restrictions', effectivePolicy, user) && (
              <div className={activeTab === 'vam-restrictions' ? 'contents' : 'hidden'}>
                <VamRestrictionsPage mode="list" isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('vam-restriction-history') && isTabAllowed('vam-restriction-history', effectivePolicy, user) && (
              <div className={activeTab === 'vam-restriction-history' ? 'contents' : 'hidden'}>
                <VamRestrictionsPage mode="history" isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('vam-vehicles') && isTabAllowed('vam-vehicles', effectivePolicy, user) && (
              <div className={activeTab === 'vam-vehicles' ? 'contents' : 'hidden'}>
                <VamVehiclesPage mode="records" isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('vam-vehicle-history') && isTabAllowed('vam-vehicle-history', effectivePolicy, user) && (
              <div className={activeTab === 'vam-vehicle-history' ? 'contents' : 'hidden'}>
                <VamVehiclesPage mode="history" isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {/* NEXORA Phase 3: Incident Management & Occurrence Logbook (RBAC-guarded per tab) */}
            {visitedTabs.includes('inc-dashboard') && isTabAllowed('inc-dashboard', effectivePolicy, user) && (
              <div className={activeTab === 'inc-dashboard' ? 'contents' : 'hidden'}>
                <IncDashboardPage
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onNavigate={(tab) => {
                    if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                      setActiveTab(tab as ActiveTab);
                    }
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('inc-all') && isTabAllowed('inc-all', effectivePolicy, user) && (
              <div className={activeTab === 'inc-all' ? 'contents' : 'hidden'}>
                <IncListPage
                  scope="all"
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onSelectIncident={(id) => {
                    setLastIncListTab('inc-all');
                    setSelectedIncidentId(id);
                    setActiveTab('inc-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('inc-mine') && isTabAllowed('inc-mine', effectivePolicy, user) && (
              <div className={activeTab === 'inc-mine' ? 'contents' : 'hidden'}>
                <IncListPage
                  scope="mine"
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onSelectIncident={(id) => {
                    setLastIncListTab('inc-mine');
                    setSelectedIncidentId(id);
                    setActiveTab('inc-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('inc-open') && isTabAllowed('inc-open', effectivePolicy, user) && (
              <div className={activeTab === 'inc-open' ? 'contents' : 'hidden'}>
                <IncListPage
                  scope="open"
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onSelectIncident={(id) => {
                    setLastIncListTab('inc-open');
                    setSelectedIncidentId(id);
                    setActiveTab('inc-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('inc-review') && isTabAllowed('inc-review', effectivePolicy, user) && (
              <div className={activeTab === 'inc-review' ? 'contents' : 'hidden'}>
                <IncListPage
                  scope="review"
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onSelectIncident={(id) => {
                    setLastIncListTab('inc-review');
                    setSelectedIncidentId(id);
                    setActiveTab('inc-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('inc-closed') && isTabAllowed('inc-closed', effectivePolicy, user) && (
              <div className={activeTab === 'inc-closed' ? 'contents' : 'hidden'}>
                <IncListPage
                  scope="closed"
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onSelectIncident={(id) => {
                    setLastIncListTab('inc-closed');
                    setSelectedIncidentId(id);
                    setActiveTab('inc-detail');
                  }}
                />
              </div>
            )}

            {activeTab === 'inc-detail' && selectedIncidentId && isTabAllowed('inc-detail', effectivePolicy, user) && (
              <IncDetailPage
                incidentId={selectedIncidentId}
                isEn={isEn}
                isLightMode={isLightMode}
                onBack={() => setActiveTab(lastIncListTab)}
              />
            )}

            {visitedTabs.includes('inc-investigations') && isTabAllowed('inc-investigations', effectivePolicy, user) && (
              <div className={activeTab === 'inc-investigations' ? 'contents' : 'hidden'}>
                <IncInvestigationsPage
                  mode="cases"
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onSelectIncident={(id) => {
                    setLastIncListTab('inc-investigations');
                    setSelectedIncidentId(id);
                    setActiveTab('inc-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('inc-actions') && isTabAllowed('inc-actions', effectivePolicy, user) && (
              <div className={activeTab === 'inc-actions' ? 'contents' : 'hidden'}>
                <IncInvestigationsPage
                  mode="actions"
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onSelectIncident={(id) => {
                    setLastIncListTab('inc-actions');
                    setSelectedIncidentId(id);
                    setActiveTab('inc-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('inc-logbook-daily') && isTabAllowed('inc-logbook-daily', effectivePolicy, user) && (
              <div className={activeTab === 'inc-logbook-daily' ? 'contents' : 'hidden'}>
                <IncLogbookPage
                  mode="daily"
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onSelectIncident={(id) => {
                    setLastIncListTab('inc-logbook-daily');
                    setSelectedIncidentId(id);
                    setActiveTab('inc-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('inc-logbook-all') && isTabAllowed('inc-logbook-all', effectivePolicy, user) && (
              <div className={activeTab === 'inc-logbook-all' ? 'contents' : 'hidden'}>
                <IncLogbookPage
                  mode="all"
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onSelectIncident={(id) => {
                    setLastIncListTab('inc-logbook-all');
                    setSelectedIncidentId(id);
                    setActiveTab('inc-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('inc-reports') && isTabAllowed('inc-reports', effectivePolicy, user) && (
              <div className={activeTab === 'inc-reports' ? 'contents' : 'hidden'}>
                <IncReportsPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {/* NEXORA Phase 4: Parking Management (RBAC-guarded per tab) */}
            {visitedTabs.includes('prk-dashboard') && isTabAllowed('prk-dashboard', effectivePolicy, user) && (
              <div className={activeTab === 'prk-dashboard' ? 'contents' : 'hidden'}>
                <PrkDashboardPage
                  isLightMode={isLightMode}
                  onNavigate={(tab) => {
                    if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                      setActiveTab(tab as ActiveTab);
                    }
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('prk-areas') && isTabAllowed('prk-areas', effectivePolicy, user) && (
              <div className={activeTab === 'prk-areas' ? 'contents' : 'hidden'}>
                <PrkAreasPage isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('prk-permissions') && isTabAllowed('prk-permissions', effectivePolicy, user) && (
              <div className={activeTab === 'prk-permissions' ? 'contents' : 'hidden'}>
                <PrkPermissionsPage isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('prk-assignments') && isTabAllowed('prk-assignments', effectivePolicy, user) && (
              <div className={activeTab === 'prk-assignments' ? 'contents' : 'hidden'}>
                <PrkAssignmentsPage isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('prk-operations') && isTabAllowed('prk-operations', effectivePolicy, user) && (
              <div className={activeTab === 'prk-operations' ? 'contents' : 'hidden'}>
                <PrkOperationsPage isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('prk-violations') && isTabAllowed('prk-violations', effectivePolicy, user) && (
              <div className={activeTab === 'prk-violations' ? 'contents' : 'hidden'}>
                <PrkViolationsPage isLightMode={isLightMode} />
              </div>
            )}

            {visitedTabs.includes('prk-reports') && isTabAllowed('prk-reports', effectivePolicy, user) && (
              <div className={activeTab === 'prk-reports' ? 'contents' : 'hidden'}>
                <PrkReportsPage isLightMode={isLightMode} />
              </div>
            )}

            {/* NEXORA Phase 4: Material Movement Management (RBAC-guarded per tab) */}
            {visitedTabs.includes('mov-dashboard') && isTabAllowed('mov-dashboard', effectivePolicy, user) && (
              <div className={activeTab === 'mov-dashboard' ? 'contents' : 'hidden'}>
                <MovDashboardPage
                  isLightMode={isLightMode}
                  onNavigate={(tab) => {
                    if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                      setActiveTab(tab as ActiveTab);
                    }
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('mov-requests') && isTabAllowed('mov-requests', effectivePolicy, user) && (
              <div className={activeTab === 'mov-requests' ? 'contents' : 'hidden'}>
                <MovRequestsPage
                  isLightMode={isLightMode}
                  onOpenDetail={(id) => {
                    setLastMovListTab('mov-requests');
                    setSelectedMovementId(id);
                    setActiveTab('mov-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('mov-external') && isTabAllowed('mov-external', effectivePolicy, user) && (
              <div className={activeTab === 'mov-external' ? 'contents' : 'hidden'}>
                <MovRequestsPage
                  isLightMode={isLightMode}
                  externalOnly
                  onOpenDetail={(id) => {
                    setLastMovListTab('mov-external');
                    setSelectedMovementId(id);
                    setActiveTab('mov-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('mov-operations') && isTabAllowed('mov-operations', effectivePolicy, user) && (
              <div className={activeTab === 'mov-operations' ? 'contents' : 'hidden'}>
                <MovOperationsPage
                  isLightMode={isLightMode}
                  onOpenDetail={(id) => {
                    setLastMovListTab('mov-operations');
                    setSelectedMovementId(id);
                    setActiveTab('mov-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('mov-returns') && isTabAllowed('mov-returns', effectivePolicy, user) && (
              <div className={activeTab === 'mov-returns' ? 'contents' : 'hidden'}>
                <MovReturnsPage
                  isLightMode={isLightMode}
                  onOpenDetail={(id) => {
                    setLastMovListTab('mov-returns');
                    setSelectedMovementId(id);
                    setActiveTab('mov-detail');
                  }}
                />
              </div>
            )}

            {visitedTabs.includes('mov-discrepancies') && isTabAllowed('mov-discrepancies', effectivePolicy, user) && (
              <div className={activeTab === 'mov-discrepancies' ? 'contents' : 'hidden'}>
                <MovDiscrepanciesPage
                  isLightMode={isLightMode}
                  onOpenDetail={(id) => {
                    setLastMovListTab('mov-discrepancies');
                    setSelectedMovementId(id);
                    setActiveTab('mov-detail');
                  }}
                />
              </div>
            )}

            {activeTab === 'mov-detail' && selectedMovementId && isTabAllowed('mov-detail', effectivePolicy, user) && (
              <MovDetailPage
                isLightMode={isLightMode}
                movementId={selectedMovementId}
                onBack={() => setActiveTab(lastMovListTab)}
              />
            )}

            {visitedTabs.includes('mov-reports') && isTabAllowed('mov-reports', effectivePolicy, user) && (
              <div className={activeTab === 'mov-reports' ? 'contents' : 'hidden'}>
                <MovReportsPage isLightMode={isLightMode} />
              </div>
            )}

            {/* NEXORA Phase 5: Patrol Management (RBAC-guarded per tab) */}
            {visitedTabs.includes('pat-dashboard') && isTabAllowed('pat-dashboard', effectivePolicy, user) && (
              <div className={activeTab === 'pat-dashboard' ? 'contents' : 'hidden'}>
                <PatDashboardPage
                  isLightMode={isLightMode}
                  onNavigate={(tab) => {
                    if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                      setActiveTab(tab as ActiveTab);
                    }
                  }}
                />
              </div>
            )}
            {visitedTabs.includes('pat-config') && isTabAllowed('pat-config', effectivePolicy, user) && (
              <div className={activeTab === 'pat-config' ? 'contents' : 'hidden'}>
                <PatConfigPage isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('pat-planning') && isTabAllowed('pat-planning', effectivePolicy, user) && (
              <div className={activeTab === 'pat-planning' ? 'contents' : 'hidden'}>
                <PatPlanningPage
                  isLightMode={isLightMode}
                  onStartedPatrol={() => {
                    if (isTabAllowed('pat-operations', effectivePolicy, user)) setActiveTab('pat-operations');
                  }}
                />
              </div>
            )}
            {visitedTabs.includes('pat-operations') && isTabAllowed('pat-operations', effectivePolicy, user) && (
              <div className={activeTab === 'pat-operations' ? 'contents' : 'hidden'}>
                <PatOperationsPage isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('pat-observations') && isTabAllowed('pat-observations', effectivePolicy, user) && (
              <div className={activeTab === 'pat-observations' ? 'contents' : 'hidden'}>
                <PatObservationsPage isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('pat-reports') && isTabAllowed('pat-reports', effectivePolicy, user) && (
              <div className={activeTab === 'pat-reports' ? 'contents' : 'hidden'}>
                <PatReportsPage isLightMode={isLightMode} />
              </div>
            )}

            {/* NEXORA Phase 5: Key Management (RBAC-guarded per tab) */}
            {visitedTabs.includes('key-dashboard') && isTabAllowed('key-dashboard', effectivePolicy, user) && (
              <div className={activeTab === 'key-dashboard' ? 'contents' : 'hidden'}>
                <KeyDashboardPage
                  isLightMode={isLightMode}
                  onNavigate={(tab) => {
                    if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                      setActiveTab(tab as ActiveTab);
                    }
                  }}
                />
              </div>
            )}
            {visitedTabs.includes('key-registry') && isTabAllowed('key-registry', effectivePolicy, user) && (
              <div className={activeTab === 'key-registry' ? 'contents' : 'hidden'}>
                <KeyRegistryPage isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('key-operations') && isTabAllowed('key-operations', effectivePolicy, user) && (
              <div className={activeTab === 'key-operations' ? 'contents' : 'hidden'}>
                <KeyOperationsPage isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('key-incidents') && isTabAllowed('key-incidents', effectivePolicy, user) && (
              <div className={activeTab === 'key-incidents' ? 'contents' : 'hidden'}>
                <KeyIncidentsPage isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('key-reports') && isTabAllowed('key-reports', effectivePolicy, user) && (
              <div className={activeTab === 'key-reports' ? 'contents' : 'hidden'}>
                <KeyReportsPage isLightMode={isLightMode} />
              </div>
            )}

            {/* Phase 6: Emergency Management */}
            {visitedTabs.includes('emg-dashboard') && isTabAllowed('emg-dashboard', effectivePolicy, user) && (
              <div className={activeTab === 'emg-dashboard' ? 'contents' : 'hidden'}>
                <EmgDashboardPage
                  isEn={isEn}
                  isLightMode={isLightMode}
                  onNavigate={(tab) => setActiveTab(tab as ActiveTab)}
                />
              </div>
            )}
            {visitedTabs.includes('emg-plans') && isTabAllowed('emg-plans', effectivePolicy, user) && (
              <div className={activeTab === 'emg-plans' ? 'contents' : 'hidden'}>
                <EmgPlansPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('emg-teams') && isTabAllowed('emg-teams', effectivePolicy, user) && (
              <div className={activeTab === 'emg-teams' ? 'contents' : 'hidden'}>
                <EmgTeamsPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('emg-live') && isTabAllowed('emg-live', effectivePolicy, user) && (
              <div className={activeTab === 'emg-live' ? 'contents' : 'hidden'}>
                <EmgCommandPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('emg-accountability') && isTabAllowed('emg-accountability', effectivePolicy, user) && (
              <div className={activeTab === 'emg-accountability' ? 'contents' : 'hidden'}>
                <EmgAccountabilityPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('emg-drills') && isTabAllowed('emg-drills', effectivePolicy, user) && (
              <div className={activeTab === 'emg-drills' ? 'contents' : 'hidden'}>
                <EmgDrillsPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('emg-reviews') && isTabAllowed('emg-reviews', effectivePolicy, user) && (
              <div className={activeTab === 'emg-reviews' ? 'contents' : 'hidden'}>
                <EmgReviewReportsPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {/* Phase 1 Foundational Extension: My Work, Workflow Engine, Approval Matrix & Delegations */}
            {(['wf-inbox', 'wf-pending', 'wf-tasks', 'wf-submitted', 'wf-completed', 'wf-watching'] as ActiveTab[]).some((t) => visitedTabs.includes(t)) &&
              isTabAllowed('wf-inbox', effectivePolicy, user) && (
                <div
                  className={
                    ['wf-inbox', 'wf-pending', 'wf-tasks', 'wf-submitted', 'wf-completed', 'wf-watching'].includes(activeTab)
                      ? 'contents'
                      : 'hidden'
                  }
                >
                  <MyWorkPage
                    isEn={isEn}
                    isLightMode={isLightMode}
                    activeView={
                      activeTab === 'wf-pending'
                        ? 'pending'
                        : activeTab === 'wf-tasks'
                        ? 'tasks'
                        : activeTab === 'wf-submitted'
                        ? 'submitted'
                        : activeTab === 'wf-completed'
                        ? 'completed'
                        : activeTab === 'wf-watching'
                        ? 'watching'
                        : 'inbox'
                    }
                    onChangeView={(view) => {
                      const map: Record<string, ActiveTab> = {
                        inbox: 'wf-inbox',
                        pending: 'wf-pending',
                        tasks: 'wf-tasks',
                        submitted: 'wf-submitted',
                        completed: 'wf-completed',
                        watching: 'wf-watching',
                      };
                      setActiveTab(map[view] || 'wf-inbox');
                    }}
                    onNavigateTab={(tab) => {
                      if (VALID_TABS.includes(tab) && isTabAllowed(tab, effectivePolicy, user)) {
                        setActiveTab(tab);
                      }
                    }}
                  />
                </div>
              )}
            {visitedTabs.includes('wf-matrix') && isTabAllowed('wf-matrix', effectivePolicy, user) && (
              <div className={activeTab === 'wf-matrix' ? 'contents' : 'hidden'}>
                <OrgApprovalMatrixPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('wf-templates') && isTabAllowed('wf-templates', effectivePolicy, user) && (
              <div className={activeTab === 'wf-templates' ? 'contents' : 'hidden'}>
                <WorkflowTemplatesPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}
            {visitedTabs.includes('wf-delegations') && isTabAllowed('wf-delegations', effectivePolicy, user) && (
              <div className={activeTab === 'wf-delegations' ? 'contents' : 'hidden'}>
                <DelegationManagementPage isEn={isEn} isLightMode={isLightMode} />
              </div>
            )}

            {/* Phase 7: Security Command Center & AI */}
            {visitedTabs.includes('scc-dashboard') && isTabAllowed('scc-dashboard', effectivePolicy, user) && (
              <div className={activeTab === 'scc-dashboard' ? 'contents' : 'hidden'}>
                <SccDashboardPage
                  isEn={isEn}
                  isLightMode={isLightMode}
                  canConfigure={hasSccPermission('command_center.configure_dashboards', effectivePolicy, user)}
                  onNavigate={(tab) => {
                    if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                      setActiveTab(tab as ActiveTab);
                    }
                  }}
                />
              </div>
            )}
            {(['scc-buildings', 'scc-timeline', 'scc-operations'] as ActiveTab[]).some((t) => visitedTabs.includes(t)) &&
              isTabAllowed('scc-buildings', effectivePolicy, user) && (
                <div
                  className={
                    ['scc-buildings', 'scc-timeline', 'scc-operations'].includes(activeTab) ? 'contents' : 'hidden'
                  }
                >
                  <SccMonitoringPage
                    isEn={isEn}
                    isLightMode={isLightMode}
                    initialView={
                      activeTab === 'scc-timeline'
                        ? 'timeline'
                        : activeTab === 'scc-operations'
                        ? 'operations'
                        : 'buildings'
                    }
                    onNavigate={(tab) => {
                      if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                        setActiveTab(tab as ActiveTab);
                      }
                    }}
                  />
                </div>
              )}
            {(['scc-alerts', 'scc-alerts-critical', 'scc-alerts-mine'] as ActiveTab[]).some((t) => visitedTabs.includes(t)) &&
              isTabAllowed('scc-alerts', effectivePolicy, user) && (
                <div
                  className={
                    ['scc-alerts', 'scc-alerts-critical', 'scc-alerts-mine'].includes(activeTab) ? 'contents' : 'hidden'
                  }
                >
                  <SccAlertsPage
                    isEn={isEn}
                    isLightMode={isLightMode}
                    initialView={
                      activeTab === 'scc-alerts-critical'
                        ? 'critical'
                        : activeTab === 'scc-alerts-mine'
                        ? 'mine'
                        : 'all'
                    }
                    canManageAlerts={hasSccPermission('command_center.manage_alerts', effectivePolicy, user)}
                    canAssignAlerts={hasSccPermission('command_center.assign_alerts', effectivePolicy, user)}
                    canEscalateAlerts={hasSccPermission('command_center.escalate_alerts', effectivePolicy, user)}
                    onNavigate={(tab) => {
                      if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                        setActiveTab(tab as ActiveTab);
                      }
                    }}
                  />
                </div>
              )}
            {(['scc-risk', 'scc-patterns', 'scc-risk-history'] as ActiveTab[]).some((t) => visitedTabs.includes(t)) &&
              isTabAllowed('scc-risk', effectivePolicy, user) && (
                <div
                  className={
                    ['scc-risk', 'scc-patterns', 'scc-risk-history'].includes(activeTab) ? 'contents' : 'hidden'
                  }
                >
                  <SccRiskPage
                    isEn={isEn}
                    isLightMode={isLightMode}
                    initialView={
                      activeTab === 'scc-patterns'
                        ? 'patterns'
                        : activeTab === 'scc-risk-history'
                        ? 'history'
                        : 'overview'
                    }
                    onNavigate={(tab) => {
                      if (VALID_TABS.includes(tab as ActiveTab) && isTabAllowed(tab, effectivePolicy, user)) {
                        setActiveTab(tab as ActiveTab);
                      }
                    }}
                  />
                </div>
              )}
            {(['scc-ai-ask', 'scc-ai-reports', 'scc-ai-recommendations'] as ActiveTab[]).some((t) => visitedTabs.includes(t)) &&
              (isTabAllowed('scc-ai-ask', effectivePolicy, user) || isTabAllowed('scc-ai-reports', effectivePolicy, user)) && (
                <div
                  className={
                    ['scc-ai-ask', 'scc-ai-reports', 'scc-ai-recommendations'].includes(activeTab) ? 'contents' : 'hidden'
                  }
                >
                  <SccAiPage
                    isEn={isEn}
                    isLightMode={isLightMode}
                    initialView={
                      activeTab === 'scc-ai-reports'
                        ? 'reports'
                        : activeTab === 'scc-ai-recommendations'
                        ? 'recommendations'
                        : 'ask'
                    }
                    canGenerateReports={hasSccPermission('command_center.generate_ai_reports', effectivePolicy, user)}
                    canReviewRecs={hasSccPermission('command_center.manage_alerts', effectivePolicy, user)}
                  />
                </div>
              )}
            {(['scc-analytics', 'scc-performance', 'scc-building-reports'] as ActiveTab[]).some((t) => visitedTabs.includes(t)) &&
              isTabAllowed('scc-analytics', effectivePolicy, user) && (
                <div
                  className={
                    ['scc-analytics', 'scc-performance', 'scc-building-reports'].includes(activeTab) ? 'contents' : 'hidden'
                  }
                >
                  <SccAnalyticsPage
                    isEn={isEn}
                    isLightMode={isLightMode}
                    initialView={
                      activeTab === 'scc-performance'
                        ? 'performance'
                        : activeTab === 'scc-building-reports'
                        ? 'buildings'
                        : 'security'
                    }
                    canExport={hasSccPermission('command_center.export_reports', effectivePolicy, user)}
                  />
                </div>
              )}

            {/* Admin & Settings (Super Admin Only) */}
            {isSuperAdmin && (
              <>
                {(visitedTabs.includes('general-settings') || visitedTabs.includes('settings')) && (
                  <div
                    className={
                      activeTab === 'general-settings' || activeTab === 'settings'
                        ? 'contents'
                        : 'hidden'
                    }
                  >
                    <GeneralSettingsView
                      isLightMode={isLightMode}
                      panelTheme={panelTheme}
                      onChangeTheme={handleChangeTheme}
                      onNavigateToTab={(tab) => {
                        if (VALID_TABS.includes(tab as ActiveTab)) {
                          setActiveTab(tab as ActiveTab);
                        }
                      }}
                      onSettingsSaved={(updated) => {
                        setGeneralSettings(updated);
                        if (updated.panelTitle) document.title = updated.panelTitle;
                        updateDocumentFavicon(updated as any);
                      }}
                    />
                  </div>
                )}

                {visitedTabs.includes('settings-ad') && (
                  <div className={activeTab === 'settings-ad' ? 'contents' : 'hidden'}>
                    <div className="max-w-7xl mx-auto px-2 sm:px-4 py-3">
                      <ActiveDirectoryTab
                        config={adConfig}
                        onSaveConfig={handleSaveAdConfig}
                        onNavigateToConnectionSettings={() => setActiveTab('settings-ldap')}
                        isLightMode={isLightMode}
                      />
                    </div>
                  </div>
                )}

                {visitedTabs.some((tab) =>
                  ['settings-users', 'settings-rbac', 'settings-backup', 'settings-alerts'].includes(tab)
                ) && (
                  <div className={isSettingsGroupTab ? 'contents' : 'hidden'}>
                    <SettingsView
                      activeSubTab={settingsSubTab}
                      onSelectSubTab={(sub) => {
                        setActiveTab(
                          sub === 'rbac'
                            ? 'settings-rbac'
                            : sub === 'backup'
                            ? 'settings-backup'
                            : sub === 'alerts'
                            ? 'settings-alerts'
                            : 'settings-users'
                        );
                      }}
                      onRefreshAllData={refreshAdminStores}
                      isLightMode={isLightMode}
                    />
                  </div>
                )}

                {visitedTabs.includes('settings-log-retention') && (
                  <div className={activeTab === 'settings-log-retention' ? 'contents' : 'hidden'}>
                    <LogRetentionSettingsView
                      isLightMode={isLightMode}
                      onNavigateToLogs={() => {
                        setAuditInitialSection('logins');
                        setActiveTab('logs');
                      }}
                    />
                  </div>
                )}

                {visitedTabs.includes('settings-services') && (
                  <div className={activeTab === 'settings-services' ? 'contents' : 'hidden'}>
                    <PanelServicesView isLightMode={isLightMode} />
                  </div>
                )}

                {visitedTabs.includes('settings-ldap') && (
                  <div className={activeTab === 'settings-ldap' ? 'contents' : 'hidden'}>
                    <LdapConnectionSettingsView
                      config={adConfig}
                      onSaveConfig={handleSaveAdConfig}
                      onNavigateToDirectory={() => setActiveTab('settings-ad')}
                      isLightMode={isLightMode}
                    />
                  </div>
                )}

                {visitedTabs.includes('settings-update') && (
                  <div className={activeTab === 'settings-update' ? 'contents' : 'hidden'}>
                    <PanelUpdateSettingsView isLightMode={isLightMode} />
                  </div>
                )}

                {visitedTabs.includes('settings-email') && (
                  <div className={activeTab === 'settings-email' ? 'contents' : 'hidden'}>
                    <EmailSettingsView isLightMode={isLightMode} />
                  </div>
                )}

                {visitedTabs.includes('settings-locations') && (
                  <div className={activeTab === 'settings-locations' ? 'contents' : 'hidden'}>
                    <LocationsAndParkingTypesPanel
                      isEn={isEn}
                      isLightMode={isLightMode}
                      canManageBuildings={isSuperAdmin}
                      canManageParkingTypes={isSuperAdmin}
                    />
                  </div>
                )}
              </>
            )}
          </ErrorBoundary>
        </main>
      </div>

      {/* Minimal Footer: ONLY Team Chat & Version */}
      <footer className="h-8 spatial-glass text-slate-300 flex items-center px-2.5 sm:px-4 lg:px-6 gap-2 shrink-0 justify-end text-[11px] border-t border-white/10 select-none relative z-[10000] backdrop-blur-xl">
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <FooterTeamChatDock
            isEn={isEn}
            isLightMode={isLightMode}
            isRtl={isRtl}
            liveRevision={commsLiveRevision}
            onOpenInCenter={(channelId) => {
              setFocusedCommsViewMode('channels');
              setFocusedCommsChannelId(channelId || null);
              setActiveTab('communications');
            }}
            onOpenNotificationSettings={openNotificationSettings}
            onUnreadChanged={() => {
              fetchUnreadCommsCounts(true)
                .then((res) => setUnreadCommsCount(res.unreadCount ?? 0))
                .catch(() => {});
            }}
          />

          <button
            type="button"
            onClick={() => setIsReleaseNotesOpen(true)}
            className="font-mono text-slate-400 hover:text-cyan-300 text-[10px] flex items-center gap-1.5 transition cursor-pointer"
            title={t('footer_view_release')}
          >
            <span>{generalSettings.panelTitle || 'BasePanel'}</span>
            <span className="text-cyan-400 font-bold bg-white/5 hover:bg-white/10 px-1.5 py-0.2 rounded border border-white/10">
              v{APP_VERSION}
            </span>
          </button>
        </div>
      </footer>

      {/* Modals */}
      <ReleaseNotesModal
        isOpen={isReleaseNotesOpen}
        onClose={() => setIsReleaseNotesOpen(false)}
        isLightMode={isLightMode}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <UpdateProvider>
          <ModalDockProvider>
            <MainShell />
          </ModalDockProvider>
        </UpdateProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
