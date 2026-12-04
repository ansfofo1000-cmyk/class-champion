import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  Calendar,
  CheckCheck,
  ChevronDown,
  Coins,
  Crown,
  Download,
  Edit3,
  Flag,
  Globe,
  Grid2x2,
  Home,
  Lock,
  LogOut,
  Medal,
  Menu,
  Moon,
  Printer,
  Rocket,
  Settings,
  Shield,
  Sparkles,
  Star,
  Sun,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../contexts/AppContext';
import { ApiError, apiFetch, getAuthToken } from '../services/api';
import {
  AnimatedCounter,
  AvatarBadge,
  LeaderboardTable,
  LevelProgressCard,
  PodiumTopThree,
  type LeaderboardStudent,
} from '../components/GamificationUI';
import type { LevelProgress } from '../shared/gamification';

type DashboardSection =
  | 'home'
  | 'profile'
  | 'leaderboards'
  | 'achievements'
  | 'challenges'
  | 'teams'
  | 'notifications'
  | 'reports'
  | 'settings';

const VALID_SECTIONS = new Set<DashboardSection>([
  'home',
  'profile',
  'leaderboards',
  'achievements',
  'challenges',
  'teams',
  'notifications',
  'reports',
  'settings',
]);

interface ClassroomDashboardPayload {
  classroom: {
    id: number;
    slug: string;
    name: string;
    nameAr: string;
    description: string;
    descriptionAr: string;
    capacityTarget: number;
    availableCapacity: number;
    accentColor: string;
    crestImage: string;
  };
  teachers: Array<{
    id: number;
    fullName: string;
    avatarSeed: string;
    specialization: string;
    bio: string;
  }>;
  stats: {
    studentCount: number;
    availableCapacity: number;
    capacityTarget: number;
    totalPoints: number;
    totalCoins: number;
    totalAchievements: number;
    engagementRate: number;
  };
  topThree: LeaderboardStudent[];
  topTen: LeaderboardStudent[];
  leaderboard: LeaderboardStudent[];
  positions: Array<{
    id: number;
    key: string;
    nameEn: string;
    nameAr: string;
    descriptionEn: string;
    descriptionAr: string;
    isExclusive: number;
    studentId: number | null;
    studentName: string | null;
    avatarSeed: string | null;
  }>;
  committees: Array<{
    id: number;
    key: string;
    nameEn: string;
    nameAr: string;
    descriptionEn: string;
    descriptionAr: string;
    responsibilitiesEn: string;
    responsibilitiesAr: string;
    memberCount: number;
    members: Array<{ id: number; fullName: string; avatarSeed: string; points: number; coins: number }>;
  }>;
  achievements: Array<{
    id: number;
    key: string;
    nameEn: string;
    nameAr: string;
    descriptionEn: string;
    descriptionAr: string;
    icon: string;
    earnedCount: number;
  }>;
  recentAchievements: Array<{
    id: number;
    achievementKey: string;
    nameEn: string;
    nameAr: string;
    earnedAt: string;
    studentId: number;
    studentName: string;
  }>;
  challenges: Array<{
    id: number;
    titleEn: string;
    titleAr: string;
    descriptionEn: string;
    descriptionAr: string;
    rewardPoints: number;
    rewardCoins: number;
    startDate: string;
    endDate: string;
    participationStatus: string | null;
    rewarded: number | null;
    participantsCount: number;
    completedCount: number;
  }>;
  activities: Array<{
    id: number;
    titleEn: string;
    titleAr: string;
    descriptionEn: string;
    descriptionAr: string;
    activityDate: string;
    authorName: string | null;
  }>;
  analytics: {
    categoryBreakdown: Array<{
      key: string;
      labelEn: string;
      labelAr: string;
      color: string;
      value: number;
      percent: number;
    }>;
    engagementRate: number;
    pointsProgression: Array<{ date: string; label: string; points: number; delta: number }>;
    recentFeed: Array<Record<string, any>>;
  };
  notifications: Array<{
    id: number;
    type: string;
    titleEn: string;
    titleAr: string;
    messageEn: string;
    messageAr: string;
    isRead: number;
    createdAt: string;
  }>;
  unreadCount: number;
  studentSummary: {
    profile: {
      id: number;
      fullName: string;
      email: string;
      avatarSeed: string;
      points: number;
      coins: number;
      bio: string;
      levelKey: string;
      positionKey: string | null;
      positionNameEn: string | null;
      positionNameAr: string | null;
      committeeKey: string | null;
      committeeNameEn: string | null;
      committeeNameAr: string | null;
    };
    classroomRank: number | null;
    classroomTotal: number;
    overallRank: number | null;
    overallTotal: number;
    levelProgress: LevelProgress;
    earnedAchievements: Array<{
      achievementId: number;
      key: string;
      nameEn: string;
      nameAr: string;
      descriptionEn: string;
      descriptionAr: string;
      earnedAt: string;
    }>;
    pointsHistory: Array<Record<string, any>>;
    coinsHistory: Array<Record<string, any>>;
    positionRequests: Array<Record<string, any>>;
  } | null;
}

