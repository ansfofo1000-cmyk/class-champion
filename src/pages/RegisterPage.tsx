import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { CheckCircle2, GraduationCap, KeyRound, Shield, ShieldAlert, UserPlus } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { ApiError, apiFetch, setAuthToken } from '../services/api';

interface RegStatusResponse {
  open: boolean;
  needsAdminSetup?: boolean;
  reasonCode?: string;
  classrooms: Array<{ id: number; slug: string; name: string; nameAr: string }>;
  positions: Array<{ id: number; key: string; nameEn: string; nameAr: string }>;
  committees: Array<{ id: number; key: string; nameEn: string; nameAr: string }>;
}

export function RegisterPage() {
  const { lang, t, refreshUser, pushToast } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialRoleParam = searchParams.get('role');
  const initialTab: 'student' | 'teacher' | 'admin' =
    initialRoleParam === 'teacher' || initialRoleParam === 'admin' ? initialRoleParam : 'student';

  const [roleTab, setRoleTab] = useState<'student' | 'teacher' | 'admin'>(initialTab);

  useEffect(() => {
    const param = searchParams.get('role');
    if (param === 'student' || param === 'teacher' || param === 'admin') {
      setRoleTab(param);
      setError('');
    }
  }, [searchParams]);
  const [regInfo, setRegInfo] = useState<RegStatusResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [teacherPendingDone, setTeacherPendingDone] = useState(false);

  // Student form state
  const [sName, setSName] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sPassword, setSPassword] = useState('');
  const [sConfirm, setSConfirm] = useState('');
  const [sClassroom, setSClassroom] = useState('');
  const [sPosition, setSPosition] = useState('none');
  const [sCommittee, setSCommittee] = useState('');

  // Teacher form state
  const [tName, setTName] = useState('');
  const [tEmail, setTEmail] = useState('');
  const [tPassword, setTPassword] = useState('');
  const [tConfirm, setTConfirm] = useState('');
  const [tSpec, setTSpec] = useState('');
  const [tCode, setTCode] = useState('');

  // Admin form state
  const [aName, setAName] = useState('');
  const [aEmail, setAEmail] = useState('');
  const [aPassword, setAPassword] = useState('');
  const [aConfirm, setAConfirm] = useState('');
  const [aCode, setACode] = useState('');

  useEffect(() => {
    apiFetch<RegStatusResponse>('/api/auth/registration-status')
      .then((res) => {
        setRegInfo(res);
        if (res.classrooms.length > 0 && !sClassroom) {
          setSClassroom(res.classrooms[0].slug);
        }
        if (res.committees.length > 0 && !sCommittee) {
          setSCommittee(res.committees[0].key);
        }
      })
      .catch(() => {});
  }, []);

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; redirectTo: string }>('/api/auth/register-student', {
        method: 'POST',
        body: JSON.stringify({
          fullName: sName,
          email: sEmail,
          password: sPassword,
          confirmPassword: sConfirm,
          classroomSlug: sClassroom,
          positionKey: sPosition,
          committeeKey: sPosition === 'reporter' ? sCommittee : '',
        }),
      });
      if (res.token) setAuthToken(res.token);
      await refreshUser();
      pushToast('success', t.common.success);
      navigate('/classes');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(lang === 'ar' && err.errorAr ? err.errorAr : err.message);
      } else {
        setError(t.common.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string }>('/api/auth/register-teacher', {
        method: 'POST',
        body: JSON.stringify({
          fullName: tName,
          email: tEmail,
          password: tPassword,
          confirmPassword: tConfirm,
          specialization: tSpec,
          accessCode: tCode,
        }),
      });
      if (res.token) setAuthToken(res.token);
      await refreshUser();
      setTeacherPendingDone(true);
      pushToast('success', t.common.success);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(lang === 'ar' && err.errorAr ? err.errorAr : err.message);
      } else {
        setError(t.common.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string }>('/api/auth/register-admin', {
        method: 'POST',
        body: JSON.stringify({
          fullName: aName,
          email: aEmail,
          password: aPassword,
          confirmPassword: aConfirm,
          accessCode: aCode,
        }),
      });
      if (res.token) setAuthToken(res.token);
      await refreshUser();
      pushToast('success', t.common.success);
      navigate('/classes');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(lang === 'ar' && err.errorAr ? err.errorAr : err.message);
      } else {
        setError(t.common.error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (teacherPendingDone) {
    return (
      <div className="max-w-lg mx-auto my-8 rounded-3xl border border-[#65C9AE]/40 bg-white dark:bg-[#253653] p-8 text-center shadow-xl">
        <CheckCircle2 className="w-12 h-12 mx-auto text-[#65C9AE]" />
        <h1 className="mt-4 text-2xl font-extrabold text-[#1B2942] dark:text-white">
          {t.auth.pendingApprovalTitle}
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {t.auth.pendingApprovalDesc}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            to="/classes"
            className="px-5 py-2.5 rounded-xl bg-[#65C9AE] text-[#1B2942] text-sm font-bold"
          >
            {t.nav.classes}
          </Link>
          <Link
            to="/"
            className="px-5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 text-sm font-semibold"
          >
            {t.nav.home}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-6 sm:p-8 shadow-xl"
      >
        <div className="text-center">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1B2942] dark:text-white">
            {t.auth.unifiedTitle}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {t.auth.unifiedSubtitle}
          </p>
        </div>

        {/* Account Type Segmented Selector */}
        <div
          className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-[#1B2942]"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={roleTab === 'student'}
            onClick={() => {
              setRoleTab('student');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
              roleTab === 'student'
                ? 'bg-white dark:bg-[#344C70] text-[#2E9E83] dark:text-[#65C9AE] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#1B2942] dark:hover:text-white'
            }`}
          >
            <GraduationCap className="w-4 h-4" aria-hidden="true" />
            <span>{t.auth.studentTab}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={roleTab === 'teacher'}
            onClick={() => {
              setRoleTab('teacher');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
              roleTab === 'teacher'
                ? 'bg-white dark:bg-[#344C70] text-[#8B83D9] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#1B2942] dark:hover:text-white'
            }`}
          >
            <KeyRound className="w-4 h-4" aria-hidden="true" />
            <span>{t.auth.teacherTab}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={roleTab === 'admin'}
            onClick={() => {
              setRoleTab('admin');
              setError('');
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
              roleTab === 'admin'
                ? 'bg-white dark:bg-[#344C70] text-[#D69E2E] dark:text-[#F2C66D] shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#1B2942] dark:hover:text-white'
            }`}
          >
            <Shield className="w-4 h-4" aria-hidden="true" />
            <span>{t.auth.adminTab}</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 p-3.5 rounded-xl border border-[#F18B91] bg-[#F18B91]/15 text-sm text-[#1B2942] dark:text-[#F18B91] flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {roleTab === 'student' ? (
          regInfo && !regInfo.open ? (
            <div className="mt-6 p-6 rounded-xl border border-[#F2C66D]/50 bg-[#F2C66D]/10 text-center text-sm text-[#1B2942] dark:text-[#F2C66D] font-semibold">
              {t.auth.registrationClosed}
            </div>
          ) : (
            <form onSubmit={handleStudentSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="s-name" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {t.auth.fullName}
                </label>
                <input
                  id="s-name"
                  type="text"
                  required
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
                />
              </div>

              <div>
                <label htmlFor="s-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {t.auth.email}
                </label>
                <input
                  id="s-email"
                  type="email"
                  required
                  value={sEmail}
                  onChange={(e) => setSEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="s-pass" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {t.auth.password}
                  </label>
                  <input
                    id="s-pass"
                    type="password"
                    required
                    minLength={6}
                    value={sPassword}
                    onChange={(e) => setSPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
                  />
                </div>
                <div>
                  <label htmlFor="s-confirm" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {t.auth.confirmPassword}
                  </label>
                  <input
                    id="s-confirm"
                    type="password"
                    required
                    minLength={6}
                    value={sConfirm}
                    onChange={(e) => setSConfirm(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="s-classroom" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {t.auth.classroom}
                </label>
                <select
                  id="s-classroom"
                  required
                  value={sClassroom}
                  onChange={(e) => setSClassroom(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
                >
                  {regInfo?.classrooms.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {lang === 'ar' ? `${c.nameAr} (${c.name})` : c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="s-position" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {t.auth.positionRequest}
                </label>
                <select
                  id="s-position"
                  value={sPosition}
                  onChange={(e) => setSPosition(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
                >
                  <option value="none">{t.auth.noPosition}</option>
                  {regInfo?.positions.map((p) => (
                    <option key={p.id} value={p.key}>
                      {lang === 'ar' ? `${p.nameAr} — ${p.nameEn}` : p.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              {sPosition === 'reporter' && (
                <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}>
                  <label htmlFor="s-committee" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {t.auth.committee}
                  </label>
                  <select
                    id="s-committee"
                    required
                    value={sCommittee}
                    onChange={(e) => setSCommittee(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
                  >
                    {regInfo?.committees.map((cm) => (
                      <option key={cm.id} value={cm.key}>
                        {lang === 'ar' ? `${cm.nameAr} — ${cm.nameEn}` : cm.nameEn}
                      </option>
                    ))}
                  </select>
                </motion.div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 rounded-xl bg-[#65C9AE] text-[#1B2942] text-sm font-extrabold hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2 cursor-pointer shadow-md"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? t.common.loading : t.auth.createStudentAccount}</span>
              </button>
            </form>
          )
        ) : roleTab === 'teacher' ? (
          <form onSubmit={handleTeacherSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="t-name" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {t.auth.fullName}
              </label>
              <input
                id="t-name"
                type="text"
                required
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#8B83D9]"
              />
            </div>

            <div>
              <label htmlFor="t-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {t.auth.email}
              </label>
              <input
                id="t-email"
                type="email"
                required
                value={tEmail}
                onChange={(e) => setTEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#8B83D9]"
              />
            </div>

            <div>
              <label htmlFor="t-spec" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {t.auth.specialization}
              </label>
              <input
                id="t-spec"
                type="text"
                required
                value={tSpec}
                onChange={(e) => setTSpec(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#8B83D9]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="t-pass" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {t.auth.password}
                </label>
                <input
                  id="t-pass"
                  type="password"
                  required
                  minLength={6}
                  value={tPassword}
                  onChange={(e) => setTPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#8B83D9]"
                />
              </div>
              <div>
                <label htmlFor="t-confirm" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {t.auth.confirmPassword}
                </label>
                <input
                  id="t-confirm"
                  type="password"
                  required
                  minLength={6}
                  value={tConfirm}
                  onChange={(e) => setTConfirm(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#8B83D9]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="t-code" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {t.auth.teacherCode}
              </label>
              <input
                id="t-code"
                type="password"
                required
                autoComplete="off"
                value={tCode}
                onChange={(e) => setTCode(e.target.value)}
                placeholder={t.auth.teacherCodeHint}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm font-mono placeholder:font-sans focus:outline-none focus:border-[#8B83D9]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-[#8B83D9] text-white text-sm font-extrabold hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2 cursor-pointer shadow-md"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? t.common.loading : t.auth.createTeacherAccount}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleAdminSubmit} className="mt-6 space-y-4">
            {regInfo?.needsAdminSetup && (
              <div className="p-3.5 rounded-xl border border-[#F2C66D]/50 bg-[#F2C66D]/10 text-xs font-bold text-[#9C6E14] dark:text-[#F2C66D] flex items-center gap-2">
                <Shield className="w-4 h-4 shrink-0" />
                <span>{t.auth.firstAdminBadge}</span>
              </div>
            )}

            <div>
              <label htmlFor="a-name" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {t.auth.fullName}
              </label>
              <input
                id="a-name"
                type="text"
                required
                value={aName}
                onChange={(e) => setAName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#F2C66D]"
              />
            </div>

            <div>
              <label htmlFor="a-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                {t.auth.email}
              </label>
              <input
                id="a-email"
                type="email"
                required
                value={aEmail}
                onChange={(e) => setAEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#F2C66D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="a-pass" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {t.auth.password}
                </label>
                <input
                  id="a-pass"
                  type="password"
                  required
                  minLength={8}
                  value={aPassword}
                  onChange={(e) => setAPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#F2C66D]"
                />
              </div>
              <div>
                <label htmlFor="a-confirm" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {t.auth.confirmPassword}
                </label>
                <input
                  id="a-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={aConfirm}
                  onChange={(e) => setAConfirm(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#F2C66D]"
                />
              </div>
            </div>

            {!regInfo?.needsAdminSetup && (
              <div>
                <label htmlFor="a-code" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  {t.auth.adminCode}
                </label>
                <input
                  id="a-code"
                  type="password"
                  required
                  autoComplete="off"
                  value={aCode}
                  onChange={(e) => setACode(e.target.value)}
                  placeholder={t.auth.adminCodeHint}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm font-mono placeholder:font-sans focus:outline-none focus:border-[#F2C66D]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 px-4 rounded-xl bg-[#F2C66D] text-[#1B2942] text-sm font-extrabold hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2 cursor-pointer shadow-md"
            >
              <Shield className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? t.common.loading : t.auth.createAdminAccount}</span>
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-300">
          {t.auth.haveAccount}{' '}
          <Link to="/login" className="font-bold text-[#2E9E83] dark:text-[#65C9AE] hover:underline">
            {t.nav.login}
          </Link>
        </p>
      </motion.div>
    </div>
  );
}
