import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Lock, LogIn, Shield, ShieldAlert, Trophy } from 'lucide-react';
import { useApp, type CurrentUser } from '../contexts/AppContext';
import { ApiError, apiFetch, setAuthToken } from '../services/api';

export function LoginPage() {
  const { lang, t, user, refreshUser, pushToast } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // First-run admin bootstrap state
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [adminConfirm, setAdminConfirm] = useState('');

  // Mandatory password change state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');

  useEffect(() => {
    apiFetch<{ needsSetup: boolean }>('/api/auth/admin-status')
      .then((res) => setNeedsAdminSetup(res.needsSetup))
      .catch(() => {});
  }, []);

  const redirectUser = (loggedIn: CurrentUser) => {
    if (loggedIn.mustChangePassword) return;
    // After successful login, always direct users to the Class Selection page
    navigate('/classes');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: CurrentUser; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (res.token) setAuthToken(res.token);
      await refreshUser();
      pushToast('success', t.common.success);
      redirectUser(res.user);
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

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: CurrentUser; token: string }>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({
          fullName: adminName,
          email: adminEmail,
          password: adminPass,
          confirmPassword: adminConfirm,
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

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: CurrentUser }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: currentPwd,
          newPassword: newPwd,
          confirmPassword: confirmNewPwd,
        }),
      });
      await refreshUser();
      pushToast('success', t.common.success);
      redirectUser(res.user);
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

  if (user?.mustChangePassword) {
    return (
      <div className="max-w-md mx-auto my-8">
        <div className="rounded-3xl border border-[#F2C66D]/50 bg-white dark:bg-[#253653] p-6 sm:p-8 shadow-xl">
          <Lock className="w-8 h-8 text-[#F2C66D] mb-3" />
          <h1 className="text-xl font-extrabold text-[#1B2942] dark:text-white">
            {t.auth.mustChangePwdTitle}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.auth.mustChangePwdDesc}</p>

          {error && (
            <div className="mt-4 p-3 rounded-xl border border-[#F18B91] bg-[#F18B91]/15 text-sm text-[#1B2942] dark:text-[#F18B91]">
              {error}
            </div>
          )}

          <form onSubmit={handlePasswordChange} className="mt-5 space-y-4">
            <div>
              <label htmlFor="cp-cur" className="block text-xs font-bold mb-1">
                {t.auth.currentPassword}
              </label>
              <input
                id="cp-cur"
                type="password"
                required
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
              />
            </div>
            <div>
              <label htmlFor="cp-new" className="block text-xs font-bold mb-1">
                {t.auth.newPassword}
              </label>
              <input
                id="cp-new"
                type="password"
                required
                minLength={8}
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
              />
            </div>
            <div>
              <label htmlFor="cp-conf" className="block text-xs font-bold mb-1">
                {t.auth.confirmPassword}
              </label>
              <input
                id="cp-conf"
                type="password"
                required
                minLength={8}
                value={confirmNewPwd}
                onChange={(e) => setConfirmNewPwd(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#65C9AE] text-[#1B2942] text-sm font-extrabold hover:opacity-90 cursor-pointer"
            >
              {t.auth.savePassword}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-4 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className={`${
          needsAdminSetup ? 'md:col-span-6' : 'md:col-span-6 md:col-start-4'
        } rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-6 sm:p-8 shadow-xl`}
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-2xl bg-[#344C70] flex items-center justify-center border border-[#F2C66D]/30">
            <Trophy className="w-5 h-5 text-[#F2C66D]" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-[#1B2942] dark:text-white">
              {t.auth.loginTitle}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
              {t.auth.loginSubtitle}
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 p-3 rounded-xl border border-[#F18B91] bg-[#F18B91]/15 text-sm text-[#1B2942] dark:text-[#F18B91] flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              {t.auth.email}
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              {t.auth.password}
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm focus:outline-none focus:border-[#65C9AE]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 rounded-xl bg-[#65C9AE] text-[#1B2942] text-sm font-extrabold hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center justify-center gap-2 cursor-pointer shadow-md"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? t.common.loading : t.auth.signInBtn}</span>
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-slate-500 dark:text-slate-300 space-y-2">
          <p>
            {t.auth.noAccount}{' '}
            <Link to="/register" className="font-bold text-[#2E9E83] dark:text-[#65C9AE] hover:underline">
              {t.nav.register}
            </Link>
          </p>
          <p>
            <Link
              to="/register?role=admin"
              className="inline-flex items-center gap-1 font-bold text-[#D69E2E] dark:text-[#F2C66D] hover:underline"
            >
              <Shield className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.auth.registerAdminLink}</span>
            </Link>
          </p>
        </div>
      </motion.div>

      {/* First-Run Administrator Bootstrap Form */}
      {needsAdminSetup && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="md:col-span-6 rounded-3xl border border-[#F2C66D]/50 bg-white dark:bg-[#253653] p-6 sm:p-8 shadow-xl"
        >
          <div className="flex items-center gap-2 text-[#D69E2E] dark:text-[#F2C66D]">
            <Shield className="w-5 h-5" aria-hidden="true" />
            <h2 className="text-lg font-extrabold">{t.auth.firstRunAdminTitle}</h2>
          </div>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            {t.auth.firstRunAdminDesc}
          </p>

          <form onSubmit={handleAdminSetup} className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="adm-name" className="block text-xs font-bold mb-1">
                {t.auth.fullName}
              </label>
              <input
                id="adm-name"
                type="text"
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm"
              />
            </div>
            <div>
              <label htmlFor="adm-email" className="block text-xs font-bold mb-1">
                {t.auth.email}
              </label>
              <input
                id="adm-email"
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="adm-pass" className="block text-xs font-bold mb-1">
                  {t.auth.password}
                </label>
                <input
                  id="adm-pass"
                  type="password"
                  required
                  minLength={8}
                  value={adminPass}
                  onChange={(e) => setAdminPass(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm"
                />
              </div>
              <div>
                <label htmlFor="adm-conf" className="block text-xs font-bold mb-1">
                  {t.auth.confirmPassword}
                </label>
                <input
                  id="adm-conf"
                  type="password"
                  required
                  minLength={8}
                  value={adminConfirm}
                  onChange={(e) => setAdminConfirm(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#253653]/15 dark:border-white/15 bg-slate-50 dark:bg-[#1B2942] text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl bg-[#F2C66D] text-[#1B2942] text-sm font-extrabold hover:opacity-90 cursor-pointer shadow-md"
            >
              {t.auth.setupAdminBtn}
            </button>
          </form>
        </motion.div>
      )}
    </div>
  );
}
