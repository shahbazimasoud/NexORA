import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Activity,
  Settings,
  ShieldCheck,
  Users,
  Server,
  Archive,
  ScrollText,
  Sliders,
  KeyRound,
  ArrowUpCircle,
  Mail,
  BellRing,
  Bell,
  Database,
  UserCog,
  LayoutDashboard,
  UserCheck,
  CalendarDays,
  Clock,
  History,
  ShieldAlert,
  Car,
  QrCode,
  AlertOctagon,
  FolderOpen,
  FileSearch,
  ClipboardList,
  BookOpen,
  BarChart3,
  CheckCircle2,
  ParkingSquare,
  MapPin,
  Key,
  Truck,
  PackageCheck,
  RotateCcw,
  Shield,
  Route,
  Eye,
  Siren,
  Building2,
  Search,
  X,
  Bot,
  Sparkles,
  TrendingUp,
  Layers,
  Inbox,
  GitBranch,
  Send,
  ListTodo
} from 'lucide-react';
import { useLanguage } from '../i18n';
import { AccessPolicy } from '../types';
import { isTabAllowed } from '../services/settingsStorage';
import { useUpdate } from '../context/UpdateContext';
import { useAuth, AuthUser } from '../context/AuthContext';
import { isUserSuperAdmin } from '../utils/rbac';

// Custom person-inside-security-triangle icon for System & Security category
const SystemSecurityTriangleIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M11.16 4.09Q12 2.5 12.84 4.09L20.36 18.21Q21.2 19.8 19.4 19.8L4.6 19.8Q2.8 19.8 3.64 18.21Z" />
    <circle cx="12" cy="11.1" r="2" />
    <path d="M8.3 17.7a3.7 3.7 0 0 1 7.4 0" />
  </svg>
);

export type ActiveTab =
  | 'logs'
  | 'communications'
  | 'profile-security'
  | 'settings'
  | 'settings-users'
  | 'settings-ad'
  | 'settings-rbac'
  | 'settings-backup'
  | 'settings-log-retention'
  | 'general-settings'
  | 'settings-services'
  | 'settings-ldap'
  | 'settings-update'
  | 'settings-email'
  | 'settings-alerts'
  | 'settings-locations'
  | 'vam-dashboard'
  | 'vam-visitors'
  | 'vam-requests'
  | 'vam-today'
  | 'vam-calendar'
  | 'vam-inside'
  | 'vam-history'
  | 'vam-restrictions'
  | 'vam-restriction-history'
  | 'vam-vehicles'
  | 'vam-vehicle-history'
  | 'inc-dashboard'
  | 'inc-all'
  | 'inc-mine'
  | 'inc-open'
  | 'inc-review'
  | 'inc-closed'
  | 'inc-detail'
  | 'inc-logbook-daily'
  | 'inc-logbook-all'
  | 'inc-investigations'
  | 'inc-actions'
  | 'inc-reports'
  | 'prk-dashboard'
  | 'prk-areas'
  | 'prk-permissions'
  | 'prk-assignments'
  | 'prk-operations'
  | 'prk-violations'
  | 'prk-reports'
  | 'mov-dashboard'
  | 'mov-requests'
  | 'mov-operations'
  | 'mov-external'
  | 'mov-returns'
  | 'mov-discrepancies'
  | 'mov-reports'
  | 'mov-detail'
  | 'pat-dashboard'
  | 'pat-config'
  | 'pat-planning'
  | 'pat-operations'
  | 'pat-observations'
  | 'pat-reports'
  | 'key-dashboard'
  | 'key-registry'
  | 'key-operations'
  | 'key-incidents'
  | 'key-reports'
  | 'emg-dashboard'
  | 'emg-plans'
  | 'emg-teams'
  | 'emg-live'
  | 'emg-accountability'
  | 'emg-drills'
  | 'emg-reviews'
  | 'scc-dashboard'
  | 'scc-buildings'
  | 'scc-timeline'
  | 'scc-operations'
  | 'scc-alerts'
  | 'scc-alerts-critical'
  | 'scc-alerts-mine'
  | 'scc-risk'
  | 'scc-patterns'
  | 'scc-risk-history'
  | 'scc-ai-ask'
  | 'scc-ai-reports'
  | 'scc-ai-recommendations'
  | 'scc-analytics'
  | 'scc-performance'
  | 'scc-building-reports'
  | 'wf-inbox'
  | 'wf-pending'
  | 'wf-tasks'
  | 'wf-submitted'
  | 'wf-completed'
  | 'wf-watching'
  | 'wf-matrix'
  | 'wf-templates'
  | 'wf-delegations';

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onPreloadTab?: (tab: ActiveTab) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  sidebarWidthPx?: number;
  onSidebarResizeCommit?: (widthPx: number, shouldExpand?: boolean) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  onOpenReleaseNotes?: () => void;
  effectivePolicy?: AccessPolicy;
  user?: AuthUser | null;
  isLightMode?: boolean;
  unreadCommsCount?: number;
}

interface NavItem {
  id: ActiveTab;
  labelKey: string;
  customLabelFa?: string;
  customLabelEn?: string;
  sectionLabelFa?: string;
  sectionLabelEn?: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | null;
}

