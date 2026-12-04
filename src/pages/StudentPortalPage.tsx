import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Award,
  Bell,
  CheckCheck,
  Coins,
  Edit3,
  History,
  Medal,
  Shield,
  Trophy,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ApiError, apiFetch } from '../services/api';
import {
  AvatarBadge,
  LevelProgressCard,
} from '../components/GamificationUI';

export function StudentPortalPage() {
  const { lang, t, user, pushToast, refreshUser, celebrate } = useApp();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [historyTab, setHistoryTab] = useState<'points' | 'coins'>('points');

  // Edit profile form
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarSeed, setAvatarSeed] = useState('mint');

  // Position request form
  const [posKey, setPosKey] = useState('class_monitor');
  const [commKey, setCommKey] = useState('scientific');
  const [positionsMeta, setPositionsMeta] = useState<{ positions: any[]; committees: any[] }>({
    positions: [],
    committees: [],
  });

  const loadDashboard = useCallback(async () => {
    try {
      const [dash, pos] = await Promise.all([
        apiFetch('/api/student/dashboard'),
        apiFetch<{ positions: any[]; committees: any[] }>('/api/positions'),
      ]);
      setData(dash);
      setPositionsMeta(pos);
      setFullName(dash.profile.fullName);
      setBio(dash.profile.bio || '');
      setAvatarSeed(dash.profile.avatarSeed || 'mint');
      if (dash.earnedAchievements?.length > 0) {
        const key = `cc_seen_badges_${dash.profile.id}`;
        const prevCount = Number(sessionStorage.getItem(key) || 0);
        if (dash.earnedAchievements.length > prevCount && prevCount > 0) {
          celebrate();
        }
        sessionStorage.setItem(key, String(dash.earnedAchievements.length));
      }
    } catch {
      // handled by auth guard
    } finally {
      setLoading(false);
    }
  }, [celebrate]);

  useEffect(() => {
    if (user?.role === 'student') {
      loadDashboard();
    } else {
      setLoading(false);
    }
  }, [user, loadDashboard]);

  if (!user || user.role !== 'student') {
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-8 text-center">
        <p className="font-bold text-slate-900 dark:text-white">
          {lang === 'ar' ? 'هذه الصفحة مخصصة لحسابات الطلاب فقط.' : 'This portal is for student accounts.'}
        </p>
        <Link
          to="/login"
          className="mt-4 inline-block px-5 py-2.5 rounded-xl bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-sm font-bold"
        >
          {t.nav.login}
        </Link>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-36 rounded-2xl bg-white dark:bg-[#253653] animate-pulse border border-slate-200 dark:border-white/10" />
        <div className="h-64 rounded-2xl bg-white dark:bg-[#253653] animate-pulse border border-slate-200 dark:border-white/10" />
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName, bio, avatarSeed }),
      });
      await refreshUser();
      await loadDashboard();
      setEditing(false);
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
      pushToast(
        'error',
        err instanceof ApiError ? (lang === 'ar' && err.errorAr ? err.errorAr : err.message) : t.common.error,
      );
    }
  };

  const handleJoinChallenge = async (challengeId: number) => {
    try {
      await apiFetch(`/api/student/challenges/${challengeId}/join`, { method: 'POST' });
      await loadDashboard();
      pushToast('success', t.common.success);
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : t.common.error);
    }
  };

  const handleMarkRead = async (id: number) => {
    await apiFetch(`/api/student/notifications/${id}/read`, { method: 'POST' });
    await loadDashboard();
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/student/notifications/read-all', { method: 'POST' });
    await loadDashboard();
  };

  const p = data.profile;
  const classroomName = lang === 'ar' ? p.classroomNameAr : p.classroomName;
  const posName = lang === 'ar' ? p.positionNameAr : p.positionNameEn;
  const commName = lang === 'ar' ? p.committeeNameAr : p.committeeNameEn;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
      {/* Student Profile Header */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 sm:p-8">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <AvatarBadge name={p.fullName} seed={p.avatarSeed} size="lg" />
            <div>
              <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{p.fullName}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
                <Link
                  to={`/classrooms/${p.classroomSlug}`}
                  className="font-bold text-[#253653] dark:text-[#65C9AE] hover:underline"
                >
                  {classroomName}
                </Link>
                {posName && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>
                      {posName}
                      {commName ? ` (${commName})` : ''}
                    </span>
                  </>
                )}
              </p>
              {p.bio && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">{p.bio}</p>}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-bold hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{t.student.editProfile}</span>
          </button>
        </div>

        {editing && (
          <form
            onSubmit={handleSaveProfile}
            className="mt-6 pt-6 border-t border-slate-200 dark:border-white/10 grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            <div>
              <label htmlFor="sp-name" className="block text-xs font-bold mb-1">
                {t.auth.fullName}
              </label>
              <input
                id="sp-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
              />
            </div>
            <div>
              <label htmlFor="sp-bio" className="block text-xs font-bold mb-1">
                {t.student.bio}
              </label>
              <input
                id="sp-bio"
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
              />
            </div>
            <div>
              <label htmlFor="sp-avatar" className="block text-xs font-bold mb-1">
                {t.student.avatarTheme}
              </label>
              <div className="flex gap-2">
                <select
                  id="sp-avatar"
                  value={avatarSeed}
                  onChange={(e) => setAvatarSeed(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                >
                  <option value="mint">Mint</option>
                  <option value="blue">Blue</option>
                  <option value="gold">Gold</option>
                  <option value="purple">Purple</option>
                  <option value="rose">Rose</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                >
                  {t.student.saveProfile}
                </button>
              </div>
            </div>
          </form>
        )}
      </section>

      {/* Rank & Balance Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-5">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {t.student.pointsBalance}
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#253653] dark:text-[#65C9AE] tabular-nums font-mono flex items-center gap-2">
            <Trophy className="w-5 h-5" />
            <span>{p.points}</span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-5">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {t.student.coinsBalance}
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#d49e35] dark:text-[#F2C66D] tabular-nums font-mono flex items-center gap-2">
            <Coins className="w-5 h-5" />
            <span>{p.coins}</span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-5">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {t.student.classroomRank}
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums font-mono">
            #{data.classroomRank ?? '—'}
            <span className="text-xs font-normal text-slate-400 ms-1.5">
              {t.common.of} {data.classroomTotal}
            </span>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-5">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {t.student.overallRank}
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums font-mono">
            #{data.overallRank ?? '—'}
            <span className="text-xs font-normal text-slate-400 ms-1.5">
              {t.common.of} {data.overallTotal}
            </span>
          </div>
        </div>
      </section>

      {/* Level Progress */}
      <LevelProgressCard points={p.points} progress={data.levelProgress} />

      {/* Main Grid: Achievements, Notifications, Challenges, Positions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Earned Achievements */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#F2C66D]" />
            <h2 className="text-lg font-extrabold">{t.student.earnedBadges}</h2>
          </div>
          {data.earnedAchievements.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.student.noBadges}</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.earnedAchievements.map((ach: any) => (
                <div
                  key={ach.id}
                  className="p-3.5 rounded-xl border border-[#F2C66D]/30 bg-[#F2C66D]/10 dark:bg-[#1B2942] flex items-start gap-3"
                >
                  <Medal className="w-5 h-5 text-[#F2C66D] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-sm">{lang === 'ar' ? ach.nameAr : ach.nameEn}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {lang === 'ar' ? ach.descriptionAr : ach.descriptionEn}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Notifications Center */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#8B83D9]" />
              <h2 className="text-lg font-extrabold">
                {t.student.notifications} ({data.unreadCount})
              </h2>
            </div>
            {data.unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#253653] dark:text-[#65C9AE] hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{t.student.markAllRead}</span>
              </button>
            )}
          </div>

          {data.notifications.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.student.noNotifications}</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pe-1">
              {data.notifications.map((n: any) => (
                <div
                  key={n.id}
                  className={`p-3 rounded-xl border text-sm flex items-start justify-between gap-3 ${
                    n.isRead === 0
                      ? 'border-[#65C9AE]/40 bg-[#65C9AE]/10'
                      : 'border-slate-100 dark:border-white/5 bg-slate-50 dark:bg-[#1B2942]'
                  }`}
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {lang === 'ar' ? n.titleAr : n.titleEn}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {lang === 'ar' ? n.messageAr : n.messageEn}
                    </div>
                  </div>
                  {n.isRead === 0 && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      className="text-[11px] font-bold text-[#253653] dark:text-[#65C9AE] shrink-0 cursor-pointer"
                    >
                      {t.student.markRead}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Active Challenges */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#65C9AE]" />
            <h2 className="text-lg font-extrabold">{t.classrooms.challenges}</h2>
          </div>
          {data.challenges.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.common.noData}</p>
          ) : (
            <div className="space-y-3">
              {data.challenges.map((ch: any) => (
                <div
                  key={ch.id}
                  className="p-4 rounded-xl border border-slate-100 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-sm">{lang === 'ar' ? ch.titleAr : ch.titleEn}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      +{ch.rewardPoints} pts · +{ch.rewardCoins} coins
                    </div>
                  </div>
                  {ch.participationStatus === 'completed' ? (
                    <span className="text-xs font-bold text-[#253653] dark:text-[#65C9AE]">
                      {t.student.completed}
                    </span>
                  ) : ch.participationStatus === 'joined' ? (
                    <span className="text-xs font-bold text-[#8B83D9]">
                      {t.student.joined}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleJoinChallenge(ch.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                    >
                      {t.student.joinChallenge}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Leadership Position Request */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#65C9AE]" />
            <h2 className="text-lg font-extrabold">{t.student.requestPosition}</h2>
          </div>
          <form onSubmit={handlePositionRequest} className="space-y-3">
            <select
              value={posKey}
              onChange={(e) => setPosKey(e.target.value)}
              aria-label={t.leaderboard.position}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
            >
              {positionsMeta.positions.map((pos) => (
                <option key={pos.id} value={pos.key}>
                  {lang === 'ar' ? pos.name_ar : pos.name_en}
                </option>
              ))}
            </select>

            {posKey === 'reporter' && (
              <select
                value={commKey}
                onChange={(e) => setCommKey(e.target.value)}
                aria-label={t.auth.committee}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
              >
                {positionsMeta.committees.map((cm) => (
                  <option key={cm.id} value={cm.key}>
                    {lang === 'ar' ? cm.name_ar : cm.name_en}
                  </option>
                ))}
              </select>
            )}

            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
            >
              {t.student.submitRequest}
            </button>
          </form>

          {data.positionRequests?.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2 text-xs">
              {data.positionRequests.slice(0, 3).map((pr: any) => (
                <div key={pr.id} className="flex items-center justify-between">
                  <span>
                    {lang === 'ar' ? pr.positionNameAr : pr.positionNameEn}
                    {pr.committeeNameEn ? ` · ${lang === 'ar' ? pr.committeeNameAr : pr.committeeNameEn}` : ''}
                  </span>
                  <span className="font-bold">
                    {pr.status === 'approved'
                      ? t.student.approved
                      : pr.status === 'rejected'
                        ? t.student.rejected
                        : t.student.pending}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Points & Coins History */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-[#65C9AE]" />
            <h2 className="text-lg font-extrabold">
              {historyTab === 'points' ? t.student.pointsHistory : t.student.coinsHistory}
            </h2>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#1B2942]">
            <button
              type="button"
              onClick={() => setHistoryTab('points')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                historyTab === 'points'
                  ? 'bg-white dark:bg-[#253653] text-[#253653] dark:text-[#65C9AE]'
                  : 'text-slate-500'
              }`}
            >
              {t.student.pointsHistory}
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('coins')}
              className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                historyTab === 'coins'
                  ? 'bg-white dark:bg-[#253653] text-[#d49e35] dark:text-[#F2C66D]'
                  : 'text-slate-500'
              }`}
            >
              {t.student.coinsHistory}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 text-start">{t.leaderboard.points}</th>
                <th className="py-3 px-4 text-start">{t.teacher.reason}</th>
                <th className="py-3 px-4 text-start">{t.common.teacher}</th>
                <th className="py-3 px-4 text-end">{t.common.prevBalance}</th>
                <th className="py-3 px-4 text-end">{t.common.newBalance}</th>
                <th className="py-3 px-4 text-end">{t.common.date}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {(historyTab === 'points' ? data.pointsHistory : data.coinsHistory).length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                (historyTab === 'points' ? data.pointsHistory : data.coinsHistory).map((tx: any) => (
                  <tr key={tx.id}>
                    <td
                      className={`py-3 px-4 font-bold tabular-nums font-mono ${
                        tx.amount >= 0 ? 'text-[#65C9AE]' : 'text-[#F18B91]'
                      }`}
                    >
                      {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                    </td>
                    <td className="py-3 px-4">{tx.reason}</td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{tx.teacherName}</td>
                    <td className="py-3 px-4 text-end tabular-nums font-mono text-slate-500">
                      {tx.previousBalance}
                    </td>
                    <td className="py-3 px-4 text-end tabular-nums font-mono font-bold">
                      {tx.newBalance}
                    </td>
                    <td className="py-3 px-4 text-end tabular-nums font-mono text-xs text-slate-400">
                      {String(tx.createdAt).slice(0, 16)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </motion.div>
  );
}
