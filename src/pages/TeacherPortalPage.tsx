import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Calendar,
  Check,
  Clock,
  Coins,
  Minus,
  Plus,
  Search,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ApiError, apiFetch } from '../services/api';
import { POINT_CATEGORIES } from '../shared/gamification';
import {
  AvatarBadge,
  ConfirmModal,
  CurrencyPair,
} from '../components/GamificationUI';

export function TeacherPortalPage() {
  const { lang, t, user, pushToast } = useApp();
  const [dash, setDash] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Selected student for Points / Coins / Profile inspection
  const [activeStudent, setActiveStudent] = useState<any>(null);
  const [studentDetail, setStudentDetail] = useState<any>(null);

  // Transaction form + confirmation modal
  const [txMode, setTxMode] = useState<'add_points' | 'deduct_points' | 'award_coins'>('add_points');
  const [txAmount, setTxAmount] = useState('10');
  const [txCategory, setTxCategory] = useState('academic_excellence');
  const [txReason, setTxReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');

  // Activity & Challenge forms
  const [actClassroomId, setActClassroomId] = useState('');
  const [actTitle, setActTitle] = useState('');
  const [actDesc, setActDesc] = useState('');

  const [chTitle, setChTitle] = useState('');
  const [chClassroomId, setChClassroomId] = useState('');
  const [chPts, setChPts] = useState('25');
  const [chCoins, setChCoins] = useState('10');

  // Optional new classroom (if authorized)
  const [newClassName, setNewClassName] = useState('');
  const [newClassNameAr, setNewClassNameAr] = useState('');

  const loadData = useCallback(async () => {
    if (!user || (user.role !== 'teacher' && user.role !== 'admin') || user.status !== 'active') {
      setLoading(false);
      return;
    }
    try {
      const qs = new URLSearchParams();
      if (selectedClassroomId) qs.set('classroomId', selectedClassroomId);
      if (search.trim()) qs.set('search', search.trim());

      const [d, s] = await Promise.all([
        apiFetch('/api/teacher/dashboard'),
        apiFetch<{ items: any[] }>(`/api/teacher/students?${qs.toString()}`),
      ]);
      setDash(d);
      setStudents(s.items);
      if (d.assignedClassrooms?.length > 0) {
        const firstId = String(d.assignedClassrooms[0].id);
        if (!actClassroomId) setActClassroomId(firstId);
        if (!chClassroomId) setChClassroomId(firstId);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user, selectedClassroomId, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openStudentModal = async (student: any, initialMode: 'add_points' | 'deduct_points' | 'award_coins' = 'add_points') => {
    setActiveStudent(student);
    setTxMode(initialMode);
    setTxAmount('10');
    setTxReason('');
    setStudentDetail(null);
    try {
      const detail = await apiFetch(`/api/teacher/students/${student.id}`);
      setStudentDetail(detail);
    } catch {
      // ignore
    }
  };

  if (!user || (user.role !== 'teacher' && user.role !== 'admin')) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-8 text-center">
        <p className="font-bold">
          {lang === 'ar' ? 'هذه البوابة مخصصة للمعلمين المعتمدين.' : 'This portal is for authorized teachers.'}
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

  if (user.role === 'teacher' && user.status === 'pending') {
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-[#F2C66D]/40 bg-white dark:bg-[#253653] p-8 text-center">
        <Clock className="w-10 h-10 mx-auto text-[#F2C66D]" />
        <h1 className="mt-4 text-xl font-extrabold">{t.auth.pendingApprovalTitle}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t.auth.pendingApprovalDesc}</p>
      </div>
    );
  }

  const handleRequestConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txReason.trim()) {
      pushToast('error', lang === 'ar' ? 'السبب الإلزامي مطلوب' : 'A reason is required');
      return;
    }
    setIdempotencyKey(`tx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    setConfirmOpen(true);
  };

  const executeTransaction = async () => {
    if (!activeStudent) return;
    setConfirmOpen(false);
    try {
      if (txMode === 'award_coins') {
        await apiFetch('/api/teacher/coins', {
          method: 'POST',
          headers: { 'X-Idempotency-Key': idempotencyKey },
          body: JSON.stringify({
            studentId: activeStudent.id,
            amount: Number(txAmount),
            type: 'award',
            reason: txReason,
          }),
        });
      } else {
        await apiFetch('/api/teacher/points', {
          method: 'POST',
          headers: { 'X-Idempotency-Key': idempotencyKey },
          body: JSON.stringify({
            studentId: activeStudent.id,
            amount: Number(txAmount),
            type: txMode === 'deduct_points' ? 'deduct' : 'add',
            category: txCategory,
            reason: txReason,
          }),
        });
      }
      pushToast('success', t.common.success);
      setTxReason('');
      await loadData();
      const refreshed = await apiFetch(`/api/teacher/students/${activeStudent.id}`);
      setStudentDetail(refreshed);
      setActiveStudent((prev: any) =>
        prev
          ? {
              ...prev,
              points: refreshed.student.points,
              coins: refreshed.student.coins,
            }
          : null,
      );
    } catch (err) {
      pushToast(
        'error',
        err instanceof ApiError ? (lang === 'ar' && err.errorAr ? err.errorAr : err.message) : t.common.error,
      );
    }
  };

  const handleReviewPosition = async (requestId: number, decision: 'approved' | 'rejected') => {
    try {
      await apiFetch(`/api/teacher/position-requests/${requestId}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      pushToast('success', t.common.success);
      await loadData();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : t.common.error);
    }
  };

  const handlePostActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/teacher/activities', {
        method: 'POST',
        body: JSON.stringify({
          classroomId: Number(actClassroomId),
          titleEn: actTitle,
          titleAr: actTitle,
          descriptionEn: actDesc,
          descriptionAr: actDesc,
        }),
      });
      setActTitle('');
      setActDesc('');
      pushToast('success', t.common.success);
      await loadData();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : t.common.error);
    }
  };

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/teacher/challenges', {
        method: 'POST',
        body: JSON.stringify({
          classroomId: Number(chClassroomId),
          titleEn: chTitle,
          titleAr: chTitle,
          rewardPoints: Number(chPts),
          rewardCoins: Number(chCoins),
        }),
      });
      setChTitle('');
      pushToast('success', t.common.success);
      await loadData();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : t.common.error);
    }
  };

  const handleCompleteChallenge = async (challengeId: number, studentId: number) => {
    try {
      await apiFetch(`/api/teacher/challenges/${challengeId}/complete-student`, {
        method: 'POST',
        body: JSON.stringify({ studentId }),
      });
      pushToast('success', t.common.success);
      await loadData();
    } catch (err) {
      pushToast(
        'error',
        err instanceof ApiError ? (lang === 'ar' && err.errorAr ? err.errorAr : err.message) : t.common.error,
      );
    }
  };

  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/teacher/classrooms', {
        method: 'POST',
        body: JSON.stringify({ name: newClassName, nameAr: newClassNameAr || newClassName }),
      });
      setNewClassName('');
      setNewClassNameAr('');
      pushToast('success', t.common.success);
      await loadData();
    } catch (err) {
      pushToast(
        'error',
        err instanceof ApiError ? (lang === 'ar' && err.errorAr ? err.errorAr : err.message) : t.common.error,
      );
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          {t.teacher.portalTitle}
        </h1>
      </div>

      {/* Assigned Classrooms */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">{t.teacher.assignedClasses}</h2>
        {loading ? (
          <div className="h-28 rounded-2xl bg-white dark:bg-[#253653] animate-pulse" />
        ) : !dash?.assignedClassrooms?.length ? (
          <div className="rounded-2xl border border-[#F2C66D]/30 bg-white dark:bg-[#253653] p-6 text-sm text-[#d49e35] dark:text-[#F2C66D]">
            {t.teacher.noAssignedClasses}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {dash.assignedClassrooms.map((c: any) => (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-5 flex items-center justify-between"
              >
                <div>
                  <Link
                    to={`/classrooms/${c.slug}`}
                    className="font-extrabold text-lg hover:text-[#65C9AE]"
                  >
                    {lang === 'ar' ? c.nameAr : c.name}
                  </Link>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                    {c.studentCount} {t.stats.students} · {c.totalPoints} pts
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedClassroomId((prev) => (prev === String(c.id) ? '' : String(c.id)))
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    selectedClassroomId === String(c.id)
                      ? 'bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d]'
                      : 'border border-slate-200 dark:border-white/10'
                  }`}
                >
                  {selectedClassroomId === String(c.id)
                    ? lang === 'ar'
                      ? 'محدد'
                      : 'Selected'
                    : lang === 'ar'
                      ? 'تصفية'
                      : 'Filter'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Pending Position Requests */}
      {dash?.pendingPositionRequests?.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#8B83D9]" />
            <h2 className="text-lg font-extrabold">{t.teacher.pendingPositions}</h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-white/10">
            {dash.pendingPositionRequests.map((pr: any) => (
              <div key={pr.id} className="py-3 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm">{pr.studentName}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'ar' ? pr.classroomNameAr : pr.classroomName} ·{' '}
                    {lang === 'ar' ? pr.positionNameAr : pr.positionNameEn}
                    {pr.committeeNameEn ? ` (${lang === 'ar' ? pr.committeeNameAr : pr.committeeNameEn})` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleReviewPosition(pr.id, 'approved')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{t.teacher.approve}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewPosition(pr.id, 'rejected')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#F18B91]/40 text-[#c94c54] dark:text-[#F18B91] text-xs font-bold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{t.teacher.reject}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Student Management & Points Actions */}
      <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-white/10 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <h2 className="text-lg font-extrabold">{t.teacher.manageStudents}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.leaderboard.searchPlaceholder}
                className="ps-9 pe-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942]"
              />
            </div>
            <select
              value={selectedClassroomId}
              onChange={(e) => setSelectedClassroomId(e.target.value)}
              aria-label={t.leaderboard.classroom}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942]"
            >
              <option value="">{t.leaderboard.allClassrooms}</option>
              {(dash?.assignedClassrooms || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {lang === 'ar' ? c.nameAr : c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 text-start">{t.leaderboard.student}</th>
                <th className="py-3 px-4 text-start">{t.leaderboard.classroom}</th>
                <th className="py-3 px-4 text-end">{t.leaderboard.points}</th>
                <th className="py-3 px-4 text-end">{t.leaderboard.coins}</th>
                <th className="py-3 px-4 text-end">{t.teacher.manageStudents}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {students.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    {t.common.noData}
                  </td>
                </tr>
              ) : (
                students.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <AvatarBadge name={st.fullName} seed={st.avatarSeed} size="sm" />
                        <div>
                          <div className="font-bold">{st.fullName}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {lang === 'ar' ? st.levelNameAr : st.levelNameEn}
                            {st.positionNameEn ? ` · ${lang === 'ar' ? st.positionNameAr : st.positionNameEn}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">{lang === 'ar' ? st.classroomNameAr : st.classroomName}</td>
                    <td className="py-3 px-4 text-end font-bold text-[#253653] dark:text-[#65C9AE] tabular-nums font-mono">
                      {st.points}
                    </td>
                    <td className="py-3 px-4 text-end font-bold text-[#d49e35] dark:text-[#F2C66D] tabular-nums font-mono">
                      {st.coins}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openStudentModal(st, 'add_points')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'نقاط' : 'Pts'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openStudentModal(st, 'deduct_points')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#F18B91]/40 text-[#c94c54] dark:text-[#F18B91] text-xs font-bold cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'خصم' : 'Deduct'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openStudentModal(st, 'award_coins')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#F2C66D]/50 text-[#F2C66D] text-xs font-bold cursor-pointer"
                        >
                          <Coins className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Activities, Challenges & Optional Classroom Creation */}
      {dash?.assignedClassrooms?.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handlePostActivity}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#8B83D9]" />
              <h2 className="text-lg font-extrabold">{t.teacher.postActivity}</h2>
            </div>
            <select
              value={actClassroomId}
              onChange={(e) => setActClassroomId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
            >
              {dash.assignedClassrooms.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {lang === 'ar' ? c.nameAr : c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={actTitle}
              onChange={(e) => setActTitle(e.target.value)}
              placeholder={lang === 'ar' ? 'عنوان النشاط الصفي' : 'Activity title'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
            />
            <textarea
              rows={2}
              value={actDesc}
              onChange={(e) => setActDesc(e.target.value)}
              placeholder={lang === 'ar' ? 'وصف موجز للنشاط' : 'Brief description'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#8B83D9] text-white text-xs font-bold cursor-pointer hover:opacity-90"
            >
              {t.common.create}
            </button>
          </form>

          <form
            onSubmit={handleCreateChallenge}
            className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#65C9AE]" />
              <h2 className="text-lg font-extrabold">{t.teacher.createChallenge}</h2>
            </div>
            <select
              value={chClassroomId}
              onChange={(e) => setChClassroomId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
            >
              {dash.assignedClassrooms.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {lang === 'ar' ? c.nameAr : c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={chTitle}
              onChange={(e) => setChTitle(e.target.value)}
              placeholder={lang === 'ar' ? 'اسم التحدي' : 'Challenge title'}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={0}
                value={chPts}
                onChange={(e) => setChPts(e.target.value)}
                placeholder={t.leaderboard.points}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
              />
              <input
                type="number"
                min={0}
                value={chCoins}
                onChange={(e) => setChCoins(e.target.value)}
                placeholder={t.leaderboard.coins}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
            >
              {t.common.create}
            </button>
          </form>
        </div>
      )}

      {/* Optional Authorized Teacher Classroom Creation */}
      {dash?.canCreateClassrooms && (
        <form
          onSubmit={handleCreateClassroom}
          className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 flex flex-col sm:flex-row gap-3 items-end"
        >
          <div className="flex-1 w-full">
            <label className="block text-xs font-bold mb-1">{t.teacher.createClassroom} (EN)</label>
            <input
              type="text"
              required
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              placeholder="Wheeler 4"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
            />
          </div>
          <div className="flex-1 w-full">
            <label className="block text-xs font-bold mb-1">{t.teacher.createClassroom} (AR)</label>
            <input
              type="text"
              value={newClassNameAr}
              onChange={(e) => setNewClassNameAr(e.target.value)}
              placeholder="ويلر ٤"
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            {t.common.create}
          </button>
        </form>
      )}

      {/* Active Student Action Modal */}
      {activeStudent && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <AvatarBadge name={activeStudent.fullName} seed={activeStudent.avatarSeed} size="md" />
                <div>
                  <h3 className="text-lg font-extrabold">{activeStudent.fullName}</h3>
                  <CurrencyPair points={activeStudent.points} coins={activeStudent.coins} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveStudent(null)}
                aria-label={t.common.close}
                className="p-2 rounded-lg border border-slate-200 dark:border-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Action Tabs */}
            <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#1B2942]">
              <button
                type="button"
                onClick={() => setTxMode('add_points')}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  txMode === 'add_points'
                    ? 'bg-white dark:bg-[#253653] text-[#253653] dark:text-[#65C9AE]'
                    : 'text-slate-500'
                }`}
              >
                {t.teacher.addPoints}
              </button>
              <button
                type="button"
                onClick={() => setTxMode('deduct_points')}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  txMode === 'deduct_points'
                    ? 'bg-white dark:bg-[#253653] text-[#c94c54] dark:text-[#F18B91]'
                    : 'text-slate-500'
                }`}
              >
                {t.teacher.deductPoints}
              </button>
              <button
                type="button"
                onClick={() => setTxMode('award_coins')}
                className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  txMode === 'award_coins'
                    ? 'bg-white dark:bg-[#253653] text-[#d49e35] dark:text-[#F2C66D]'
                    : 'text-slate-500'
                }`}
              >
                {t.teacher.awardCoins}
              </button>
            </div>

            <form onSubmit={handleRequestConfirm} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tx-amount" className="block text-xs font-bold mb-1">
                    {t.teacher.amount}
                  </label>
                  <input
                    id="tx-amount"
                    type="number"
                    min={1}
                    max={1000}
                    required
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm font-mono"
                  />
                </div>
                {txMode !== 'award_coins' && (
                  <div>
                    <label htmlFor="tx-cat" className="block text-xs font-bold mb-1">
                      {t.teacher.category}
                    </label>
                    <select
                      id="tx-cat"
                      value={txCategory}
                      onChange={(e) => setTxCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                    >
                      {POINT_CATEGORIES.map((c) => (
                        <option key={c.key} value={c.key}>
                          {lang === 'ar' ? c.ar : c.en}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="tx-reason" className="block text-xs font-bold mb-1">
                  {t.teacher.reason}
                </label>
                <input
                  id="tx-reason"
                  type="text"
                  required
                  minLength={2}
                  value={txReason}
                  onChange={(e) => setTxReason(e.target.value)}
                  placeholder={t.teacher.reasonPlaceholder}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                />
              </div>

              <button
                type="submit"
                className={`w-full py-2.5 rounded-xl text-sm font-extrabold cursor-pointer ${
                  txMode === 'deduct_points'
                    ? 'bg-[#F18B91] text-[#1B2942]'
                    : txMode === 'award_coins'
                      ? 'bg-[#F2C66D] text-[#1B2942]'
                      : 'bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d]'
                }`}
              >
                {txMode === 'deduct_points'
                  ? t.teacher.deductPoints
                  : txMode === 'award_coins'
                    ? t.teacher.awardCoins
                    : t.teacher.addPoints}
              </button>
            </form>

            {/* Quick Challenge Completion for Student */}
            {dash?.challenges?.filter((ch: any) => ch.status === 'active' && (!ch.classroomId || ch.classroomId === activeStudent.classroomId)).length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-2">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {t.classrooms.challenges}
                </div>
                <div className="flex flex-wrap gap-2">
                  {dash.challenges
                    .filter((ch: any) => ch.status === 'active' && (!ch.classroomId || ch.classroomId === activeStudent.classroomId))
                    .map((ch: any) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => handleCompleteChallenge(ch.id, activeStudent.id)}
                        className="px-3 py-1.5 rounded-lg border border-[#65C9AE]/30 text-xs font-bold text-[#253653] dark:text-[#65C9AE] hover:bg-[#65C9AE]/10 cursor-pointer"
                      >
                        {t.teacher.markComplete}: {lang === 'ar' ? ch.titleAr : ch.titleEn}
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* Recent Points History */}
            {studentDetail?.pointsHistory?.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-2">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {t.student.pointsHistory}
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                  {studentDetail.pointsHistory.map((tx: any) => (
                    <div key={tx.id} className="flex items-center justify-between gap-2">
                      <span>
                        <strong className={tx.amount >= 0 ? 'text-[#65C9AE]' : 'text-[#F18B91]'}>
                          {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                        </strong>{' '}
                        · {tx.reason}
                      </span>
                      <span className="text-slate-400 font-mono">{String(tx.createdAt).slice(0, 10)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      <ConfirmModal
        open={confirmOpen}
        title={t.teacher.confirmTitle}
        description={t.teacher.confirmDesc}
        confirmLabel={t.teacher.confirmBtn}
        cancelLabel={t.teacher.cancelBtn}
        danger={txMode === 'deduct_points'}
        onConfirm={executeTransaction}
        onCancel={() => setConfirmOpen(false)}
      >
        {activeStudent && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#1B2942] text-xs space-y-1">
            <div>
              <strong>{t.leaderboard.student}:</strong> {activeStudent.fullName}
            </div>
            <div>
              <strong>{t.teacher.amount}:</strong> {txMode === 'deduct_points' ? `-${txAmount}` : `+${txAmount}`}{' '}
              {txMode === 'award_coins' ? t.leaderboard.coins : t.leaderboard.points}
            </div>
            <div>
              <strong>{t.teacher.reason}:</strong> {txReason}
            </div>
          </div>
        )}
      </ConfirmModal>
    </motion.div>
  );
}