interface NavParentGroup {
  id: 'my_work' | 'scc' | 'monitor' | 'visitor' | 'incident' | 'parking' | 'movement' | 'patrol' | 'keys' | 'emergency' | 'system' | 'settings';
  titleKey: string;
  tagKey: string;
  icon: React.ComponentType<{ className?: string }>;
  colorClass: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onPreloadTab,
  isCollapsed,
  onToggleCollapse,
  sidebarWidthPx = 256,
  onSidebarResizeCommit,
  isMobileOpen = false,
  onCloseMobile,
  effectivePolicy,
  user,
  isLightMode: isLightModeProp,
  unreadCommsCount = 0,
}) => {
  const { t, isRtl, isEn } = useLanguage();
  const { updateInfo } = useUpdate();
  const { user: authUser } = useAuth();
  const currentUser = user || authUser;
  const isSuper = isUserSuperAdmin(currentUser, effectivePolicy);
  const hasUpdate = Boolean(updateInfo?.hasUpdate);
  const isLightMode =
    typeof isLightModeProp === 'boolean'
      ? isLightModeProp
      : typeof document !== 'undefined' && document.body.classList.contains('theme-light');

  const [isDesktopLg, setIsDesktopLg] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true
  );
  const [liveResizeWidth, setLiveResizeWidth] = useState<number | null>(null);
  const liveResizeWidthRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent | MediaQueryList) => setIsDesktopLg(e.matches);
    onChange(mq);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // On mobile/tablet drawer, always render expanded navigation labels even if desktop rail was collapsed
  const effectiveCollapsed = isMobileOpen
    ? false
    : liveResizeWidth !== null
    ? false
    : isCollapsed;

  const clampedWidthPx = Math.min(600, Math.max(160, Math.round(sidebarWidthPx || 256)));
  const activeDesktopWidthPx = effectiveCollapsed ? 74 : liveResizeWidth ?? clampedWidthPx;

  const handleStartSidebarResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDesktopLg || isMobileOpen) return;
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startWidth = isCollapsed ? 74 : clampedWidthPx;
    const startCollapsed = isCollapsed;
    const maxViewportCap =
      typeof window !== 'undefined' ? Math.max(260, Math.min(600, Math.round(window.innerWidth * 0.48))) : 600;

    liveResizeWidthRef.current = startCollapsed ? null : startWidth;
    if (!startCollapsed) {
      setLiveResizeWidth(startWidth);
    }

    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    const onPointerMove = (moveEv: PointerEvent) => {
      // In RTL, sidebar sits on the right edge -> dragging left (-dx) expands width; in LTR, dragging right (+dx) expands width
      const expandDx = isRtl ? startX - moveEv.clientX : moveEv.clientX - startX;
      const rawProjected = startWidth + expandDx;
      if (startCollapsed && rawProjected < 115) {
        liveResizeWidthRef.current = null;
        setLiveResizeWidth(null);
        return;
      }
      const nextWidth = Math.min(maxViewportCap, Math.max(160, Math.round(rawProjected)));
      liveResizeWidthRef.current = nextWidth;
      setLiveResizeWidth(nextWidth);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
    };

    const onPointerUp = () => {
      cleanup();
      const finalWidth = liveResizeWidthRef.current;
      liveResizeWidthRef.current = null;
      setLiveResizeWidth(null);
      if (finalWidth !== null && onSidebarResizeCommit) {
        onSidebarResizeCommit(finalWidth, startCollapsed);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  // Close mobile/tablet drawer on Escape
  useEffect(() => {
    if (!isMobileOpen || !onCloseMobile) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const navGroups: NavParentGroup[] = useMemo(() => [
    {
      id: 'my_work',
      titleKey: 'parent_my_work_title',
      tagKey: 'parent_my_work_tag',
      icon: Inbox,
      colorClass: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
      items: [
        {
          id: 'wf-inbox',
          labelKey: 'tab_wf_inbox',
          customLabelFa: 'صندوق ورودی',
          customLabelEn: 'Inbox',
          icon: Inbox,
          badge: null,
        },
        {
          id: 'wf-pending',
          labelKey: 'tab_wf_pending',
          customLabelFa: 'در انتظار تایید من',
          customLabelEn: 'Pending Approvals',
          icon: Clock,
          badge: null,
        },
        {
          id: 'wf-tasks',
          labelKey: 'tab_wf_tasks',
          customLabelFa: 'وظایف من',
          customLabelEn: 'My Tasks',
          icon: ListTodo,
          badge: null,
        },
        {
          id: 'wf-submitted',
          labelKey: 'tab_wf_submitted',
          customLabelFa: 'درخواست‌های من',
          customLabelEn: 'Submitted by Me',
          icon: Send,
          badge: null,
        },
        {
          id: 'wf-completed',
          labelKey: 'tab_wf_completed',
          customLabelFa: 'تکمیل‌شده / تاریخچه',
          customLabelEn: 'Completed / History',
          icon: CheckCircle2,
          badge: null,
        },
        {
          id: 'wf-watching',
          labelKey: 'tab_wf_watching',
          customLabelFa: 'مشاهده / در جریان',
          customLabelEn: 'Watching (Read-Only)',
          icon: Eye,
          badge: null,
        },
      ],
    },
    {
      id: 'visitor',
      titleKey: 'parent_visitor_title',
      tagKey: 'parent_visitor_tag',
      icon: UserCheck,
      colorClass: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
      items: [
        {
          id: 'vam-dashboard',
          labelKey: 'tab_vam_dashboard',
          customLabelFa: 'داشبورد',
          customLabelEn: 'Dashboard',
          icon: LayoutDashboard,
          badge: null,
        },
        {
          id: 'vam-visitors',
          labelKey: 'tab_vam_visitors',
          customLabelFa: 'مراجعان / اشخاص',
          customLabelEn: 'Visitors',
          sectionLabelFa: 'مدیریت مراجعان',
          sectionLabelEn: 'Visitor Management',
          icon: Users,
          badge: null,
        },
        {
          id: 'vam-requests',
          labelKey: 'tab_vam_requests',
          customLabelFa: 'درخواست‌های ملاقات',
          customLabelEn: 'Visit Requests',
          icon: CalendarDays,
          badge: null,
        },
        {
          id: 'vam-today',
          labelKey: 'tab_vam_today',
          customLabelFa: 'ملاقات‌های امروز و گیت',
          customLabelEn: "Today's Visits",
          icon: QrCode,
          badge: 'Gate',
        },
        {
          id: 'vam-calendar',
          labelKey: 'tab_vam_calendar',
          customLabelFa: 'تقویم ملاقات و پارکینگ',
          customLabelEn: 'Visits & Parking Calendar',
          icon: CalendarDays,
          badge: null,
        },
        {
          id: 'vam-inside',
          labelKey: 'tab_vam_inside',
          customLabelFa: 'افراد حاضر در سازمان',
          customLabelEn: 'People Inside',
          icon: Clock,
          badge: null,
        },
        {
          id: 'vam-history',
          labelKey: 'tab_vam_history',
          customLabelFa: 'تاریخچه ورود و خروج',
          customLabelEn: 'Entry & Exit History',
          icon: History,
          badge: null,
        },
        {
          id: 'vam-restrictions',
          labelKey: 'tab_vam_restrictions',
          customLabelFa: 'افراد دارای محدودیت',
          customLabelEn: 'Restricted Individuals',
          sectionLabelFa: 'محدودیت‌های دسترسی',
          sectionLabelEn: 'Access Restrictions',
          icon: ShieldAlert,
          badge: null,
        },
        {
          id: 'vam-restriction-history',
          labelKey: 'tab_vam_restriction_history',
          customLabelFa: 'تاریخچه محدودیت‌ها',
          customLabelEn: 'Restriction History',
          icon: History,
          badge: null,
        },
        {
          id: 'vam-vehicles',
          labelKey: 'tab_vam_vehicles',
          customLabelFa: 'ثبت خودروها',
          customLabelEn: 'Vehicle Records',
          sectionLabelFa: 'خودروهای مراجعان',
          sectionLabelEn: 'Visitor Vehicles',
          icon: Car,
          badge: null,
        },
        {
          id: 'vam-vehicle-history',
          labelKey: 'tab_vam_vehicle_history',
          customLabelFa: 'تاریخچه تردد خودرو',
          customLabelEn: 'Vehicle Access History',
          icon: History,
          badge: null,
        },
      ],
    },
    {
      id: 'parking',
      titleKey: 'parent_parking_title',
      tagKey: 'parent_parking_tag',
      icon: ParkingSquare,
      colorClass: 'text-teal-400 border-teal-500/30 bg-teal-500/10',
      items: [
        {
          id: 'prk-dashboard',
          labelKey: 'tab_prk_dashboard',
          customLabelFa: 'داشبورد پارکینگ',
          customLabelEn: 'Parking Dashboard',
          icon: LayoutDashboard,
          badge: null,
        },
        {
          id: 'prk-areas',
          labelKey: 'tab_prk_areas',
          customLabelFa: 'محدوده‌ها و فضاهای پارک',
          customLabelEn: 'Areas & Spaces',
          sectionLabelFa: 'ساختار و ظرفیت',
          sectionLabelEn: 'Capacity Structure',
          icon: MapPin,
          badge: null,
        },
        {
          id: 'prk-permissions',
          labelKey: 'tab_prk_permissions',
          customLabelFa: 'مجوزهای پارکینگ',
          customLabelEn: 'Parking Permissions',
          sectionLabelFa: 'مجوز و تخصیص',
          sectionLabelEn: 'Entitlements & Assignments',
          icon: Key,
          badge: null,
        },
        {
          id: 'prk-assignments',
          labelKey: 'tab_prk_assignments',
          customLabelFa: 'تخصیص فضاهای اختصاصی',
          customLabelEn: 'Space Assignments',
          icon: Car,
          badge: null,
        },
        {
          id: 'prk-operations',
          labelKey: 'tab_prk_operations',
          customLabelFa: 'رزرو، تردد و اشغال',
          customLabelEn: 'Reservations & Ops',
          sectionLabelFa: 'عملیات روزانه',
          sectionLabelEn: 'Daily Operations',
          icon: QrCode,
          badge: 'Ops',
        },
        {
          id: 'prk-violations',
          labelKey: 'tab_prk_violations',
          customLabelFa: 'تخلفات پارکینگ',
          customLabelEn: 'Violations',
          icon: ShieldAlert,
          badge: null,
        },
        {
          id: 'prk-reports',
          labelKey: 'tab_prk_reports',
          customLabelFa: 'گزارش‌های پارکینگ',
          customLabelEn: 'Parking Reports',
          sectionLabelFa: 'گزارش‌ها',
          sectionLabelEn: 'Reports',
          icon: BarChart3,
          badge: null,
        },
      ],
    },
    {
      id: 'incident',
      titleKey: 'parent_incident_title',
      tagKey: 'parent_incident_tag',
      icon: AlertOctagon,
      colorClass: 'text-rose-400 border-rose-500/30 bg-rose-500/10',
      items: [
        {
          id: 'inc-dashboard',
          labelKey: 'tab_inc_dashboard',
          customLabelFa: 'داشبورد حوادث',
          customLabelEn: 'Incident Dashboard',
          icon: LayoutDashboard,
          badge: null,
        },
        {
          id: 'inc-all',
          labelKey: 'tab_inc_all',
          customLabelFa: 'همه حوادث',
          customLabelEn: 'All Incidents',
          sectionLabelFa: 'مدیریت حوادث',
          sectionLabelEn: 'Incidents',
          icon: AlertOctagon,
          badge: null,
        },
        {
          id: 'inc-mine',
          labelKey: 'tab_inc_mine',
          customLabelFa: 'حوادث من',
          customLabelEn: 'My Assigned Incidents',
          icon: UserCheck,
          badge: null,
        },
        {
          id: 'inc-open',
          labelKey: 'tab_inc_open',
          customLabelFa: 'حوادث باز',
          customLabelEn: 'Open Incidents',
          icon: FolderOpen,
          badge: null,
        },
        {
          id: 'inc-review',
          labelKey: 'tab_inc_review',
          customLabelFa: 'در انتظار بازبینی',
          customLabelEn: 'Pending Review',
          icon: Clock,
          badge: null,
        },
        {
          id: 'inc-closed',
          labelKey: 'tab_inc_closed',
          customLabelFa: 'بسته‌شده‌ها',
          customLabelEn: 'Closed Incidents',
          icon: CheckCircle2,
          badge: null,
        },
        {
          id: 'inc-logbook-daily',
          labelKey: 'tab_inc_logbook_daily',
          customLabelFa: 'وقایع روزانه و تحویل شیفت',
          customLabelEn: 'Daily Occurrence Log',
          sectionLabelFa: 'دفتر وقایع',
          sectionLabelEn: 'Occurrence Logbook',
          icon: BookOpen,
          badge: null,
        },
        {
          id: 'inc-logbook-all',
          labelKey: 'tab_inc_logbook_all',
          customLabelFa: 'همه سوابق وقایع',
          customLabelEn: 'All Occurrence Records',
          icon: History,
          badge: null,
        },
        {
          id: 'inc-investigations',
          labelKey: 'tab_inc_investigations',
          customLabelFa: 'پرونده‌های بررسی',
          customLabelEn: 'Investigation Cases',
          sectionLabelFa: 'بررسی و اقدامات',
          sectionLabelEn: 'Incident Investigation',
          icon: FileSearch,
          badge: null,
        },
        {
          id: 'inc-actions',
          labelKey: 'tab_inc_actions',
          customLabelFa: 'اقدامات اصلاحی',
          customLabelEn: 'Corrective Actions',
          icon: ClipboardList,
          badge: null,
        },
        {
          id: 'inc-reports',
          labelKey: 'tab_inc_reports',
          customLabelFa: 'گزارش‌های تحلیلی',
          customLabelEn: 'Incident Reports',
          sectionLabelFa: 'گزارش‌ها',
          sectionLabelEn: 'Reports',
          icon: BarChart3,
          badge: null,
        },
      ],
    },
    {
      id: 'movement',
      titleKey: 'parent_movement_title',
      tagKey: 'parent_movement_tag',
      icon: Truck,
      colorClass: 'text-violet-400 border-violet-500/30 bg-violet-500/10',
      items: [
        {
          id: 'mov-dashboard',
          labelKey: 'tab_mov_dashboard',
          customLabelFa: 'داشبورد جابجایی',
          customLabelEn: 'Movement Dashboard',
          icon: LayoutDashboard,
          badge: null,
        },
        {
          id: 'mov-requests',
          labelKey: 'tab_mov_requests',
          customLabelFa: 'همه درخواست‌ها',
          customLabelEn: 'All Requests',
          sectionLabelFa: 'درخواست و عملیات',
          sectionLabelEn: 'Requests & Dispatch',
          icon: ClipboardList,
          badge: null,
        },
        {
          id: 'mov-operations',
          labelKey: 'tab_mov_operations',
          customLabelFa: 'گیت خروج، مسیر و تحویل',
          customLabelEn: 'Gate & Custody Ops',
          icon: PackageCheck,
          badge: 'Gate',
        },
        {
          id: 'mov-external',
          labelKey: 'tab_mov_external',
          customLabelFa: 'خروج‌های خارجی',
          customLabelEn: 'External Exits',
          icon: Truck,
          badge: null,
        },
        {
          id: 'mov-returns',
          labelKey: 'tab_mov_returns',
          customLabelFa: 'برگشت‌های موقت و معوق',
          customLabelEn: 'Returns & Overdue',
          sectionLabelFa: 'پیگیری و مغایرت',
          sectionLabelEn: 'Tracking & Disputes',
          icon: RotateCcw,
          badge: null,
        },
        {
          id: 'mov-discrepancies',
          labelKey: 'tab_mov_discrepancies',
          customLabelFa: 'مغایرت‌ها و اختلافات',
          customLabelEn: 'Discrepancies',
          icon: ShieldAlert,
          badge: null,
        },
        {
          id: 'mov-reports',
          labelKey: 'tab_mov_reports',
          customLabelFa: 'گزارش‌های جابجایی',
          customLabelEn: 'Movement Reports',
          sectionLabelFa: 'گزارش‌ها',
          sectionLabelEn: 'Reports',
          icon: BarChart3,
          badge: null,
        },
      ],
    },
    {
      id: 'patrol',
      titleKey: 'parent_patrol_title',
      tagKey: 'parent_patrol_tag',
      icon: Shield,
      colorClass: 'text-sky-400 border-sky-500/30 bg-sky-500/10',
      items: [
        { id: 'pat-dashboard', labelKey: 'tab_pat_dashboard', customLabelFa: 'داشبورد گشت', customLabelEn: 'Patrol Dashboard', icon: LayoutDashboard, badge: null },
        { id: 'pat-config', labelKey: 'tab_pat_config', customLabelFa: 'مسیرها، نقاط کنترل و الگوها', customLabelEn: 'Routes & Checkpoints', sectionLabelFa: 'پیکربندی', sectionLabelEn: 'Configuration', icon: Route, badge: null },
        { id: 'pat-planning', labelKey: 'tab_pat_planning', customLabelFa: 'زمان‌بندی و تخصیص گشت', customLabelEn: 'Schedules & Assignments', sectionLabelFa: 'برنامه‌ریزی', sectionLabelEn: 'Planning', icon: CalendarDays, badge: null },
        { id: 'pat-operations', labelKey: 'tab_pat_operations', customLabelFa: 'اجرای گشت و سوابق', customLabelEn: 'Active & History', sectionLabelFa: 'عملیات', sectionLabelEn: 'Operations', icon: QrCode, badge: 'Ops' },
        { id: 'pat-observations', labelKey: 'tab_pat_observations', customLabelFa: 'مشاهدات و ارجاع حادثه', customLabelEn: 'Observations', icon: Eye, badge: null },
        { id: 'pat-reports', labelKey: 'tab_pat_reports', customLabelFa: 'گزارش‌های گشت', customLabelEn: 'Patrol Reports', sectionLabelFa: 'گزارش‌ها', sectionLabelEn: 'Reports', icon: BarChart3, badge: null },
      ],
    },
    {
      id: 'keys',
      titleKey: 'parent_key_title',
      tagKey: 'parent_key_tag',
      icon: KeyRound,
      colorClass: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
      items: [
        { id: 'key-dashboard', labelKey: 'tab_key_dashboard', customLabelFa: 'داشبورد کلیدها', customLabelEn: 'Key Dashboard', icon: LayoutDashboard, badge: null },
        { id: 'key-registry', labelKey: 'tab_key_registry', customLabelFa: 'ثبت کلیدها، کابینت و سیاست', customLabelEn: 'Registry & Policies', sectionLabelFa: 'ساختار و ثبت', sectionLabelEn: 'Registry', icon: Key, badge: null },
        { id: 'key-operations', labelKey: 'tab_key_operations', customLabelFa: 'تحویل، برگشت و معوقات', customLabelEn: 'Checkout & Returns', sectionLabelFa: 'عملیات', sectionLabelEn: 'Operations', icon: PackageCheck, badge: 'Ops' },
        { id: 'key-incidents', labelKey: 'tab_key_incidents', customLabelFa: 'مفقودی، آسیب و رویدادها', customLabelEn: 'Key Incidents', icon: ShieldAlert, badge: null },
        { id: 'key-reports', labelKey: 'tab_key_reports', customLabelFa: 'گزارش‌های کلیدها', customLabelEn: 'Key Reports', sectionLabelFa: 'گزارش‌ها', sectionLabelEn: 'Reports', icon: BarChart3, badge: null },
      ],
    },
    {
      id: 'emergency',
      titleKey: 'parent_emg_title',
      tagKey: 'parent_emg_tag',
      icon: Siren,
      colorClass: 'text-rose-400 border-rose-500/30 bg-rose-500/10',
      items: [
        { id: 'emg-dashboard', labelKey: 'tab_emg_dashboard', customLabelFa: 'داشبورد مدیریت بحران', customLabelEn: 'Dashboard', icon: LayoutDashboard, badge: null },
        { id: 'emg-plans', labelKey: 'tab_emg_plans', customLabelFa: 'برنامه‌ها، سناریوها و نقاط تجمع', customLabelEn: 'Plans & Scenarios', sectionLabelFa: 'آمادگی', sectionLabelEn: 'Preparedness', icon: BookOpen, badge: null },
        { id: 'emg-teams', labelKey: 'tab_emg_teams', customLabelFa: 'تیم‌های واکنش اضطراری', customLabelEn: 'Response Teams', icon: Users, badge: null },
        { id: 'emg-live', labelKey: 'tab_emg_live', customLabelFa: 'فرماندهی بحران‌های فعال', customLabelEn: 'Live Events', sectionLabelFa: 'عملیات اضطراری', sectionLabelEn: 'Active Emergencies', icon: Siren, badge: 'Live' },
        { id: 'emg-accountability', labelKey: 'tab_emg_accountability', customLabelFa: 'تخلیه، آمار افراد و هشدارها', customLabelEn: 'Accountability & Alerts', icon: Bell, badge: null },
        { id: 'emg-drills', labelKey: 'tab_emg_drills', customLabelFa: 'مانورها و تمرین‌ها', customLabelEn: 'Drills & Exercises', sectionLabelFa: 'تمرین و مرور', sectionLabelEn: 'Drills & Review', icon: CalendarDays, badge: null },
        { id: 'emg-reviews', labelKey: 'tab_emg_reviews', customLabelFa: 'مرور، اقدامات اصلاحی و گزارش', customLabelEn: 'Reviews & Reports', icon: BarChart3, badge: null },
      ],
    },
    {
      id: 'scc',
      titleKey: 'parent_scc_title',
      tagKey: 'parent_scc_tag',
      icon: ShieldAlert,
      colorClass: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
      items: [
        { id: 'scc-dashboard', labelKey: 'tab_scc_dashboard', customLabelFa: 'داشبورد فرماندهی امنیت', customLabelEn: 'Executive Overview', icon: LayoutDashboard, badge: null },
        { id: 'scc-buildings', labelKey: 'tab_scc_buildings', customLabelFa: 'وضعیت ساختمان‌ها و هوش مکانی', customLabelEn: 'Building Overview', sectionLabelFa: 'پایش زنده', sectionLabelEn: 'Live Monitoring', icon: Building2, badge: null },
        { id: 'scc-timeline', labelKey: 'tab_scc_timeline', customLabelFa: 'خط زمانی عملیاتی', customLabelEn: 'Activity Timeline', icon: Clock, badge: null },
        { id: 'scc-operations', labelKey: 'tab_scc_operations', customLabelFa: 'عملیات فعال', customLabelEn: 'Active Operations', icon: Layers, badge: null },
        { id: 'scc-alerts', labelKey: 'tab_scc_alerts', customLabelFa: 'همه هشدارها', customLabelEn: 'All Alerts', sectionLabelFa: 'هشدارها', sectionLabelEn: 'Alerts', icon: BellRing, badge: null },
        { id: 'scc-alerts-critical', labelKey: 'tab_scc_alerts_critical', customLabelFa: 'هشدارهای بحرانی', customLabelEn: 'Critical Alerts', icon: AlertOctagon, badge: 'Crit' },
        { id: 'scc-alerts-mine', labelKey: 'tab_scc_alerts_mine', customLabelFa: 'ارجاع‌شده به من', customLabelEn: 'My Assigned Alerts', icon: UserCheck, badge: null },
        { id: 'scc-risk', labelKey: 'tab_scc_risk', customLabelFa: 'تحلیل ریسک', customLabelEn: 'Risk Overview', sectionLabelFa: 'هوش ریسک', sectionLabelEn: 'Risk Intelligence', icon: ShieldAlert, badge: null },
        { id: 'scc-patterns', labelKey: 'tab_scc_patterns', customLabelFa: 'الگوهای شناسایی‌شده', customLabelEn: 'Detected Patterns', icon: TrendingUp, badge: null },
        { id: 'scc-risk-history', labelKey: 'tab_scc_risk_history', customLabelFa: 'تاریخچه ارزیابی ریسک', customLabelEn: 'Risk History', icon: History, badge: null },
        { id: 'scc-ai-ask', labelKey: 'tab_scc_ai_ask', customLabelFa: 'پرسش از دستیار هوشمند', customLabelEn: 'Ask AI', sectionLabelFa: 'دستیار هوشمند', sectionLabelEn: 'AI Assistant', icon: Bot, badge: 'AI' },
        { id: 'scc-ai-reports', labelKey: 'tab_scc_ai_reports', customLabelFa: 'گزارش‌های تحلیلی AI', customLabelEn: 'Generated Reports', icon: Sparkles, badge: null },
        { id: 'scc-ai-recommendations', labelKey: 'tab_scc_ai_recommendations', customLabelFa: 'توصیه‌های مشورتی AI', customLabelEn: 'AI Recommendations', icon: CheckCircle2, badge: null },
        { id: 'scc-analytics', labelKey: 'tab_scc_analytics', customLabelFa: 'تحلیل‌های امنیتی', customLabelEn: 'Security Analytics', sectionLabelFa: 'گزارش و تحلیل', sectionLabelEn: 'Analytics', icon: BarChart3, badge: null },
        { id: 'scc-performance', labelKey: 'tab_scc_performance', customLabelFa: 'عملکرد عملیاتی', customLabelEn: 'Operational Performance', icon: Activity, badge: null },
        { id: 'scc-building-reports', labelKey: 'tab_scc_building_reports', customLabelFa: 'مقایسه ساختمان‌ها', customLabelEn: 'Building Reports', icon: Building2, badge: null },
      ],
    },
    {
      id: 'monitor',
      titleKey: 'parent_monitor_title',
      tagKey: 'parent_monitor_tag',
      icon: Activity,
      colorClass: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10',
      items: [
        {
          id: 'communications',
          labelKey: 'tab_communications',
          icon: Bell,
          badge: unreadCommsCount > 0 ? String(unreadCommsCount) : null,
        },
        {
          id: 'logs',
          labelKey: 'tab_logs',
          customLabelFa: 'مرکز ممیزی، لاگ‌ها',
          customLabelEn: 'Audit & Logs Center',
          icon: ScrollText,
          badge: 'Live',
        },
        {
          id: 'profile-security',
          labelKey: 'tab_profile_security',
          icon: UserCog,
          badge: null,
        },
      ],
    },
    {
      id: 'system',
      titleKey: 'parent_system_title',
      tagKey: 'parent_system_tag',
      icon: SystemSecurityTriangleIcon,
      colorClass: 'text-amber-400 border-amber-500/30 bg-amber-500/10',
      items: [
        {
          id: 'settings-users',
          labelKey: 'tab_settings_users',
          icon: Users,
          badge: null,
        },
        {
          id: 'settings-ad',
          labelKey: 'tab_settings_ad',
          icon: Server,
          badge: null,
        },
        {
          id: 'settings-rbac',
          labelKey: 'tab_settings_rbac',
          icon: ShieldCheck,
          badge: null,
        },
        {
          id: 'wf-matrix',
          labelKey: 'tab_wf_matrix',
          customLabelFa: 'ماتریس تایید و سازمان',
          customLabelEn: 'Org & Approval Matrix',
          icon: Building2,
          badge: null,
        },
        {
          id: 'wf-templates',
          labelKey: 'tab_wf_templates',
          customLabelFa: 'قالب‌های گردش کار و SLA',
          customLabelEn: 'Workflow Templates & SLA',
          icon: GitBranch,
          badge: null,
        },
        {
          id: 'wf-delegations',
          labelKey: 'tab_wf_delegations',
          customLabelFa: 'مدیریت تفویض اختیار',
          customLabelEn: 'Delegations',
          icon: UserCheck,
          badge: null,
        },
      ],
    },
    {
      id: 'settings',
      titleKey: 'parent_settings_title',
      tagKey: 'parent_settings_tag',
      icon: Settings,
      colorClass: 'text-sky-400 border-sky-500/30 bg-sky-500/10',
      items: [
        {
          id: 'general-settings',
          labelKey: 'tab_settings_general',
          icon: Sliders,
          badge: 'Ready',
        },
        {
          id: 'settings-locations',
          labelKey: 'tab_settings_locations',
          customLabelFa: 'ساختمان‌ها و انواع پارکینگ',
          customLabelEn: 'Buildings & Parking Types',
          icon: Building2,
          badge: null,
        },
        {
          id: 'settings-backup',
          labelKey: 'tab_settings_backup',
          icon: Archive,
          badge: 'DR',
        },
        {
          id: 'settings-log-retention',
          labelKey: 'tab_settings_log_retention',
          icon: Database,
          badge: 'DB',
        },
        {
          id: 'settings-services',
          labelKey: 'tab_settings_services',
          icon: Activity,
          badge: 'Host',
        },
        {
          id: 'settings-ldap',
          labelKey: 'tab_settings_ldap',
          icon: KeyRound,
          badge: 'LDAP',
        },
        {
          id: 'settings-update',
          labelKey: 'tab_settings_update',
          icon: ArrowUpCircle,
          badge: hasUpdate ? 'Update' : null,
        },
        {
          id: 'settings-email',
          labelKey: 'tab_settings_email',
          icon: Mail,
          badge: 'SMTP',
        },
        {
          id: 'settings-alerts',
          labelKey: 'tab_settings_alerts',
          icon: BellRing,
          badge: 'Telegram',
        },
      ],
    },
  ], [hasUpdate, unreadCommsCount]);

  // Filter modules and parent accordions based on user's effective RBAC policy
  const visibleNavGroups = useMemo(() => {
    return navGroups
      .filter((group) => {
        if (group.id === 'settings') {
          return isSuper;
        }
        return true;
      })
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => isTabAllowed(item.id, effectivePolicy, currentUser)),
      }))
      .filter((group) => group.items.length > 0);
  }, [navGroups, effectivePolicy, currentUser, isSuper]);

  const [navSearch, setNavSearch] = useState('');
  const [focusSearchAfterExpand, setFocusSearchAfterExpand] = useState(false);
  const navSearchInputRef = useRef<HTMLInputElement | null>(null);

  const normalizeSearchText = useCallback((value: string): string => {
    return value
      .toLowerCase()
      .replace(/ي/g, 'ی')
      .replace(/ى/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/[\u200c\u200f\u202a-\u202e]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }, []);

  const normalizedQuery = useMemo(
    () => normalizeSearchText(navSearch),
    [navSearch, normalizeSearchText]
  );
  const isSearching = normalizedQuery.length > 0;

  const filteredNavGroups = useMemo(() => {
    if (!isSearching) return visibleNavGroups;
    return visibleNavGroups
      .map((group) => {
        const groupTitle = normalizeSearchText(t(group.titleKey as any) || '');
        const groupTag = normalizeSearchText(t(group.tagKey as any) || '');
        const groupMatches =
          groupTitle.includes(normalizedQuery) || groupTag.includes(normalizedQuery);

        const matchingItems = group.items.filter((item) => {
          const itemLabel = normalizeSearchText(
            isEn
              ? item.customLabelEn || t(item.labelKey as any) || ''
              : item.customLabelFa || t(item.labelKey as any) || ''
          );
          const itemLabelAlt = normalizeSearchText(
            `${item.customLabelFa || ''} ${item.customLabelEn || ''} ${item.sectionLabelFa || ''} ${item.sectionLabelEn || ''} ${item.badge || ''} ${item.id}`
          );
          return itemLabel.includes(normalizedQuery) || itemLabelAlt.includes(normalizedQuery);
        });

        if (matchingItems.length > 0) {
          return { ...group, items: matchingItems };
        }
        if (groupMatches) {
          return group;
        }
        return null;
      })
      .filter((g): g is NavParentGroup => Boolean(g));
  }, [visibleNavGroups, isSearching, normalizedQuery, normalizeSearchText, t, isEn]);

  // Which parent accordions are currently expanded
  const [expandedGroupIds, setExpandedGroupIds] = useState<string[]>([
    'my_work',
    'monitor',
    'visitor',
    'parking',
    'incident',
    'movement',
    'patrol',
    'keys',
    'emergency',
    'scc',
    'system',
    'settings',
  ]);

  // Desktop collapsed rail floating flyout state (keeps sidebar collapsed when navigating)
  const [hoveredGroupId, setHoveredGroupId] = useState<string | null>(null);
  const [pinnedGroupId, setPinnedGroupId] = useState<string | null>(null);
  const [flyoutCoords, setFlyoutCoords] = useState<{ top: number; left?: number; right?: number } | null>(null);
  const railButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const flyoutRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const activeFlyoutGroupId = effectiveCollapsed ? hoveredGroupId || pinnedGroupId : null;
  const activeFlyoutGroup = useMemo(
    () => visibleNavGroups.find((g) => g.id === activeFlyoutGroupId) || null,
    [visibleNavGroups, activeFlyoutGroupId]
  );

  const cancelCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeFlyout = useCallback(() => {
    cancelCloseTimer();
    setHoveredGroupId(null);
    setPinnedGroupId(null);
    setFlyoutCoords(null);
  }, [cancelCloseTimer]);

  const scheduleHoverClose = useCallback(() => {
    cancelCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHoveredGroupId(null);
    }, 140);
  }, [cancelCloseTimer]);

  useEffect(() => {
    return () => cancelCloseTimer();
  }, [cancelCloseTimer]);

  // Reset floating flyout whenever sidebar expands or mobile drawer opens
  useEffect(() => {
    if (!effectiveCollapsed) {
      closeFlyout();
      if (focusSearchAfterExpand) {
        setFocusSearchAfterExpand(false);
        requestAnimationFrame(() => navSearchInputRef.current?.focus());
      }
    }
  }, [effectiveCollapsed, closeFlyout, focusSearchAfterExpand]);

  // Compute viewport-safe floating flyout position beside collapsed rail
  useLayoutEffect(() => {
    if (!activeFlyoutGroupId || !effectiveCollapsed) {
      setFlyoutCoords(null);
      return;
    }
    const anchorEl = railButtonRefs.current[activeFlyoutGroupId];
    if (!anchorEl) return;

    const anchorRect = anchorEl.getBoundingClientRect();
    const flyoutHeight = flyoutRef.current?.offsetHeight || 260;
    const minTop = 62; // Below sticky h-14 navbar
    const maxTop = Math.max(minTop, window.innerHeight - 40 - flyoutHeight); // Above h-8 footer
    const clampedTop = Math.min(Math.max(anchorRect.top - 4, minTop), maxTop);

    if (isRtl) {
      setFlyoutCoords({
        top: clampedTop,
        right: Math.max(82, window.innerWidth - anchorRect.left + 10),
      });
    } else {
      setFlyoutCoords({
        top: clampedTop,
        left: Math.max(82, anchorRect.right + 10),
      });
    }
  }, [activeFlyoutGroupId, effectiveCollapsed, isRtl, activeFlyoutGroup?.items.length]);

  // Dismiss flyout on outside click, Escape, or window resize
  useEffect(() => {
    if (!activeFlyoutGroupId) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (flyoutRef.current?.contains(target)) return;
      if (target.closest('[data-collapsed-rail-btn="true"]')) return;
      closeFlyout();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeFlyout();
      }
    };

    const handleResize = () => {
      closeFlyout();
    };

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [activeFlyoutGroupId, closeFlyout]);

  // Keep expanded parent synced with activeTab so active item is always visible
  useEffect(() => {
    const parentForActive = visibleNavGroups.find((g) =>
      g.items.some((i) => i.id === activeTab || (activeTab === 'settings' && g.id === 'settings'))
    );
    if (parentForActive) {
      setExpandedGroupIds((prev) =>
        prev.includes(parentForActive.id) ? prev : [...prev, parentForActive.id]
      );
    }
  }, [activeTab, visibleNavGroups]);

  // Accordion toggle in expanded mode; never forces sidebar expansion when collapsed
  const handleParentClick = (groupId: string) => {
    if (groupId === 'settings' && !isSuper) {
      return; // Denied to non-superadmin
    }

    if (effectiveCollapsed) {
      cancelCloseTimer();
      setPinnedGroupId((prev) => {
        if (prev === groupId) {
          setHoveredGroupId(null);
          return null;
        }
        setHoveredGroupId(groupId);
        return groupId;
      });
      return;
    }

    const isCurrentlyOpen = expandedGroupIds.includes(groupId);

    setExpandedGroupIds((prev) =>
      isCurrentlyOpen
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId]
    );

    // Auto-navigate to first child item in this group if not already inside this group
    const group = visibleNavGroups.find((g) => g.id === groupId);
    if (group && group.items.length > 0) {
      const hasActiveChild = group.items.some((i) => i.id === activeTab);
      if (!hasActiveChild) {
        setActiveTab(group.items[0].id);
      }
    }
  };

  const renderChildItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive =
      activeTab === item.id ||
      (activeTab === 'settings' && item.id === 'general-settings');
    const label = isEn
      ? item.customLabelEn || t(item.labelKey as any)
      : item.customLabelFa || t(item.labelKey as any);

    return (
      <button
        key={item.id}
        onMouseEnter={() => onPreloadTab?.(item.id)}
        onFocus={() => onPreloadTab?.(item.id)}
        onClick={() => {
          setActiveTab(item.id);
          if (isMobileOpen && onCloseMobile) {
            onCloseMobile();
          }
        }}
        title={effectiveCollapsed ? label : undefined}
        className={`sidebar-nav-item w-full flex items-center ${
          effectiveCollapsed ? 'justify-center px-2' : isRtl ? 'justify-between pr-3 pl-2.5 text-right' : 'justify-between pl-3 pr-2.5 text-left'
        } py-2 rounded-xl text-xs transition-all duration-200 group relative shrink-0 cursor-pointer ${
          isActive
            ? isLightMode
              ? 'active bg-indigo-50 text-indigo-800 font-semibold border border-indigo-300'
              : 'active bg-indigo-600/25 text-white font-semibold border border-indigo-500/40'
            : isLightMode
            ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
            : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
        }`}
      >
        <div className={`flex items-center gap-2.5 min-w-0 ${effectiveCollapsed ? 'justify-center' : ''}`}>
          <Icon
            className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
              isActive
                ? isLightMode
                  ? 'text-indigo-600 scale-110'
                  : 'text-cyan-400 scale-110'
                : isLightMode
                ? 'text-slate-500 group-hover:text-slate-800'
                : 'text-slate-400 group-hover:text-slate-200'
            }`}
          />
          {!effectiveCollapsed && (
            <span className="truncate font-medium text-[12px] leading-none select-none">
              {label}
            </span>
          )}
        </div>

        {!effectiveCollapsed && item.badge && (
          <span
            className={`shrink-0 text-[10px] font-mono px-2 py-0.5 rounded-full border transition-colors ${
              isActive
                ? isLightMode
                  ? 'bg-indigo-100 text-indigo-800 border-indigo-300 font-bold'
                  : 'bg-indigo-500/25 text-indigo-200 border-indigo-500/50 font-bold'
                : isLightMode
                ? 'bg-slate-100 text-slate-600 border-slate-200'
                : 'bg-slate-900/60 text-slate-400 border-white/10'
            }`}
          >
            {item.badge}
          </span>
        )}

        {/* Collapsed Tooltip on Hover */}
        {effectiveCollapsed && (
          <div
            className={`hidden group-hover:flex absolute ${
              isRtl ? 'right-full mr-2' : 'left-full ml-2'
            } px-2.5 py-1.5 rounded-lg bg-slate-900/95 border border-white/20 text-white text-xs whitespace-nowrap shadow-xl z-50 pointer-events-none items-center gap-2`}
          >
            <span>{label}</span>
            {item.badge && (
              <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-indigo-500/30 text-indigo-300">
                {item.badge}
              </span>
            )}
          </div>
        )}
      </button>
    );
  };

  return (
    <>
      {/* Mobile & Tablet Backdrop Overlay (< lg) */}
      {isMobileOpen && (
        <div
          className="fixed inset-x-0 top-14 bottom-8 bg-slate-950/65 backdrop-blur-xs z-[150] lg:hidden animate-fadeIn"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        style={isDesktopLg && !isMobileOpen ? { width: `${activeDesktopWidthPx}px` } : undefined}
        className={`relative spatial-glass text-slate-300 flex-col p-2.5 shrink-0 border-white/10 backdrop-blur-2xl ${
          liveResizeWidth !== null ? 'transition-none' : 'transition-[width] duration-200'
        } overflow-hidden ${
          isMobileOpen
            ? `flex fixed top-14 bottom-8 ${
                isRtl ? 'right-0 border-l' : 'left-0 border-r'
              } z-[160] w-[272px] max-w-[82vw] sm:w-72 shadow-2xl`
            : 'hidden'
        } lg:flex lg:static lg:top-auto lg:bottom-auto lg:left-auto lg:right-auto lg:z-20 lg:self-stretch lg:h-full lg:max-h-full lg:shadow-none ${
          isRtl ? 'lg:border-l' : 'lg:border-r'
        }`}
        aria-label={t('sidebar_menu_title')}
      >
        {/* Desktop Interactive Mouse Resize Handle along Inner Divider Edge */}
        {onSidebarResizeCommit && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={isEn ? 'Drag to resize sidebar width' : 'بکشید تا عرض سایدبار تغییر کند'}
            title={
              isEn
                ? 'Drag edge to resize sidebar (double-click to reset default width)'
                : 'برای تغییر عرض سایدبار بکشید (دابل‌کلیک برای بازنشانی عرض پیش‌فرض)'
            }
            onPointerDown={handleStartSidebarResize}
            onDoubleClick={() => {
              if (!isDesktopLg || isMobileOpen) return;
              onSidebarResizeCommit(256, isCollapsed);
            }}
            className={`hidden lg:flex items-center justify-center absolute top-0 bottom-0 w-2.5 ${
              isRtl ? 'left-0' : 'right-0'
            } cursor-col-resize z-30 group/sbresize`}
          >
            <span
              className={`w-[3px] h-16 rounded-full transition-colors ${
                liveResizeWidth !== null
                  ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]'
                  : isLightMode
                  ? 'bg-transparent group-hover/sbresize:bg-indigo-500/75'
                  : 'bg-transparent group-hover/sbresize:bg-cyan-400/75'
              }`}
            />
            {liveResizeWidth !== null && (
              <span
                className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${
                  isRtl ? 'left-3.5' : 'right-3.5'
                } px-2 py-0.5 rounded-md bg-indigo-600 text-white text-[10px] font-mono tabular-nums shadow-lg whitespace-nowrap`}
              >
                {liveResizeWidth}px
              </span>
            )}
          </div>
        )}
        {/* Collapse Toggle / Mobile Close Header */}
        <div
          className={`flex items-center ${
            effectiveCollapsed ? 'justify-center' : 'justify-between'
          } pb-2 mb-2 border-b ${isLightMode ? 'border-slate-200' : 'border-white/10'} shrink-0`}
        >
          {!effectiveCollapsed && (
            <div className="flex items-center gap-2 min-w-0">
              <span className={`text-[11px] font-bold tracking-wider truncate ${isLightMode ? 'text-slate-700' : 'text-slate-300'}`}>
                {t('sidebar_menu_title')}
              </span>
            </div>
          )}

          {/* Mobile & Tablet Drawer Close Button */}
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className={`lg:hidden p-1.5 rounded-lg transition cursor-pointer shrink-0 ${
                isLightMode
                  ? 'hover:bg-slate-100 text-slate-600 hover:text-slate-900'
                  : 'hover:bg-white/10 text-slate-400 hover:text-white'
              }`}
              title={isEn ? 'Close menu' : 'بستن منو'}
              aria-label={isEn ? 'Close menu' : 'بستن منو'}
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* Desktop Collapse Toggle Button */}
          <button
            type="button"
            onClick={onToggleCollapse}
            className={`hidden lg:inline-flex p-1.5 rounded-lg transition cursor-pointer shrink-0 ${
              isLightMode
                ? 'hover:bg-slate-100 text-slate-600 hover:text-slate-900'
                : 'hover:bg-white/10 text-slate-400 hover:text-white'
            }`}
            title={effectiveCollapsed ? t('sidebar_expand_tooltip') : t('sidebar_collapse_tooltip')}
          >
            {effectiveCollapsed ? (
              isRtl ? <ChevronLeft className={`w-4 h-4 ${isLightMode ? 'text-indigo-600' : 'text-cyan-400'}`} /> : <ChevronRight className={`w-4 h-4 ${isLightMode ? 'text-indigo-600' : 'text-cyan-400'}`} />
            ) : (
              isRtl ? <ChevronRight className={`w-4 h-4 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`} /> : <ChevronLeft className={`w-4 h-4 ${isLightMode ? 'text-slate-600' : 'text-slate-400'}`} />
            )}
          </button>
        </div>

        {/* Quick Menu Search Box (Expanded) */}
        {!effectiveCollapsed && (
          <div className="mb-2 shrink-0">
            <div className="relative">
              <Search
                className={`w-3.5 h-3.5 pointer-events-none absolute top-1/2 -translate-y-1/2 ${
                  isRtl ? 'right-2.5' : 'left-2.5'
                } ${isLightMode ? 'text-slate-400' : 'text-slate-400'}`}
              />
              <input
                ref={navSearchInputRef}
                type="text"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setNavSearch('');
                  } else if (e.key === 'Enter' && isSearching) {
                    const firstItem = filteredNavGroups[0]?.items[0];
                    if (firstItem) {
                      setActiveTab(firstItem.id);
                      if (isMobileOpen && onCloseMobile) {
                        onCloseMobile();
                      }
                    }
                  }
                }}
                placeholder={isEn ? 'Search menu...' : 'جستجو در منو...'}
                aria-label={isEn ? 'Search sidebar menu' : 'جستجو در منوی کناری'}
                className={`w-full py-1.5 rounded-xl text-[11px] border outline-none transition-colors ${
                  isRtl ? 'pr-8 pl-7 text-right' : 'pl-8 pr-7 text-left'
                } ${
                  isLightMode
                    ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15'
                    : 'bg-white/[0.04] border-white/10 text-slate-100 placeholder:text-slate-500 focus:bg-white/[0.07] focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-500/15'
                }`}
              />
              {navSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setNavSearch('');
                    navSearchInputRef.current?.focus();
                  }}
                  className={`absolute top-1/2 -translate-y-1/2 p-0.5 rounded-md transition cursor-pointer ${
                    isRtl ? 'left-2' : 'right-2'
                  } ${
                    isLightMode
                      ? 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/70'
                      : 'text-slate-400 hover:text-white hover:bg-white/10'
                  }`}
                  title={isEn ? 'Clear search' : 'پاک کردن جستجو'}
                  aria-label={isEn ? 'Clear search' : 'پاک کردن جستجو'}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Navigation Area */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden py-1 custom-scrollbar ${
            effectiveCollapsed ? 'flex flex-col items-center gap-2.5 pt-2' : 'space-y-2'
          }`}
        >
          {/* Collapsed Rail Quick Search Trigger */}
          {effectiveCollapsed && (
            <button
              type="button"
              onClick={() => {
                setFocusSearchAfterExpand(true);
                onToggleCollapse();
              }}
              title={isEn ? 'Search menu...' : 'جستجو در منو...'}
              aria-label={isEn ? 'Search menu' : 'جستجو در منو'}
              className={`w-11 h-9 rounded-xl flex items-center justify-center border transition-all duration-200 cursor-pointer shrink-0 ${
                isLightMode
                  ? 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-indigo-600'
                  : 'bg-white/[0.04] border-white/10 text-slate-400 hover:bg-white/10 hover:text-cyan-400'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {/* Scrollable Navigation Groups */}
          {!effectiveCollapsed && isSearching && filteredNavGroups.length === 0 && (
            <div
              className={`px-3 py-6 rounded-2xl border text-center space-y-2 ${
                isLightMode
                  ? 'border-slate-200 bg-slate-50 text-slate-500'
                  : 'border-white/10 bg-white/[0.02] text-slate-400'
              }`}
            >
              <Search className="w-5 h-5 mx-auto opacity-50" />
              <p className="text-[11px] font-medium">
                {isEn ? 'No matching menu items' : 'آیتمی مطابق جستجو یافت نشد'}
              </p>
              <button
                type="button"
                onClick={() => setNavSearch('')}
                className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer transition ${
                  isLightMode
                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                {isEn ? 'Clear search' : 'پاک کردن جستجو'}
              </button>
            </div>
          )}

          {(effectiveCollapsed ? visibleNavGroups : filteredNavGroups).map((group) => {
            const isExpanded = isSearching || expandedGroupIds.includes(group.id);
            const GroupIcon = group.icon;
            const hasActiveChild = group.items.some(
              (i) => i.id === activeTab || (activeTab === 'settings' && i.id === 'general-settings')
            );
            const isFlyoutOpen = effectiveCollapsed && activeFlyoutGroupId === group.id;

            if (effectiveCollapsed) {
              return (
                <button
                  key={group.id}
                  ref={(el) => {
                    railButtonRefs.current[group.id] = el;
                  }}
                  type="button"
                  data-collapsed-rail-btn="true"
                  aria-label={t(group.titleKey as any)}
                  aria-haspopup="menu"
                  aria-expanded={isFlyoutOpen}
                  onMouseEnter={() => {
                    cancelCloseTimer();
                    if (pinnedGroupId && pinnedGroupId !== group.id) {
                      setPinnedGroupId(null);
                    }
                    setHoveredGroupId(group.id);
                    group.items.forEach((child) => onPreloadTab?.(child.id));
                  }}
                  onMouseLeave={scheduleHoverClose}
                  onClick={() => handleParentClick(group.id)}
                  className={`relative w-11 h-11 rounded-2xl flex items-center justify-center border transition-all duration-200 cursor-pointer shrink-0 group ${
                    hasActiveChild
                      ? isLightMode
                        ? 'bg-indigo-50 border-indigo-300 shadow-xs'
                        : 'bg-indigo-600/20 border-indigo-400/50 shadow-[0_0_16px_rgba(99,102,241,0.2)]'
                      : isFlyoutOpen
                      ? isLightMode
                        ? 'bg-slate-100 border-slate-300 shadow-xs'
                        : 'bg-white/10 border-white/25'
                      : isLightMode
                      ? 'bg-slate-50/80 border-slate-200/80 hover:bg-slate-100 hover:border-slate-300'
                      : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.09] hover:border-white/20'
                  }`}
                >
                  {/* Active Group Side Indicator */}
                  {hasActiveChild && (
                    <span
                      className={`absolute top-2.5 bottom-2.5 w-[3px] rounded-full ${
                        isRtl ? '-right-1.5' : '-left-1.5'
                      } ${
                        isLightMode
                          ? 'bg-indigo-600'
                          : 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]'
                      }`}
                    />
                  )}

                  <div
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${group.colorClass}`}
                  >
                    <GroupIcon className="w-4 h-4" />
                  </div>

                  {/* Update notification dot for Settings category */}
                  {group.id === 'settings' && hasUpdate && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-90" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500 border border-slate-900" />
                    </span>
                  )}
                </button>
              );
            }

            return (
              <div
                key={group.id}
                className={`rounded-2xl transition-all duration-200 border p-1 ${
                  isLightMode
                    ? 'border-slate-200 bg-slate-50/70'
                    : 'border-white/10 bg-white/[0.02]'
                }`}
              >
                {/* Accordion Parent Header Button */}
                <button
                  onMouseEnter={() => {
                    group.items.forEach((child) => onPreloadTab?.(child.id));
                  }}
                  onClick={() => handleParentClick(group.id)}
                  className={`w-full flex items-center justify-between p-2 rounded-xl text-xs font-semibold transition-all cursor-pointer select-none ${
                    isExpanded
                      ? isLightMode
                        ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                        : 'bg-white/10 text-white border border-white/10'
                      : hasActiveChild
                      ? isLightMode
                        ? 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100/80 border border-indigo-200'
                        : 'bg-indigo-600/15 text-slate-200 hover:bg-white/10'
                      : isLightMode
                      ? 'text-slate-700 hover:text-slate-900 hover:bg-white border border-transparent'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`p-1.5 rounded-lg border ${group.colorClass}`}>
                      <GroupIcon className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-bold text-[12px] truncate">
                      {t(group.titleKey as any)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`font-mono text-[9px] px-1.5 py-0.5 rounded border ${
                      isLightMode
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : 'bg-white/5 text-slate-400 border-white/10'
                    }`}>
                      {t(group.tagKey as any)}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isExpanded
                          ? `rotate-180 ${isLightMode ? 'text-indigo-600' : 'text-cyan-400'}`
                          : isRtl
                          ? '-rotate-90 text-slate-500'
                          : 'rotate-0 text-slate-500'
                      }`}
                    />
                  </div>
                </button>

                {/* Children Items Container (Accordion Collapsible) */}
                {isExpanded && (
                  <div
                    className={`${isRtl ? 'pr-2 mr-1 border-r' : 'pl-2 ml-1 border-l'} ${
                      isLightMode ? 'border-slate-200' : 'border-white/10'
                    } mt-1 space-y-1 animate-fadeIn`}
                  >
                    {group.items.map((item) => (
                      <React.Fragment key={item.id}>
                        {!effectiveCollapsed && (item.sectionLabelEn || item.sectionLabelFa) && (
                          <div className={`pt-2 pb-0.5 px-2 text-[10px] font-bold uppercase tracking-wider ${
                            isLightMode ? 'text-slate-500' : 'text-slate-400/80'
                          }`}>
                            {isEn ? item.sectionLabelEn : item.sectionLabelFa}
                          </div>
                        )}
                        {renderChildItem(item)}
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* Desktop Collapsed Rail Floating Flyout Menu (Portal to avoid overflow clipping & keep rail collapsed) */}
      {effectiveCollapsed &&
        activeFlyoutGroup &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={flyoutRef}
            role="menu"
            aria-label={t(activeFlyoutGroup.titleKey as any)}
            dir={isRtl ? 'rtl' : 'ltr'}
            onMouseEnter={cancelCloseTimer}
            onMouseLeave={() => {
              if (!pinnedGroupId) {
                scheduleHoverClose();
              } else {
                setHoveredGroupId(null);
              }
            }}
            style={{
              top: flyoutCoords ? `${flyoutCoords.top}px` : '-9999px',
              ...(isRtl
                ? { right: flyoutCoords?.right ? `${flyoutCoords.right}px` : '84px' }
                : { left: flyoutCoords?.left ? `${flyoutCoords.left}px` : '84px' }),
              visibility: flyoutCoords ? 'visible' : 'hidden',
            }}
            className={`fixed z-[220] w-64 max-w-[calc(100vw-98px)] rounded-2xl border backdrop-blur-2xl shadow-2xl animate-fadeIn ${
              isLightMode
                ? 'bg-white/95 border-slate-200 text-slate-800 shadow-[0_20px_45px_rgba(15,23,42,0.16)]'
                : 'bg-slate-900/95 border-white/15 text-slate-200 shadow-[0_20px_50px_rgba(0,0,0,0.65)] ring-1 ring-white/10'
            }`}
          >
            {/* Invisible pointer bridge across the gap between rail button and flyout card */}
            <div
              className={`absolute inset-y-0 w-3.5 ${isRtl ? '-right-3.5' : '-left-3.5'}`}
              aria-hidden="true"
            />

            {/* Flyout Category Header */}
            <div
              className={`flex items-center justify-between gap-2 px-3 py-2.5 border-b ${
                isLightMode ? 'border-slate-200/80 bg-slate-50/80' : 'border-white/10 bg-white/[0.03]'
              } rounded-t-2xl`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className={`p-1.5 rounded-lg border shrink-0 ${activeFlyoutGroup.colorClass}`}>
                  <activeFlyoutGroup.icon className="w-3.5 h-3.5" />
                </div>
                <span
                  className={`font-bold text-xs truncate ${
                    isLightMode ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  {t(activeFlyoutGroup.titleKey as any)}
                </span>
              </div>
              <span
                className={`font-mono text-[9px] px-1.5 py-0.5 rounded border shrink-0 ${
                  isLightMode
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-white/5 text-slate-400 border-white/10'
                }`}
              >
                {t(activeFlyoutGroup.tagKey as any)}
              </span>
            </div>

            {/* Flyout Sub-items List */}
            <div className="p-1.5 space-y-1 max-h-[calc(100dvh-160px)] overflow-y-auto custom-scrollbar">
              {activeFlyoutGroup.items.map((item) => {
                const ItemIcon = item.icon;
                const isActive =
                  activeTab === item.id ||
                  (activeTab === 'settings' && item.id === 'general-settings');
                const label = isEn
                  ? item.customLabelEn || t(item.labelKey as any)
                  : item.customLabelFa || t(item.labelKey as any);

                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onMouseEnter={() => onPreloadTab?.(item.id)}
                    onFocus={() => onPreloadTab?.(item.id)}
                    onClick={() => {
                      setActiveTab(item.id);
                      closeFlyout();
                    }}
                    className={`sidebar-nav-item w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-all duration-150 cursor-pointer ${
                      isRtl ? 'text-right' : 'text-left'
                    } ${
                      isActive
                        ? isLightMode
                          ? 'active bg-indigo-50 text-indigo-700 font-bold border border-indigo-200'
                          : 'active bg-indigo-600/25 text-white font-semibold border border-indigo-500/40'
                        : isLightMode
                        ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 border border-transparent'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ItemIcon
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? isLightMode
                              ? 'text-indigo-600'
                              : 'text-cyan-400'
                            : isLightMode
                            ? 'text-slate-500'
                            : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate font-medium text-[12px] leading-tight">
                        {label}
                      </span>
                    </div>

                    {item.badge && (
                      <span
                        className={`sidebar-badge shrink-0 text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                          isActive
                            ? isLightMode
                              ? 'active bg-indigo-100 text-indigo-800 border-indigo-300 font-bold'
                              : 'active bg-indigo-500/25 text-indigo-200 border-indigo-500/50 font-bold'
                            : isLightMode
                            ? 'bg-slate-100 text-slate-600 border-slate-200'
                            : 'bg-slate-950/60 text-slate-400 border-white/10'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
