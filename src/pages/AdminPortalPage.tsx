import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Award,
  BarChart3,
  Check,
  Download,
  FileText,
  KeyRound,
  Plus,
  Printer,
  Shield,
  Sliders,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../contexts/AppContext';
import { ApiError, apiFetch, getAuthToken } from '../services/api';

type AdminTab =
  | 'overview'
  | 'teachers'
  | 'students'
  | 'classrooms'
  | 'codes'
  | 'achievements'
  | 'audit';

export function AdminPortalPage() {
  const { lang, t, user, pushToast } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [dash, setDash] = useState<any>(null);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [classrooms, setClassrooms] = useState<any[]>([]);
  const [codes, setCodes] = useState<any[]>([]);
  const [adminCodes, setAdminCodes] = useState<any[]>([]);
  const [achievements, setAchievements] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [reports, setReports] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Forms state
  const [regOpen, setRegOpen] = useState(true);
  const [regStart, setRegStart] = useState('');
  const [regEnd, setRegEnd] = useState('');

  const [newClassEn, setNewClassEn] = useState('');
  const [newClassAr, setNewClassAr] = useState('');
  const [newClassCap, setNewClassCap] = useState('22');

  const [codeLabel, setCodeLabel] = useState('');
  const [codeCustom, setCodeCustom] = useState('');
  const [codeMaxUses, setCodeMaxUses] = useState('');
  const [createdPlainCode, setCreatedPlainCode] = useState('');

  const [adminCodeLabel, setAdminCodeLabel] = useState('');
  const [adminCodeCustom, setAdminCodeCustom] = useState('');
  const [adminCodeMaxUses, setAdminCodeMaxUses] = useState('1');
  const [createdAdminPlainCode, setCreatedAdminPlainCode] = useState('');

  // Student removal modal state
  const [removeStudentTarget, setRemoveStudentTarget] = useState<any>(null);
  const [removeReason, setRemoveReason] = useState('');
  const [studentSearch, setStudentSearch] = useState('');

  // Adjustment tx state
  const [adjStudentId, setAdjStudentId] = useState('');
  const [adjCurrency, setAdjCurrency] = useState<'points' | 'coins'>('points');
  const [adjDirection, setAdjDirection] = useState<'add' | 'deduct'>('add');
  const [adjAmount, setAdjAmount] = useState('10');
  const [adjReason, setAdjReason] = useState('');

  // Manual achievement award
  const [awardStudentId, setAwardStudentId] = useState('');
  const [awardAchId, setAwardAchId] = useState('');
  const [awardNote, setAwardNote] = useState('');

  // Report date range
  const [repFrom, setRepFrom] = useState('');
  const [repTo, setRepTo] = useState('');

  const loadAll = useCallback(async () => {
    if (user?.role !== 'admin') {
      setLoading(false);
      return;
    }
    try {
      const repQs = new URLSearchParams();
      if (repFrom) repQs.set('from', repFrom);
      if (repTo) repQs.set('to', repTo);

      const [d, tc, st, cl, cd, acd, ach, logs, rep] = await Promise.all([
        apiFetch('/api/admin/dashboard'),
        apiFetch<{ teachers: any[] }>('/api/admin/teachers'),
        apiFetch<{ students: any[] }>('/api/admin/students'),
        apiFetch<{ classrooms: any[] }>('/api/admin/classrooms'),
        apiFetch<{ codes: any[] }>('/api/admin/invitation-codes'),
        apiFetch<{ codes: any[] }>('/api/admin/admin-invitation-codes'),
        apiFetch<{ achievements: any[] }>('/api/achievements'),
        apiFetch<{ logs: any[] }>('/api/admin/audit-logs'),
        apiFetch(`/api/admin/reports?${repQs.toString()}`),
      ]);
      setDash(d);
      setRegOpen(Boolean(d.registrationSettings?.isOpen));
      setRegStart(d.registrationSettings?.startDate || '');
      setRegEnd(d.registrationSettings?.endDate || '');
      setTeachers(tc.teachers);
      setStudents(st.students);
      setClassrooms(cl.classrooms);
      setCodes(cd.codes);
      setAdminCodes(acd.codes);
      setAchievements(ach.achievements);
      setAuditLogs(logs.logs);
      setReports(rep);
      if (st.students.length > 0) {
        if (!adjStudentId) setAdjStudentId(String(st.students[0].id));
        if (!awardStudentId) setAwardStudentId(String(st.students[0].id));
      }
      if (ach.achievements.length > 0 && !awardAchId) {
        setAwardAchId(String(ach.achievements[0].id));
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [user, repFrom, repTo]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-8 text-center">
        <Shield className="w-10 h-10 mx-auto text-[#F2C66D] mb-3" />
        <p className="font-bold">
          {lang === 'ar' ? 'هذه اللوحة مخصصة لمدير النظام فقط.' : 'Administrator access required.'}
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

  const runAction = async (fn: () => Promise<any>) => {
    try {
      await fn();
      pushToast('success', t.common.success);
      await loadAll();
    } catch (err) {
      pushToast(
        'error',
        err instanceof ApiError ? (lang === 'ar' && err.errorAr ? err.errorAr : err.message) : t.common.error,
      );
    }
  };

  const handleSaveReg = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(() =>
      apiFetch('/api/admin/registration-settings', {
        method: 'PUT',
        body: JSON.stringify({ isOpen: regOpen, startDate: regStart || null, endDate: regEnd || null }),
      }),
    );
  };

  const handleCreateClassroom = (e: React.FormEvent) => {
    e.preventDefault();
    runAction(async () => {
      await apiFetch('/api/admin/classrooms', {
        method: 'POST',
        body: JSON.stringify({
          name: newClassEn,
          nameAr: newClassAr || newClassEn,
          capacityTarget: Number(newClassCap) || 22,
        }),
      });
      setNewClassEn('');
      setNewClassAr('');
    });
  };

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ plainCode: string }>('/api/admin/invitation-codes', {
        method: 'POST',
        body: JSON.stringify({
          label: codeLabel || 'Faculty Invite',
          code: codeCustom || undefined,
          maxUses: codeMaxUses ? Number(codeMaxUses) : null,
        }),
      });
      setCreatedPlainCode(res.plainCode);
      setCodeLabel('');
      setCodeCustom('');
      setCodeMaxUses('');
      pushToast('success', t.common.success);
      await loadAll();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : t.common.error);
    }
  };

  const handleCreateAdminCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ plainCode: string }>('/api/admin/admin-invitation-codes', {
        method: 'POST',
        body: JSON.stringify({
          label: adminCodeLabel || 'Admin Invite',
          code: adminCodeCustom || undefined,
          maxUses: adminCodeMaxUses ? Number(adminCodeMaxUses) : 1,
        }),
      });
      setCreatedAdminPlainCode(res.plainCode);
      setAdminCodeLabel('');
      setAdminCodeCustom('');
      setAdminCodeMaxUses('1');
      pushToast('success', t.common.success);
      await loadAll();
    } catch (err) {
      pushToast('error', err instanceof ApiError ? err.message : t.common.error);
    }
  };

  const handleRemoveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!removeStudentTarget) return;
    runAction(async () => {
      await apiFetch(`/api/admin/students/${removeStudentTarget.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: 'archived', reason: removeReason }),
      });
      setRemoveStudentTarget(null);
      setRemoveReason('');
    });
  };

  const filteredStudents = students.filter(
    (s) =>
      !studentSearch.trim() ||
      String(s.fullName).toLowerCase().includes(studentSearch.toLowerCase()) ||
      String(s.email).toLowerCase().includes(studentSearch.toLowerCase()),
  );

  const tabItems: Array<{ key: AdminTab; label: string; icon: any }> = [
    { key: 'overview', label: t.admin.tabs.overview, icon: Shield },
    { key: 'teachers', label: t.admin.tabs.teachers, icon: UserCheck },
    { key: 'students', label: t.admin.tabs.students, icon: Users },
    { key: 'classrooms', label: t.admin.tabs.classrooms, icon: Sliders },
    { key: 'codes', label: t.admin.tabs.codesAndRules, icon: KeyRound },
    { key: 'achievements', label: t.admin.tabs.achievements, icon: Award },
    { key: 'audit', label: t.admin.tabs.auditAndReports, icon: BarChart3 },
  ];

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          {t.admin.portalTitle}
        </h1>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653]">
        {tabItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.key
                  ? 'bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="h-64 rounded-2xl bg-white dark:bg-[#253653] animate-pulse" />
      ) : (
        <>
          {tab === 'overview' && dash && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                  {t.stats.students}
                </div>
                <div className="mt-2 text-2xl font-extrabold font-mono tabular-nums">
                  {dash.counts.studentsActive}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                  {lang === 'ar' ? 'معلمون بانتظار الموافقة' : 'Pending Teachers'}
                </div>
                <div className="mt-2 text-2xl font-extrabold text-[#d49e35] dark:text-[#F2C66D] font-mono tabular-nums">
                  {dash.counts.teachersPending}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                  {t.stats.teachers}
                </div>
                <div className="mt-2 text-2xl font-extrabold text-[#8B83D9] font-mono tabular-nums">
                  {dash.counts.teachersActive}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                  {t.stats.classrooms}
                </div>
                <div className="mt-2 text-2xl font-extrabold text-[#253653] dark:text-[#65C9AE] font-mono tabular-nums">
                  {dash.counts.classroomsCount}
                </div>
              </div>
            </div>
          )}

          {tab === 'teachers' && (
            <div className="space-y-4">
              {teachers.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-8 text-center text-sm text-slate-500">
                  {t.common.noData}
                </div>
              ) : (
                teachers.map((tc) => (
                  <div
                    key={tc.id}
                    className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="font-extrabold text-base">{tc.fullName}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {tc.email} · {tc.specialization} · <strong>{tc.status}</strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {tc.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(() =>
                                  apiFetch(`/api/admin/teachers/${tc.id}/approve`, {
                                    method: 'POST',
                                    body: JSON.stringify({ classroomIds: [] }),
                                  }),
                                )
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{t.admin.approveTeacher}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(() =>
                                  apiFetch(`/api/admin/teachers/${tc.id}/reject`, {
                                    method: 'POST',
                                    body: JSON.stringify({ reason: 'Declined by administrator' }),
                                  }),
                                )
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#F18B91]/40 text-[#c94c54] dark:text-[#F18B91] text-xs font-bold cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>{t.admin.rejectTeacher}</span>
                            </button>
                          </>
                        )}

                        {tc.status === 'active' && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                apiFetch(`/api/admin/teachers/${tc.id}/status`, {
                                  method: 'POST',
                                  body: JSON.stringify({ status: 'suspended' }),
                                }),
                              )
                            }
                            className="px-3 py-1.5 rounded-lg border border-[#F18B91]/40 text-[#c94c54] dark:text-[#F18B91] text-xs font-bold cursor-pointer"
                          >
                            {t.admin.suspend}
                          </button>
                        )}

                        {tc.status === 'suspended' && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                apiFetch(`/api/admin/teachers/${tc.id}/status`, {
                                  method: 'POST',
                                  body: JSON.stringify({ status: 'active' }),
                                }),
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                          >
                            {t.admin.restore}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Classroom Permissions Matrix */}
                    <div className="pt-3 border-t border-slate-100 dark:border-white/10 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 me-2">
                        {lang === 'ar' ? 'صلاحيات الفصول:' : 'Classroom Permissions:'}
                      </span>
                      {classrooms
                        .filter((c) => c.status === 'approved')
                        .map((cls) => {
                          const assigned = tc.assignments?.find((a: any) => a.classroomId === cls.id);
                          const isActive = assigned?.status === 'active';
                          return (
                            <button
                              key={cls.id}
                              type="button"
                              onClick={() =>
                                runAction(() =>
                                  isActive
                                    ? apiFetch(`/api/admin/teachers/${tc.id}/classrooms/${cls.id}`, {
                                        method: 'DELETE',
                                      })
                                    : apiFetch(`/api/admin/teachers/${tc.id}/classrooms`, {
                                        method: 'POST',
                                        body: JSON.stringify({ classroomId: cls.id, status: 'active' }),
                                      }),
                                )
                              }
                              className={`px-3 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                                isActive
                                  ? 'bg-[#65C9AE] text-[#1B2942] border-[#65C9AE]'
                                  : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {isActive ? '✓ ' : '+ '}
                              {lang === 'ar' ? cls.name_ar : cls.name}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'students' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <input
                    type="search"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder={t.leaderboard.searchPlaceholder}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm w-full sm:w-72"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4 text-start">{t.leaderboard.student}</th>
                        <th className="py-3 px-4 text-start">{t.leaderboard.classroom}</th>
                        <th className="py-3 px-4 text-end">{t.leaderboard.points}</th>
                        <th className="py-3 px-4 text-end">{t.leaderboard.coins}</th>
                        <th className="py-3 px-4 text-start">Status</th>
                        <th className="py-3 px-4 text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {filteredStudents.map((st) => (
                        <tr key={st.id}>
                          <td className="py-3 px-4">
                            <div className="font-bold">{st.fullName}</div>
                            <div className="text-xs text-slate-400">{st.email}</div>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={st.classroomId}
                              onChange={(e) =>
                                runAction(() =>
                                  apiFetch(`/api/admin/students/${st.id}/classroom`, {
                                    method: 'POST',
                                    body: JSON.stringify({ classroomId: Number(e.target.value) }),
                                  }),
                                )
                              }
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-xs"
                            >
                              {classrooms
                                .filter((c) => c.status === 'approved')
                                .map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {lang === 'ar' ? c.name_ar : c.name}
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="py-3 px-4 text-end font-mono tabular-nums font-bold text-[#65C9AE]">
                            {st.points}
                          </td>
                          <td className="py-3 px-4 text-end font-mono tabular-nums font-bold text-[#d49e35] dark:text-[#F2C66D]">
                            {st.coins}
                          </td>
                          <td className="py-3 px-4 text-xs font-bold">{st.status}</td>
                          <td className="py-3 px-4 text-end">
                            {st.status === 'active' ? (
                              <button
                                type="button"
                                onClick={() => setRemoveStudentTarget(st)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#F18B91]/40 text-[#c94c54] dark:text-[#F18B91] text-xs font-bold cursor-pointer"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                <span>{t.admin.archiveStudent}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(() =>
                                    apiFetch(`/api/admin/students/${st.id}/status`, {
                                      method: 'POST',
                                      body: JSON.stringify({ status: 'active', reason: 'Restored by admin' }),
                                    }),
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                              >
                                {t.admin.restore}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'classrooms' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={handleSaveReg}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4"
              >
                <h2 className="text-lg font-extrabold">
                  {lang === 'ar' ? 'إدارة فتح وإغلاق التسجيل' : 'Registration Control'}
                </h2>
                <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={regOpen}
                    onChange={(e) => setRegOpen(e.target.checked)}
                    className="w-4 h-4 accent-[#65C9AE]"
                  />
                  <span>{regOpen ? t.admin.registrationOpen : t.admin.registrationClosed}</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">Start Date</label>
                    <input
                      type="date"
                      value={regStart}
                      onChange={(e) => setRegStart(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">End Date</label>
                    <input
                      type="date"
                      value={regEnd}
                      onChange={(e) => setRegEnd(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                >
                  {t.common.save}
                </button>
              </form>

              <form
                onSubmit={handleCreateClassroom}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4"
              >
                <h2 className="text-lg font-extrabold">{t.teacher.createClassroom}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={newClassEn}
                    onChange={(e) => setNewClassEn(e.target.value)}
                    placeholder="Name (EN)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                  />
                  <input
                    type="text"
                    value={newClassAr}
                    onChange={(e) => setNewClassAr(e.target.value)}
                    placeholder="الاسم (عربي)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    value={newClassCap}
                    onChange={(e) => setNewClassCap(e.target.value)}
                    placeholder="Capacity"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.common.create}</span>
                </button>
              </form>

              <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-3">
                <h2 className="text-lg font-extrabold">{t.stats.classrooms}</h2>
                <div className="divide-y divide-slate-100 dark:divide-white/10">
                  {classrooms.map((c) => (
                    <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-4 text-sm">
                      <div>
                        <strong>{lang === 'ar' ? c.name_ar : c.name}</strong> ({c.slug}) ·{' '}
                        <span className="text-slate-500">
                          {c.studentCount} / {c.capacity_target}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold">{c.status}</span>
                        {c.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(() =>
                                apiFetch(`/api/admin/classrooms/${c.id}`, {
                                  method: 'PUT',
                                  body: JSON.stringify({ status: 'approved' }),
                                }),
                              )
                            }
                            className="px-3 py-1 rounded-lg bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                          >
                            {t.teacher.approve}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'codes' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={handleCreateCode}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4"
              >
                <h2 className="text-lg font-extrabold">{t.admin.createInviteCode}</h2>
                <input
                  type="text"
                  value={codeLabel}
                  onChange={(e) => setCodeLabel(e.target.value)}
                  placeholder={lang === 'ar' ? 'تسمية الرمز (مثال: معلمو الفصل الثاني)' : 'Code label'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={codeCustom}
                    onChange={(e) => setCodeCustom(e.target.value)}
                    placeholder={lang === 'ar' ? 'رمز مخصص (اختياري)' : 'Custom code (optional)'}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm font-mono"
                  />
                  <input
                    type="number"
                    min={1}
                    value={codeMaxUses}
                    onChange={(e) => setCodeMaxUses(e.target.value)}
                    placeholder={lang === 'ar' ? 'الحد الأقصى للاستخدام' : 'Max uses (optional)'}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                >
                  {t.common.create}
                </button>

                {createdPlainCode && (
                  <div className="p-3 rounded-xl border border-[#65C9AE]/40 bg-[#65C9AE]/10 text-xs">
                    <div className="font-bold">
                      {lang === 'ar'
                        ? 'انسخ الرمز الآن (لن يظهر مرة أخرى):'
                        : 'Copy this code now (stored hashed, shown once):'}
                    </div>
                    <div className="mt-1 font-mono text-base font-extrabold">{createdPlainCode}</div>
                  </div>
                )}
              </form>

              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-3">
                <h2 className="text-lg font-extrabold">
                  {lang === 'ar' ? 'رموز دعوة المعلمين' : 'Teacher Invitation Codes'}
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-white/10">
                  {codes.map((c) => (
                    <div key={c.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                      <div>
                        <div className="font-bold">{c.label}</div>
                        <div className="text-xs text-slate-500 font-mono">
                          Uses: {c.usesCount}
                          {c.maxUses ? ` / ${c.maxUses}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(() =>
                            apiFetch(`/api/admin/invitation-codes/${c.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ isActive: !c.isActive }),
                            }),
                          )
                        }
                        className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                          c.isActive
                            ? 'border border-[#F18B91]/40 text-[#c94c54] dark:text-[#F18B91]'
                            : 'bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d]'
                        }`}
                      >
                        {c.isActive ? t.admin.suspend : t.admin.restore}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={handleCreateAdminCode}
                className="rounded-2xl border border-[#F2C66D]/35 bg-white dark:bg-[#253653] p-6 space-y-4"
              >
                <h2 className="text-lg font-extrabold text-[#D69E2E] dark:text-[#F2C66D]">
                  {t.admin.createAdminInviteCode}
                </h2>
                <input
                  type="text"
                  value={adminCodeLabel}
                  onChange={(e) => setAdminCodeLabel(e.target.value)}
                  placeholder={lang === 'ar' ? 'تسمية الرمز (مثال: نائب المدير)' : 'Admin invite label'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={adminCodeCustom}
                    onChange={(e) => setAdminCodeCustom(e.target.value)}
                    placeholder={lang === 'ar' ? 'رمز مخصص (8+ أحرف)' : 'Custom code (8+ chars)'}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm font-mono"
                  />
                  <input
                    type="number"
                    min={1}
                    value={adminCodeMaxUses}
                    onChange={(e) => setAdminCodeMaxUses(e.target.value)}
                    placeholder={lang === 'ar' ? 'الحد الأقصى للاستخدام' : 'Max uses'}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#F2C66D] text-[#1B2942] text-xs font-extrabold cursor-pointer"
                >
                  {t.common.create}
                </button>

                {createdAdminPlainCode && (
                  <div className="p-3 rounded-xl border border-[#F2C66D]/40 bg-[#F2C66D]/10 text-xs">
                    <div className="font-bold">
                      {lang === 'ar'
                        ? 'انسخ رمز الإدارة الآن (لن يظهر مرة أخرى):'
                        : 'Copy this admin code now (stored hashed, shown once):'}
                    </div>
                    <div className="mt-1 font-mono text-base font-extrabold">{createdAdminPlainCode}</div>
                  </div>
                )}
              </form>

              <div className="rounded-2xl border border-[#F2C66D]/35 bg-white dark:bg-[#253653] p-6 space-y-3">
                <h2 className="text-lg font-extrabold">{t.admin.adminInviteCodesTitle}</h2>
                <div className="divide-y divide-slate-100 dark:divide-white/10">
                  {adminCodes.length === 0 ? (
                    <p className="text-xs text-slate-400 py-2">{t.common.noData}</p>
                  ) : (
                    adminCodes.map((c) => (
                      <div key={c.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                        <div>
                          <div className="font-bold">{c.label}</div>
                          <div className="text-xs text-slate-500 font-mono">
                            Uses: {c.usesCount}
                            {c.maxUses ? ` / ${c.maxUses}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(() =>
                              apiFetch(`/api/admin/admin-invitation-codes/${c.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ isActive: !c.isActive }),
                              }),
                            )
                          }
                          className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            c.isActive
                              ? 'border border-[#F18B91]/40 text-[#c94c54] dark:text-[#F18B91]'
                              : 'bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d]'
                          }`}
                        >
                          {c.isActive ? t.admin.suspend : t.admin.restore}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'achievements' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Manual Achievement Award */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(() =>
                    apiFetch('/api/admin/achievements/award', {
                      method: 'POST',
                      body: JSON.stringify({
                        studentId: Number(awardStudentId),
                        achievementId: Number(awardAchId),
                        note: awardNote,
                      }),
                    }),
                  );
                }}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4"
              >
                <h2 className="text-lg font-extrabold">
                  {lang === 'ar' ? 'منح وسام يدوياً لطالب' : 'Award Achievement Manually'}
                </h2>
                <select
                  value={awardStudentId}
                  onChange={(e) => setAwardStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                >
                  {students
                    .filter((s) => s.status === 'active')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.classroomName})
                      </option>
                    ))}
                </select>
                <select
                  value={awardAchId}
                  onChange={(e) => setAwardAchId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                >
                  {achievements.map((a) => (
                    <option key={a.id} value={a.id}>
                      {lang === 'ar' ? a.nameAr : a.nameEn}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={awardNote}
                  onChange={(e) => setAwardNote(e.target.value)}
                  placeholder={t.teacher.reasonPlaceholder}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                />
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#F2C66D] text-[#1B2942] text-xs font-extrabold cursor-pointer"
                >
                  {t.common.save}
                </button>
              </form>

              {/* Adjustment Transaction */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(async () => {
                    await apiFetch('/api/admin/transactions/adjust', {
                      method: 'POST',
                      body: JSON.stringify({
                        studentId: Number(adjStudentId),
                        currency: adjCurrency,
                        direction: adjDirection,
                        amount: Number(adjAmount),
                        reason: adjReason,
                      }),
                    });
                    setAdjReason('');
                  });
                }}
                className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4"
              >
                <h2 className="text-lg font-extrabold">{t.admin.adjustment}</h2>
                <select
                  value={adjStudentId}
                  onChange={(e) => setAdjStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                >
                  {students
                    .filter((s) => s.status === 'active')
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.points} pts / {s.coins} coins)
                      </option>
                    ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={adjCurrency}
                    onChange={(e) => setAdjCurrency(e.target.value as 'points' | 'coins')}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                  >
                    <option value="points">{t.leaderboard.points}</option>
                    <option value="coins">{t.leaderboard.coins}</option>
                  </select>
                  <select
                    value={adjDirection}
                    onChange={(e) => setAdjDirection(e.target.value as 'add' | 'deduct')}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                  >
                    <option value="add">+</option>
                    <option value="deduct">-</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    required
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm font-mono"
                  />
                </div>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder={t.teacher.reasonPlaceholder}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
                />
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-extrabold cursor-pointer"
                >
                  {t.teacher.confirmBtn}
                </button>
              </form>
            </div>
          )}

          {tab === 'audit' && (
            <div className="space-y-6">
              {/* Reports Header & Exports */}
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-[#65C9AE]" />
                    <h2 className="text-lg font-extrabold">{t.admin.tabs.auditAndReports}</h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={repFrom}
                      onChange={(e) => setRepFrom(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-xs"
                    />
                    <input
                      type="date"
                      value={repTo}
                      onChange={(e) => setRepTo(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const token = getAuthToken();
                        const res = await fetch('/api/admin/reports/export.csv', {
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
                        a.download = 'class-champions-report.csv';
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        URL.revokeObjectURL(url);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#65C9AE] text-[#1B2942] hover:bg-[#56b89d] text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.admin.exportCsv}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-bold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t.admin.printPdf}</span>
                    </button>
                  </div>
                </div>

                {reports?.classroomComparison && (
                  <div className="h-56 w-full" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={reports.classroomComparison.map((c: any) => ({
                          name: lang === 'ar' ? c.nameAr : c.name,
                          points: c.totalPoints,
                          coins: c.totalCoins,
                        }))}
                      >
                        <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 12 }} />
                        <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 12 }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#1B2942',
                            borderColor: 'rgba(255,255,255,0.12)',
                            borderRadius: '12px',
                            color: '#FFFFFF',
                          }}
                        />
                        <Bar dataKey="points" fill="#65C9AE" radius={[6, 6, 0, 0]} />
                        <Bar dataKey="coins" fill="#F2C66D" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Audit Log Table */}
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4 text-start">Action</th>
                        <th className="py-3 px-4 text-start">Actor</th>
                        <th className="py-3 px-4 text-start">Target</th>
                        <th className="py-3 px-4 text-start">Reason</th>
                        <th className="py-3 px-4 text-end">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 px-4 font-mono font-bold text-[#253653] dark:text-[#65C9AE]">
                            {log.action}
                          </td>
                          <td className="py-2.5 px-4">
                            {log.actorName || 'System'} ({log.actor_role})
                          </td>
                          <td className="py-2.5 px-4 font-mono">
                            {log.target_type}:{log.target_id}
                          </td>
                          <td className="py-2.5 px-4">{log.reason || '—'}</td>
                          <td className="py-2.5 px-4 text-end font-mono text-slate-400">
                            {String(log.created_at).slice(0, 19)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Mandatory Reason Modal for Student Archive/Removal */}
      {removeStudentTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <form
            onSubmit={handleRemoveStudent}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4"
          >
            <h3 className="text-lg font-extrabold text-[#c94c54] dark:text-[#F18B91]">
              {t.admin.archiveStudent}: {removeStudentTarget.fullName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'سيتم إبعاد الطالب من قوائم الترتيب النشطة مع حفظ كامل سجله التاريخي وقابلية استعادته لاحقاً.'
                : 'This reversibly archives the student from active leaderboards while preserving full transaction history and audit records.'}
            </p>
            <div>
              <label className="block text-xs font-bold mb-1">{t.admin.archiveReason}</label>
              <input
                type="text"
                required
                minLength={3}
                value={removeReason}
                onChange={(e) => setRemoveReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2942] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRemoveStudentTarget(null);
                  setRemoveReason('');
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-bold cursor-pointer"
              >
                {t.teacher.cancelBtn}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#F18B91] text-[#1B2942] text-xs font-bold cursor-pointer"
              >
                {t.teacher.confirmBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </motion.div>
  );
}