export function ClassroomDashboardPage() {
  const { slug, section } = useParams<{ slug: string; section?: string }>();
  const navigate = useNavigate();
  const { lang, toggleLang, theme, toggleTheme, t, user, logout, refreshUser, pushToast, celebrate } = useApp();

  const activeSection: DashboardSection =
    section && VALID_SECTIONS.has(section as DashboardSection) ? (section as DashboardSection) : 'home';

  const [data, setData] = useState<ClassroomDashboardPayload | null>(null);
  const [reportsData, setReportsData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [range, setRange] = useState<'week' | 'month'>('week');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Interactive student profile state
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editSeed, setEditSeed] = useState('mint');
  const [historyTab, setHistoryTab] = useState<'points' | 'coins'>('points');

  // Leadership position request
  const [posKey, setPosKey] = useState('class_monitor');
  const [commKey, setCommKey] = useState('scientific');

  // Settings password change
  const [curPwd, setCurPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confPwd, setConfPwd] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setErrorStatus(null);
    setErrorMsg('');
    try {
      const res = await apiFetch<ClassroomDashboardPayload>(`/api/classrooms/${slug}?range=${range}`);
      setData(res);
      if (res.studentSummary?.profile) {
        setEditName(res.studentSummary.profile.fullName);
        setEditBio(res.studentSummary.profile.bio || '');
        setEditSeed(res.studentSummary.profile.avatarSeed || 'mint');
      }
      if (activeSection === 'reports') {
        const rep = await apiFetch(`/api/classrooms/${slug}/reports`);
        setReportsData(rep);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorStatus(err.status);
        setErrorMsg(lang === 'ar' && err.errorAr ? err.errorAr : err.message);
      } else {
        setErrorStatus(500);
        setErrorMsg(t.common.error);
      }
    } finally {
      setLoading(false);
    }
  }, [slug, range, activeSection, lang, t.common.error]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, user?.id]);

  const goSection = (sec: DashboardSection) => {
    setMobileSidebarOpen(false);
    navigate(sec === 'home' ? `/classrooms/${slug}` : `/classrooms/${slug}/${sec}`);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName: editName, bio: editBio, avatarSeed: editSeed }),
      });
      await refreshUser();
      await loadDashboard();
      setEditingProfile(false);
      pushToast('success', t.common.success);
    } catch (err) {
      pushToast('error', err instanceof ApiError && lang === 'ar' && err.errorAr ? err.errorAr : t.common.error);
    }
  };

  const handleJoinChallenge = async (challengeId: number) => {
    try {
      await apiFetch(`/api/student/challenges/${challengeId}/join`, { method: 'POST' });
      celebrate();
      await loadDashboard();
      pushToast('success', t.common.success);
    } catch (err) {
      pushToast('error', err instanceof ApiError && lang === 'ar' && err.errorAr ? err.errorAr : t.common.error);
    }
  };

  const handlePositionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/student/position-request', {
        method: 'POST',
        body: JSON.stringify({
          positionKey: posKey,
          committeeKey: posKey === 'reporter' ? commKey : '',
        }),
      });
      await loadDashboard();
      pushToast('success', t.common.success);
    } catch (err) {
      pushToast('error', err instanceof ApiError && lang === 'ar' && err.errorAr ? err.errorAr : t.common.error);
    }
  };

  const handleMarkNotificationRead = async (id: number) => {
    await apiFetch(`/api/student/notifications/${id}/read`, { method: 'POST' });
    await loadDashboard();
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/student/notifications/read-all', { method: 'POST' });
    await loadDashboard();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPwd, newPassword: newPwd, confirmPassword: confPwd }),
      });
      setCurPwd('');
      setNewPwd('');
      setConfPwd('');
      pushToast('success', t.common.success);
    } catch (err) {
      pushToast('error', err instanceof ApiError && lang === 'ar' && err.errorAr ? err.errorAr : t.common.error);
    }
  };

  const handleDownloadCsv = async () => {
    if (!slug) return;
    const token = getAuthToken();
    const res = await fetch(`/api/classrooms/${slug}/reports.csv`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      pushToast('error', t.common.error);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `class-champions-${slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  // Loading state
  if (loading && !data) {
    return (
      <div className="min-h-screen bg-[#1B2942] p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-3 h-[85vh] rounded-3xl bg-[#253653] animate-pulse" />
        <div className="lg:col-span-9 space-y-6">
          <div className="h-44 rounded-3xl bg-[#253653] animate-pulse" />
          <div className="h-32 rounded-3xl bg-[#344C70] animate-pulse" />
          <div className="h-72 rounded-3xl bg-[#253653] animate-pulse" />
        </div>
      </div>
    );
  }

  // 401 or 403 Strict Isolation Screen
  if (errorStatus || !data) {
    const isUnauth = errorStatus === 401;
    const myClassSlug = user?.studentProfile?.classroomSlug;

    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#F4F7FA] dark:bg-[#1B2942]">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-lg w-full rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-8 text-center shadow-2xl space-y-5"
        >
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#F18B91]/20 flex items-center justify-center border border-[#F18B91]/40">
            <Lock className="w-8 h-8 text-[#F18B91]" />
          </div>
          <h1 className="text-2xl font-extrabold text-[#1B2942] dark:text-white">
            {isUnauth ? t.dashboard.signInPrompt : t.dashboard.accessRestrictedTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {errorMsg || t.dashboard.accessRestrictedDesc}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {isUnauth ? (
              <>
                <Link
                  to="/login"
                  className="px-5 py-2.5 rounded-xl bg-[#65C9AE] text-[#1B2942] text-sm font-extrabold hover:opacity-90"
                >
                  {t.nav.login}
                </Link>
                <Link
                  to="/classes"
                  className="px-5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 text-sm font-bold"
                >
                  {t.dashboard.backToClasses}
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/classes"
                  className="px-5 py-2.5 rounded-xl bg-[#65C9AE] text-[#1B2942] text-sm font-extrabold hover:opacity-90"
                >
                  {t.dashboard.backToClasses}
                </Link>
                {myClassSlug && myClassSlug !== slug && (
                  <Link
                    to={`/classrooms/${myClassSlug}`}
                    className="px-5 py-2.5 rounded-xl bg-[#8B83D9] text-white text-sm font-extrabold hover:opacity-90"
                  >
                    {lang === 'ar'
                      ? `الانتقال إلى ${user?.studentProfile?.classroomNameAr}`
                      : `Go to ${user?.studentProfile?.classroomName}`}
                  </Link>
                )}
              </>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  const cls = data.classroom;
  const studentSummary = data.studentSummary;
  const isStudent = user?.role === 'student' && Boolean(studentSummary);
  const firstName = (user?.fullName || '').trim().split(/\s+/)[0] || '';

  const sidebarItems: Array<{
    key: DashboardSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { key: 'home', label: t.dashboard.sidebar.home, icon: Home },
    { key: 'profile', label: t.dashboard.sidebar.profile, icon: User },
    { key: 'leaderboards', label: t.dashboard.sidebar.leaderboards, icon: Trophy },
    { key: 'achievements', label: t.dashboard.sidebar.achievements, icon: Award },
    { key: 'challenges', label: t.dashboard.sidebar.challenges, icon: Flag },
    { key: 'teams', label: t.dashboard.sidebar.teams, icon: Users },
    {
      key: 'notifications',
      label: t.dashboard.sidebar.notifications,
      icon: Bell,
      badge: data.unreadCount > 0 ? data.unreadCount : undefined,
    },
    { key: 'reports', label: t.dashboard.sidebar.reports, icon: BarChart3 },
    { key: 'settings', label: t.dashboard.sidebar.settings, icon: Settings },
  ];

  // Donut chart fallback when class has 0 transactions yet so the donut still renders crisply
  const totalCat = data.analytics.categoryBreakdown.reduce((s, c) => s + c.value, 0);
  const donutData =
    totalCat > 0
      ? data.analytics.categoryBreakdown
      : [{ key: 'empty', labelEn: 'No Points Yet', labelAr: 'لا توجد نقاط بعد', color: '#344C70', value: 1, percent: 0 }];

  const sidebarContent = (
    <div className="h-full flex flex-col justify-between p-4 bg-[#253653] text-white border-e border-white/10">
      <div className="space-y-5">
        {/* Brand Crest */}
        <div className="flex items-center justify-between gap-2 px-2 pt-1">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#1B2942] border border-[#F2C66D]/40 flex items-center justify-center shadow-md shrink-0">
              <Trophy className="w-6 h-6 text-[#F2C66D]" />
            </div>
            <div className="leading-tight">
              <div className="text-xs font-extrabold tracking-wider text-[#F2C66D]">CLASS</div>
              <div className="text-sm font-extrabold tracking-wide text-white">CHAMPIONS</div>
              <div className="text-[11px] font-bold text-[#65C9AE]">{t.brand}</div>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close Sidebar"
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Classroom Badge + Switcher */}
        <div className="px-3 py-2.5 rounded-2xl bg-[#1B2942]/80 border border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: cls.accentColor || '#65C9AE' }}
            />
            <span className="text-xs font-extrabold truncate">
              {lang === 'ar' ? cls.nameAr : cls.name}
            </span>
          </div>
          <Link
            to="/classes"
            className="text-[11px] font-bold text-[#65C9AE] hover:underline shrink-0"
          >
            {t.dashboard.switchClassroom}
          </Link>
        </div>

        {/* 9 Navigation Links */}
        <nav className="space-y-1" aria-label="Classroom Dashboard Navigation">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => goSection(item.key)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#65C9AE] text-[#1B2942] shadow-[0_6px_18px_-4px_rgba(101,201,174,0.55)]'
                    : 'text-slate-200 hover:bg-[#344C70]/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#1B2942]' : 'text-slate-300'}`} />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#F18B91] text-[#1B2942] text-[11px] font-extrabold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Motivational Card matching reference image */}
      <div className="mt-6 rounded-2xl bg-gradient-to-br from-[#344C70] to-[#1B2942] border border-white/10 p-4 text-center relative overflow-hidden">
        <Crown className="w-6 h-6 text-[#F2C66D] mx-auto mb-1.5 drop-shadow" aria-hidden="true" />
        <div className="text-xs font-extrabold text-white">{t.dashboard.togetherTitle}</div>
        <div className="text-[11px] font-semibold text-slate-200 mt-0.5">{t.dashboard.togetherSub}</div>
        <Sparkles className="w-3.5 h-3.5 text-[#F2C66D]/70 absolute top-3 end-3" aria-hidden="true" />
        <Sparkles className="w-3 h-3 text-[#65C9AE]/70 absolute bottom-3 start-3" aria-hidden="true" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F7FA] text-[#1B2942] dark:bg-[#1B2942] dark:text-white">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 h-full overflow-y-auto shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Reference-Style Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-[#253653]/10 dark:border-white/10 bg-white/90 dark:bg-[#253653]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open Navigation"
              className="lg:hidden p-2 rounded-xl border border-[#253653]/15 dark:border-white/15 text-[#1B2942] dark:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-3 h-3 rounded-full shrink-0"
                style={{ backgroundColor: cls.accentColor || '#65C9AE' }}
              />
              <span className="font-extrabold text-sm sm:text-base truncate">
                {lang === 'ar' ? cls.nameAr : cls.name}
              </span>
            </div>

            {user?.role === 'teacher' && (
              <Link
                to="/teacher"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#8B83D9]/20 text-[#8B83D9] text-xs font-bold hover:opacity-90"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{t.nav.teacherPortal}</span>
              </Link>
            )}
            {user?.role === 'admin' && (
              <Link
                to="/admin"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#F2C66D]/20 text-[#D69E2E] dark:text-[#F2C66D] text-xs font-bold hover:opacity-90"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{t.nav.adminPortal}</span>
              </Link>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#344C70] text-xs font-bold cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#65C9AE]" />
              <span>{lang === 'ar' ? 'العربية' : 'EN'}</span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Theme"
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#344C70] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-[#F2C66D]" /> : <Moon className="w-4 h-4 text-[#344C70]" />}
            </button>

            {/* Notification Bell with Soft Coral unread badge */}
            <button
              type="button"
              onClick={() => goSection('notifications')}
              aria-label={t.dashboard.sidebar.notifications}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#344C70] cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[#1B2942] dark:text-white" />
              {data.unreadCount > 0 && (
                <span className="absolute -top-1 -end-1 min-w-4 h-4 px-1 rounded-full bg-[#F18B91] text-[#1B2942] text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {data.unreadCount}
                </span>
              )}
            </button>

            {/* User Profile Pill */}
            {user && (
              <button
                type="button"
                onClick={() => goSection('profile')}
                className="flex items-center gap-2 px-2.5 py-1 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#344C70] cursor-pointer"
              >
                <AvatarBadge name={user.fullName} seed={user.avatarSeed} size="sm" />
                <span className="hidden sm:inline text-xs font-bold max-w-[120px] truncate">
                  {user.fullName}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              aria-label={t.nav.logout}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#253653]/15 dark:border-white/15 text-slate-600 dark:text-slate-200 hover:text-[#F18B91] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto space-y-6">
          {/* ======================== SECTION: HOME ======================== */}
          {activeSection === 'home' && (
            <motion.div
              key={`home-${slug}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              {/* Welcome Hero Banner matching reference image */}
              <section className="rounded-3xl bg-gradient-to-r from-[#253653] via-[#344C70] to-[#285E6B] border border-white/10 p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
                <div className="absolute -bottom-16 -start-10 w-64 h-64 rounded-full bg-[#65C9AE]/20 blur-3xl pointer-events-none" />
                <div className="absolute -top-16 end-10 w-56 h-56 rounded-full bg-[#8B83D9]/20 blur-3xl pointer-events-none" />

                <div className="relative flex flex-col md:flex-row items-center justify-between gap-6">
                  <div className="space-y-2.5 text-center md:text-start">
                    <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#F2C66D]">
                      <Crown className="w-4 h-4" />
                      <span>{lang === 'ar' ? cls.nameAr : cls.name}</span>
                      <span>·</span>
                      <span>{data.stats.studentCount} / {cls.capacityTarget}</span>
                    </div>

                    <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                      {isStudent
                        ? lang === 'ar'
                          ? `أهلاً بك يا بطل، ${firstName}!`
                          : `Welcome back, ${firstName}!`
                        : t.dashboard.welcomeFaculty}
                    </h1>
                    <p className="text-sm sm:text-base text-slate-200">
                      {isStudent ? t.dashboard.welcomeSubtitle : t.dashboard.welcomeFacultySub}
                    </p>

                    {isStudent && studentSummary && (
                      <div className="pt-2 max-w-md mx-auto md:mx-0">
                        <div className="flex items-center justify-between text-xs font-bold text-slate-200 mb-1.5">
                          <span className="text-[#8B83D9]">
                            {lang === 'ar'
                              ? studentSummary.levelProgress.currentLevel.nameAr
                              : studentSummary.levelProgress.currentLevel.nameEn}
                          </span>
                          <span className="tabular-nums font-mono text-[#65C9AE]">
                            {studentSummary.levelProgress.progressPercent}%
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#1B2942]/80 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#8B83D9] to-[#65C9AE]"
                            style={{ width: `${studentSummary.levelProgress.progressPercent}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Trophy Emblem Artwork */}
                  <div className="relative w-32 h-32 sm:w-36 sm:h-36 shrink-0 flex items-center justify-center">
                    <div className="absolute inset-0 rounded-full bg-[#F2C66D]/20 blur-xl" />
                    <div className="relative w-28 h-28 rounded-3xl bg-[#1B2942]/80 border-2 border-[#F2C66D]/60 flex items-center justify-center shadow-2xl">
                      <Trophy className="w-14 h-14 text-[#F2C66D]" />
                    </div>
                    <Sparkles className="w-5 h-5 text-[#F2C66D] absolute top-1 end-2" />
                    <Star className="w-4 h-4 text-[#65C9AE] absolute bottom-2 start-1" />
                  </div>
                </div>
              </section>

              {/* 5 Stat Cards Strip matching reference image */}
              <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
                {/* 1. Level / Teachers */}
                <div className="rounded-2xl bg-white dark:bg-[#344C70] border border-[#253653]/15 dark:border-white/10 p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3.5 shadow-md">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#8B83D9]/20 border border-[#8B83D9]/40 flex items-center justify-center shrink-0">
                    <Star className="w-4 h-4 sm:w-5 sm:h-5 text-[#8B83D9]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-300 leading-tight">
                      {isStudent ? t.dashboard.myLevel : t.dashboard.classTeachers}
                    </div>
                    <div className="text-sm sm:text-lg font-extrabold text-[#8B83D9] leading-tight mt-0.5">
                      {isStudent && studentSummary
                        ? lang === 'ar'
                          ? studentSummary.levelProgress.currentLevel.nameAr
                          : studentSummary.levelProgress.currentLevel.nameEn
                        : data.teachers.length}
                    </div>
                  </div>
                </div>

                {/* 2. Coins */}
                <div className="rounded-2xl bg-white dark:bg-[#344C70] border border-[#253653]/15 dark:border-white/10 p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3.5 shadow-md">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#F2C66D]/20 border border-[#F2C66D]/40 flex items-center justify-center shrink-0">
                    <Coins className="w-4 h-4 sm:w-5 sm:h-5 text-[#F2C66D]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-300 leading-tight">
                      {isStudent ? t.dashboard.myCoins : t.stats.coins}
                    </div>
                    <div className="text-lg sm:text-xl font-extrabold text-[#D69E2E] dark:text-[#F2C66D] mt-0.5">
                      <AnimatedCounter
                        value={isStudent && studentSummary ? studentSummary.profile.coins : data.stats.totalCoins}
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Points */}
                <div className="rounded-2xl bg-white dark:bg-[#344C70] border border-[#253653]/15 dark:border-white/10 p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3.5 shadow-md">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#65C9AE]/20 border border-[#65C9AE]/40 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-[#65C9AE]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-300 leading-tight">
                      {isStudent ? t.dashboard.myPoints : t.dashboard.classAverage}
                    </div>
                    <div className="text-lg sm:text-xl font-extrabold text-[#2E9E83] dark:text-[#65C9AE] mt-0.5">
                      <AnimatedCounter
                        value={isStudent && studentSummary ? studentSummary.profile.points : data.stats.totalPoints}
                      />
                    </div>
                  </div>
                </div>

                {/* 4. Class Rank / Registered Students */}
                <div className="rounded-2xl bg-white dark:bg-[#344C70] border border-[#253653]/15 dark:border-white/10 p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3.5 shadow-md">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#253653]/10 dark:bg-[#253653] border border-white/15 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 sm:w-5 sm:h-5 text-[#65C9AE]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-300 leading-tight">
                      {isStudent ? t.dashboard.classRank : t.stats.students}
                    </div>
                    <div className="text-lg sm:text-xl font-extrabold text-[#1B2942] dark:text-white tabular-nums font-mono mt-0.5">
                      {isStudent && studentSummary
                        ? `#${studentSummary.classroomRank ?? '—'}`
                        : data.stats.studentCount}
                    </div>
                  </div>
                </div>

                {/* 5. Overall Rank / Active Challenges */}
                <div className="col-span-2 sm:col-span-1 rounded-2xl bg-white dark:bg-[#344C70] border border-[#253653]/15 dark:border-white/10 p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3.5 shadow-md">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#F2C66D]/20 border border-[#F2C66D]/40 flex items-center justify-center shrink-0">
                    <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-[#F2C66D]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-300 leading-tight">
                      {isStudent ? t.dashboard.overallRank : t.dashboard.activeChallengesCount}
                    </div>
                    <div className="text-lg sm:text-xl font-extrabold text-[#D69E2E] dark:text-[#F2C66D] tabular-nums font-mono mt-0.5">
                      {isStudent && studentSummary
                        ? `#${studentSummary.overallRank ?? '—'}`
                        : data.challenges.length}
                    </div>
                  </div>
                </div>
              </section>

              {/* Middle 2-Column Section: Top 3 Students + Class Statistics */}
              <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* Top 3 Students Card */}
                <div className="xl:col-span-6 rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-5 sm:p-6 shadow-lg flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-[#F2C66D]" />
                      <h2 className="text-lg font-extrabold text-[#1B2942] dark:text-white">
                        {t.classrooms.topThree}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => goSection('leaderboards')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-[#344C70] text-xs font-bold text-[#1B2942] dark:text-white hover:bg-[#65C9AE] hover:text-[#1B2942] transition-colors cursor-pointer"
                    >
                      <span>{t.dashboard.viewAll}</span>
                      <ArrowIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <PodiumTopThree students={data.topThree} />
                </div>

                {/* Classroom Statistics (Donut + Points Progression Area Chart) */}
                <div className="xl:col-span-6 rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-5 sm:p-6 shadow-lg space-y-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="w-5 h-5 text-[#65C9AE]" />
                      <h2 className="text-lg font-extrabold text-[#1B2942] dark:text-white">
                        {t.dashboard.classStats}
                      </h2>
                    </div>

                    <div className="relative">
                      <select
                        value={range}
                        onChange={(e) => setRange(e.target.value === 'month' ? 'month' : 'week')}
                        aria-label="Analytics Time Range"
                        className="appearance-none ps-3 pe-8 py-1.5 rounded-full bg-slate-100 dark:bg-[#344C70] border border-[#253653]/10 dark:border-white/10 text-xs font-bold cursor-pointer"
                      >
                        <option value="week">{t.dashboard.thisWeek}</option>
                        <option value="month">{t.dashboard.thisMonth}</option>
                      </select>
                      <ChevronDown className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 end-2.5 pointer-events-none text-slate-400" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                    {/* Donut Chart + Legend */}
                    <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2942]/60 border border-[#253653]/10 dark:border-white/5 p-4 flex flex-col sm:flex-row md:flex-col items-center gap-4">
                      <div className="relative w-36 h-36 shrink-0" dir="ltr">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={donutData}
                              dataKey="value"
                              nameKey={lang === 'ar' ? 'labelAr' : 'labelEn'}
                              cx="50%"
                              cy="50%"
                              innerRadius={44}
                              outerRadius={62}
                              paddingAngle={totalCat > 0 ? 4 : 0}
                              stroke="none"
                            >
                              {donutData.map((entry, idx) => (
                                <Cell key={idx} fill={entry.color} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
                          <span className="text-xl font-extrabold tabular-nums font-mono text-[#1B2942] dark:text-white">
                            {data.analytics.engagementRate}%
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-300 px-2 leading-tight">
                            {t.dashboard.participationRate}
                          </span>
                        </div>
                      </div>

                      <div className="w-full space-y-2 text-xs">
                        {data.analytics.categoryBreakdown.map((cat) => (
                          <div key={cat.key} className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-semibold">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: cat.color }}
                              />
                              <span>{lang === 'ar' ? cat.labelAr : cat.labelEn}</span>
                            </span>
                            <span className="font-extrabold tabular-nums font-mono text-[#1B2942] dark:text-white">
                              {cat.percent}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Points Progression Area Chart */}
                    <div className="rounded-2xl bg-slate-50 dark:bg-[#1B2942]/60 border border-[#253653]/10 dark:border-white/5 p-4 space-y-3">
                      <div className="text-xs font-extrabold text-[#1B2942] dark:text-white text-center">
                        {t.dashboard.pointsProgression}
                      </div>
                      <div className="h-44 w-full" dir="ltr">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={data.analytics.pointsProgression}>
                            <defs>
                              <linearGradient id="ccMintGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#65C9AE" stopOpacity={0.5} />
                                <stop offset="95%" stopColor="#65C9AE" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} />
                            <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 10 }} axisLine={false} tickLine={false} width={34} />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#1B2942',
                                borderColor: 'rgba(255,255,255,0.12)',
                                borderRadius: '12px',
                                color: '#FFFFFF',
                                fontSize: '12px',
                              }}
                            />
                            <Area
                              type="monotone"
                              dataKey="points"
                              stroke="#65C9AE"
                              strokeWidth={3}
                              fill="url(#ccMintGrad)"
                              dot={{ r: 3.5, fill: '#65C9AE', stroke: '#253653', strokeWidth: 1.5 }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Bottom 2-Column Section: Recent Activities + Quick Links */}
              <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* Recent Activities Card */}
                <div className="xl:col-span-6 rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-5 sm:p-6 shadow-lg space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-[#65C9AE]" />
                      <h2 className="text-lg font-extrabold text-[#1B2942] dark:text-white">
                        {t.dashboard.recentActivities}
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => goSection('reports')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-[#344C70] text-xs font-bold text-[#1B2942] dark:text-white hover:bg-[#65C9AE] hover:text-[#1B2942] transition-colors cursor-pointer"
                    >
                      <span>{t.dashboard.viewAll}</span>
                      <ArrowIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {data.analytics.recentFeed.length === 0 ? (
                    <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-300">
                      {t.common.noData}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {data.analytics.recentFeed.slice(0, 4).map((item, i) => {
                        const isPoints = item.kind === 'points';
                        const isCoins = item.kind === 'coins';
                        const isAch = item.kind === 'achievement';

                        const iconBg = isPoints
                          ? 'bg-[#65C9AE]/20 text-[#65C9AE]'
                          : isCoins
                            ? 'bg-[#F2C66D]/20 text-[#F2C66D]'
                            : isAch
                              ? 'bg-[#8B83D9]/20 text-[#8B83D9]'
                              : 'bg-[#F18B91]/20 text-[#F18B91]';

                        let title = '';
                        if (isPoints) {
                          title =
                            lang === 'ar'
                              ? `${item.studentName}: ${item.amount >= 0 ? `+${item.amount}` : item.amount} نقطة — ${item.reason}`
                              : `${item.studentName}: ${item.amount >= 0 ? `+${item.amount}` : item.amount} pts — ${item.reason}`;
                        } else if (isCoins) {
                          title =
                            lang === 'ar'
                              ? `${item.studentName}: +${item.amount} عملة ذهبية — ${item.reason}`
                              : `${item.studentName}: +${item.amount} coins — ${item.reason}`;
                        } else if (isAch) {
                          title =
                            lang === 'ar'
                              ? `${item.studentName}: حصل على وسام "${item.nameAr}"`
                              : `${item.studentName}: unlocked "${item.nameEn}"`;
                        } else {
                          title = lang === 'ar' ? item.titleAr : item.titleEn;
                        }

                        return (
                          <div
                            key={`${item.kind}-${item.id}-${i}`}
                            className="p-3 rounded-2xl bg-slate-50 dark:bg-[#344C70]/70 border border-[#253653]/10 dark:border-white/5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${iconBg}`}>
                                {isPoints ? (
                                  <Star className="w-4 h-4" />
                                ) : isCoins ? (
                                  <Coins className="w-4 h-4" />
                                ) : isAch ? (
                                  <Award className="w-4 h-4" />
                                ) : (
                                  <Sparkles className="w-4 h-4" />
                                )}
                              </div>
                              <span className="text-xs sm:text-sm font-semibold text-[#1B2942] dark:text-white truncate">
                                {title}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                              {String(item.createdAt).slice(0, 10)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 5 Quick Access Cards matching reference image */}
                <div className="xl:col-span-6 rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-5 sm:p-6 shadow-lg flex flex-col justify-between space-y-4">
                  <div className="flex items-center gap-2">
                    <Rocket className="w-5 h-5 text-[#F2C66D]" />
                    <h2 className="text-lg font-extrabold text-[#1B2942] dark:text-white">
                      {t.dashboard.quickLinks}
                    </h2>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <button
                      type="button"
                      onClick={() => goSection('leaderboards')}
                      className="group rounded-2xl bg-gradient-to-b from-[#8B83D9] to-[#6D64BE] text-white p-4 flex flex-col items-center justify-center gap-2.5 shadow-lg hover:-translate-y-1 transition-transform cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
                        <Trophy className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-extrabold text-center">{t.dashboard.sidebar.leaderboards}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => goSection('achievements')}
                      className="group rounded-2xl bg-gradient-to-b from-[#65C9AE] to-[#43A78C] text-[#1B2942] p-4 flex flex-col items-center justify-center gap-2.5 shadow-lg hover:-translate-y-1 transition-transform cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#1B2942]/15 flex items-center justify-center">
                        <Award className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-extrabold text-center">{t.dashboard.sidebar.achievements}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => goSection('challenges')}
                      className="group rounded-2xl bg-gradient-to-b from-[#344C70] to-[#253653] border border-[#65C9AE]/40 text-white p-4 flex flex-col items-center justify-center gap-2.5 shadow-lg hover:-translate-y-1 transition-transform cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#65C9AE]/20 text-[#65C9AE] flex items-center justify-center">
                        <Flag className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-extrabold text-center">{t.dashboard.sidebar.challenges}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => goSection('teams')}
                      className="group rounded-2xl bg-gradient-to-b from-[#F2C66D] to-[#D9A748] text-[#1B2942] p-4 flex flex-col items-center justify-center gap-2.5 shadow-lg hover:-translate-y-1 transition-transform cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#1B2942]/15 flex items-center justify-center">
                        <Users className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-extrabold text-center">{t.dashboard.sidebar.teams}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => goSection('reports')}
                      className="col-span-2 sm:col-span-1 group rounded-2xl bg-gradient-to-b from-[#F18B91] to-[#D2666E] text-[#1B2942] p-4 flex flex-col items-center justify-center gap-2.5 shadow-lg hover:-translate-y-1 transition-transform cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#1B2942]/15 flex items-center justify-center">
                        <BarChart3 className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-extrabold text-center">{t.dashboard.sidebar.reports}</span>
                    </button>
                  </div>
                </div>
              </section>
            </motion.div>
          )}

          {/* ======================== SECTION: PROFILE ======================== */}
          {activeSection === 'profile' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              {isStudent && studentSummary ? (
                <>
                  <div className="rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-6 sm:p-8 shadow-lg">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <AvatarBadge
                          name={studentSummary.profile.fullName}
                          seed={studentSummary.profile.avatarSeed}
                          size="lg"
                        />
                        <div>
                          <h1 className="text-2xl font-extrabold">{studentSummary.profile.fullName}</h1>
                          <p className="text-sm text-slate-500 dark:text-slate-300 mt-0.5">
                            {lang === 'ar' ? cls.nameAr : cls.name}
                            {studentSummary.profile.positionNameEn && (
                              <>
                                {' · '}
                                {lang === 'ar'
                                  ? studentSummary.profile.positionNameAr
                                  : studentSummary.profile.positionNameEn}
                              </>
                            )}
                          </p>
                          {studentSummary.profile.bio && (
                            <p className="text-xs text-slate-500 dark:text-slate-300 mt-1">{studentSummary.profile.bio}</p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingProfile((v) => !v)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] text-xs font-extrabold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{t.student.editProfile}</span>
                      </button>
                    </div>

                    {editingProfile && (
                      <form
                        onSubmit={handleSaveProfile}
                        className="mt-6 pt-6 border-t border-[#253653]/10 dark:border-white/10 grid grid-cols-1 md:grid-cols-3 gap-4"
                      >
                        <input
                          type="text"
                          required
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder={t.auth.fullName}
                          className="px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm"
                        />
                        <input
                          type="text"
                          value={editBio}
                          onChange={(e) => setEditBio(e.target.value)}
                          placeholder={t.student.bio}
                          className="px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm"
                        />
                        <div className="flex gap-2">
                          <select
                            value={editSeed}
                            onChange={(e) => setEditSeed(e.target.value)}
                            className="flex-1 px-3 py-2 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm"
                          >
                            <option value="mint">Mint</option>
                            <option value="purple">Violet</option>
                            <option value="gold">Gold</option>
                            <option value="rose">Coral</option>
                            <option value="blue">Navy</option>
                          </select>
                          <button
                            type="submit"
                            className="px-4 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] text-xs font-extrabold cursor-pointer"
                          >
                            {t.student.saveProfile}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  <LevelProgressCard
                    points={studentSummary.profile.points}
                    progress={studentSummary.levelProgress}
                  />

                  <div className="rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 overflow-hidden shadow-lg">
                    <div className="p-5 border-b border-[#253653]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-lg font-extrabold">
                        {historyTab === 'points' ? t.student.pointsHistory : t.student.coinsHistory}
                      </h2>
                      <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#1B2942]">
                        <button
                          type="button"
                          onClick={() => setHistoryTab('points')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            historyTab === 'points' ? 'bg-[#65C9AE] text-[#1B2942]' : 'text-slate-400'
                          }`}
                        >
                          {t.student.pointsHistory}
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryTab('coins')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            historyTab === 'coins' ? 'bg-[#F2C66D] text-[#1B2942]' : 'text-slate-400'
                          }`}
                        >
                          {t.student.coinsHistory}
                        </button>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-[#253653]/10 dark:border-white/10 text-xs text-slate-400">
                            <th className="py-3 px-4 text-start">{t.leaderboard.points}</th>
                            <th className="py-3 px-4 text-start">{t.teacher.reason}</th>
                            <th className="py-3 px-4 text-start">{t.common.teacher}</th>
                            <th className="py-3 px-4 text-end">{t.common.newBalance}</th>
                            <th className="py-3 px-4 text-end">{t.common.date}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#253653]/10 dark:divide-white/5">
                          {(historyTab === 'points'
                            ? studentSummary.pointsHistory
                            : studentSummary.coinsHistory
                          ).map((tx: any) => (
                            <tr key={tx.id}>
                              <td
                                className={`py-3 px-4 font-extrabold tabular-nums font-mono ${
                                  tx.amount >= 0 ? 'text-[#65C9AE]' : 'text-[#F18B91]'
                                }`}
                              >
                                {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                              </td>
                              <td className="py-3 px-4">{tx.reason}</td>
                              <td className="py-3 px-4 text-slate-400">{tx.teacherName}</td>
                              <td className="py-3 px-4 text-end font-mono font-bold">{tx.newBalance}</td>
                              <td className="py-3 px-4 text-end font-mono text-xs text-slate-400">
                                {String(tx.createdAt).slice(0, 16)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-6 space-y-5 shadow-lg">
                  <div className="flex items-center gap-4">
                    <AvatarBadge name={user?.fullName || ''} seed={user?.avatarSeed} size="lg" />
                    <div>
                      <h1 className="text-2xl font-extrabold">{user?.fullName}</h1>
                      <p className="text-sm text-slate-400">{user?.email} · {user?.role}</p>
                    </div>
                  </div>
                  <div className="pt-4 border-t border-white/10 space-y-3">
                    <h2 className="text-base font-extrabold">{t.dashboard.classTeachers}</h2>
                    {data.teachers.length === 0 ? (
                      <p className="text-sm text-slate-400">{t.common.noData}</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {data.teachers.map((tc) => (
                          <div key={tc.id} className="p-4 rounded-2xl bg-[#344C70]/40 border border-white/10 flex items-center gap-3">
                            <AvatarBadge name={tc.fullName} seed={tc.avatarSeed} size="md" />
                            <div>
                              <div className="font-bold text-sm">{tc.fullName}</div>
                              <div className="text-xs text-[#65C9AE]">{tc.specialization}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* ======================== SECTION: LEADERBOARDS ======================== */}
          {activeSection === 'leaderboards' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <h1 className="text-2xl font-extrabold">{t.classrooms.fullLeaderboard}</h1>
                <span className="text-xs font-bold text-[#65C9AE]">
                  {lang === 'ar' ? cls.nameAr : cls.name}
                </span>
              </div>
              <PodiumTopThree students={data.topThree} />
              <LeaderboardTable students={data.leaderboard} />
            </motion.div>
          )}

          {/* ======================== SECTION: ACHIEVEMENTS ======================== */}
          {activeSection === 'achievements' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <h1 className="text-2xl font-extrabold">{t.dashboard.sidebar.achievements}</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {data.achievements.map((ach) => {
                  const earnedByMe = studentSummary?.earnedAchievements.some(
                    (e) => e.achievementId === ach.id || e.key === ach.key,
                  );
                  return (
                    <div
                      key={ach.id}
                      className={`rounded-2xl border p-5 space-y-2 shadow-md ${
                        earnedByMe
                          ? 'bg-[#344C70] border-[#F2C66D]/60 text-white'
                          : 'bg-white dark:bg-[#253653] border-[#253653]/15 dark:border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-[#F2C66D]/20 flex items-center justify-center text-[#F2C66D]">
                          <Medal className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-mono font-bold text-[#65C9AE]">
                          {ach.earnedCount} {t.stats.students}
                        </span>
                      </div>
                      <h2 className="font-extrabold text-base pt-1">
                        {lang === 'ar' ? ach.nameAr : ach.nameEn}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-300">
                        {lang === 'ar' ? ach.descriptionAr : ach.descriptionEn}
                      </p>
                      {earnedByMe && (
                        <div className="text-xs font-extrabold text-[#F2C66D] pt-1">
                          ✓ {lang === 'ar' ? 'مكتسب' : 'Unlocked'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* ======================== SECTION: CHALLENGES ======================== */}
          {activeSection === 'challenges' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <h1 className="text-2xl font-extrabold">{t.classrooms.challenges}</h1>
              {data.challenges.length === 0 ? (
                <div className="rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-8 text-center text-sm text-slate-400">
                  {t.common.noData}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.challenges.map((ch) => (
                    <div
                      key={ch.id}
                      className="rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-6 flex flex-col justify-between gap-4 shadow-lg"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-3">
                          <h2 className="text-lg font-extrabold">{lang === 'ar' ? ch.titleAr : ch.titleEn}</h2>
                          <span className="text-xs font-mono font-bold text-[#F2C66D]">
                            +{ch.rewardPoints} pts · +{ch.rewardCoins} coins
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                          {lang === 'ar' ? ch.descriptionAr : ch.descriptionEn}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                        <span className="text-slate-400 font-mono">
                          {ch.participantsCount} {t.student.joined} · {ch.completedCount} {t.student.completed}
                        </span>
                        {isStudent &&
                          (ch.participationStatus === 'completed' ? (
                            <span className="font-extrabold text-[#65C9AE]">{t.student.completed}</span>
                          ) : ch.participationStatus === 'joined' ? (
                            <span className="font-extrabold text-[#8B83D9]">{t.student.joined}</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleJoinChallenge(ch.id)}
                              className="px-4 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] font-extrabold cursor-pointer"
                            >
                              {t.student.joinChallenge}
                            </button>
                          ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* ======================== SECTION: TEAMS & POSITIONS ======================== */}
          {activeSection === 'teams' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Leadership Positions */}
                <div className="rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-6 space-y-4 shadow-lg">
                  <div className="flex items-center gap-2">
                    <Shield className="w-5 h-5 text-[#65C9AE]" />
                    <h2 className="text-lg font-extrabold">{t.classrooms.positions}</h2>
                  </div>
                  <div className="divide-y divide-white/10">
                    {data.positions.map((pos) => (
                      <div key={pos.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <div className="font-bold text-sm">{lang === 'ar' ? pos.nameAr : pos.nameEn}</div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {lang === 'ar' ? pos.descriptionAr : pos.descriptionEn}
                          </div>
                        </div>
                        <span className="text-xs font-extrabold text-[#65C9AE]">
                          {pos.studentName || t.classrooms.unassigned}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Reporter Committees */}
                <div className="rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-6 space-y-4 shadow-lg">
                  <div className="flex items-center gap-2">
                    <Users className="w-5 h-5 text-[#F2C66D]" />
                    <h2 className="text-lg font-extrabold">{t.classrooms.committees}</h2>
                  </div>
                  <div className="space-y-3">
                    {data.committees.map((cm) => (
                      <div
                        key={cm.id}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-[#344C70]/60 border border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-sm">{lang === 'ar' ? cm.nameAr : cm.nameEn}</span>
                          <span className="text-xs font-mono font-bold text-[#F2C66D]">
                            {cm.memberCount} {t.classrooms.members}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-300">
                          {lang === 'ar' ? cm.responsibilitiesAr : cm.responsibilitiesEn}
                        </p>
                        {cm.members.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {cm.members.map((m) => (
                              <span
                                key={m.id}
                                className="px-2.5 py-1 rounded-lg bg-[#1B2942] text-white text-xs font-semibold"
                              >
                                {m.fullName}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {isStudent && (
                <div className="rounded-3xl bg-white dark:bg-[#253653] border border-[#253653]/15 dark:border-white/10 p-6 space-y-4 shadow-lg">
                  <h2 className="text-lg font-extrabold">{t.student.requestPosition}</h2>
                  <form onSubmit={handlePositionRequest} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <select
                      value={posKey}
                      onChange={(e) => setPosKey(e.target.value)}
                      className="px-3.5 py-2.5 rounded-xl border border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                    >
                      {data.positions.map((pos) => (
                        <option key={pos.id} value={pos.key}>
                          {lang === 'ar' ? pos.nameAr : pos.nameEn}
                        </option>
                      ))}
                    </select>

                    {posKey === 'reporter' && (
                      <select
                        value={commKey}
                        onChange={(e) => setCommKey(e.target.value)}
                        className="px-3.5 py-2.5 rounded-xl border border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                      >
                        {data.committees.map((cm) => (
                          <option key={cm.id} value={cm.key}>
                            {lang === 'ar' ? cm.nameAr : cm.nameEn}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-[#65C9AE] text-[#1B2942] text-sm font-extrabold cursor-pointer"
                    >
                      {t.student.submitRequest}
                    </button>
                  </form>
                </div>
              )}
            </motion.div>
          )}

          {/* ======================== SECTION: NOTIFICATIONS ======================== */}
          {activeSection === 'notifications' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h1 className="text-2xl font-extrabold">
                  {t.dashboard.sidebar.notifications} ({data.unreadCount})
                </h1>
                {data.unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] text-xs font-extrabold cursor-pointer"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>{t.student.markAllRead}</span>
                  </button>
                )}
              </div>

              {data.notifications.length === 0 ? (
                <div className="rounded-3xl bg-white dark:bg-[#253653] border border-white/10 p-8 text-center text-sm text-slate-400">
                  {t.student.noNotifications}
                </div>
              ) : (
                <div className="space-y-3">
                  {data.notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-2xl border p-4 flex items-start justify-between gap-4 ${
                        n.isRead === 0
                          ? 'bg-[#344C70] border-[#65C9AE]/60 text-white'
                          : 'bg-white dark:bg-[#253653] border-white/10'
                      }`}
                    >
                      <div>
                        <div className="font-extrabold text-sm">{lang === 'ar' ? n.titleAr : n.titleEn}</div>
                        <div className="text-xs text-slate-300 mt-1">{lang === 'ar' ? n.messageAr : n.messageEn}</div>
                      </div>
                      {n.isRead === 0 && (
                        <button
                          type="button"
                          onClick={() => handleMarkNotificationRead(n.id)}
                          className="text-xs font-bold text-[#65C9AE] shrink-0 cursor-pointer"
                        >
                          {t.student.markRead}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* ======================== SECTION: REPORTS ======================== */}
          {activeSection === 'reports' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-extrabold">{t.dashboard.sidebar.reports}</h1>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] text-xs font-extrabold cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t.dashboard.downloadReport}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-white dark:bg-[#344C70] text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>{t.dashboard.printReport}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl bg-white dark:bg-[#344C70] border border-white/10 p-5">
                  <div className="text-xs text-slate-400">{t.stats.students}</div>
                  <div className="text-2xl font-extrabold mt-1">{data.stats.studentCount}</div>
                </div>
                <div className="rounded-2xl bg-white dark:bg-[#344C70] border border-white/10 p-5">
                  <div className="text-xs text-slate-400">{t.stats.points}</div>
                  <div className="text-2xl font-extrabold text-[#65C9AE] mt-1">{data.stats.totalPoints}</div>
                </div>
                <div className="rounded-2xl bg-white dark:bg-[#344C70] border border-white/10 p-5">
                  <div className="text-xs text-slate-400">{t.stats.coins}</div>
                  <div className="text-2xl font-extrabold text-[#F2C66D] mt-1">{data.stats.totalCoins}</div>
                </div>
                <div className="rounded-2xl bg-white dark:bg-[#344C70] border border-white/10 p-5">
                  <div className="text-xs text-slate-400">{t.dashboard.participationRate}</div>
                  <div className="text-2xl font-extrabold text-[#8B83D9] mt-1">{data.stats.engagementRate}%</div>
                </div>
              </div>

              {reportsData?.committeeStats && (
                <div className="rounded-3xl bg-white dark:bg-[#253653] border border-white/10 p-6 space-y-4">
                  <h2 className="text-lg font-extrabold">{t.classrooms.committees}</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {reportsData.committeeStats.map((cm: any) => (
                      <div key={cm.key} className="p-4 rounded-2xl bg-[#344C70]/50 border border-white/10">
                        <div className="font-bold text-sm">{lang === 'ar' ? cm.nameAr : cm.nameEn}</div>
                        <div className="text-xs text-slate-300 mt-1">
                          {cm.membersCount} {t.classrooms.members} · {cm.totalPoints} pts
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <LeaderboardTable students={data.leaderboard} />
            </motion.div>
          )}

          {/* ======================== SECTION: SETTINGS ======================== */}
          {activeSection === 'settings' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl space-y-6">
              <h1 className="text-2xl font-extrabold">{t.dashboard.sidebar.settings}</h1>

              <div className="rounded-3xl bg-white dark:bg-[#253653] border border-white/10 p-6 space-y-4 shadow-lg">
                <div className="flex items-center justify-between py-2 border-b border-white/10">
                  <span className="font-bold text-sm">{t.dashboard.languageSetting}</span>
                  <button
                    type="button"
                    onClick={toggleLang}
                    className="px-4 py-2 rounded-xl bg-[#344C70] text-white text-xs font-bold cursor-pointer"
                  >
                    {lang === 'ar' ? 'English' : 'العربية'}
                  </button>
                </div>

                <div className="flex items-center justify-between py-2 border-b border-white/10">
                  <span className="font-bold text-sm">{t.dashboard.themeSetting}</span>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="px-4 py-2 rounded-xl bg-[#344C70] text-white text-xs font-bold cursor-pointer"
                  >
                    {theme === 'dark' ? 'Dark Navy' : 'Light'}
                  </button>
                </div>

                <div className="flex items-center justify-between py-2">
                  <span className="font-bold text-sm">{t.dashboard.switchClassroom}</span>
                  <Link
                    to="/classes"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] text-xs font-extrabold"
                  >
                    <Grid2x2 className="w-3.5 h-3.5" />
                    <span>{t.nav.classes}</span>
                  </Link>
                </div>
              </div>

              <form
                onSubmit={handleChangePassword}
                className="rounded-3xl bg-white dark:bg-[#253653] border border-white/10 p-6 space-y-4 shadow-lg"
              >
                <h2 className="text-base font-extrabold">{t.dashboard.passwordSetting}</h2>
                <input
                  type="password"
                  required
                  value={curPwd}
                  onChange={(e) => setCurPwd(e.target.value)}
                  placeholder={t.auth.currentPassword}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    placeholder={t.auth.newPassword}
                    className="px-3.5 py-2.5 rounded-xl border border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confPwd}
                    onChange={(e) => setConfPwd(e.target.value)}
                    placeholder={t.auth.confirmPassword}
                    className="px-3.5 py-2.5 rounded-xl border border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#65C9AE] text-[#1B2942] text-xs font-extrabold cursor-pointer"
                >
                  {t.auth.savePassword}
                </button>
              </form>
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
}
