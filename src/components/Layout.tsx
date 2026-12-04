import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Globe,
  Grid2x2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Shield,
  Sun,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export function Layout({ children }: { children: React.ReactNode }) {
  const { lang, toggleLang, theme, toggleTheme, t, user, logout, toasts } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Classroom dashboard routes render their own full-bleed sidebar + topbar shell
  const isClassroomShell = location.pathname.startsWith('/classrooms/');

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  const portalPath =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'teacher'
        ? '/teacher'
        : '/classes';

  const portalLabel =
    user?.role === 'admin'
      ? t.nav.adminPortal
      : user?.role === 'teacher'
        ? t.nav.teacherPortal
        : t.nav.classes;

  const navLinks = [
    { to: '/', label: t.nav.home },
    { to: '/classes', label: t.nav.classes },
    ...(user?.role === 'admin' ? [{ to: '/overall', label: t.nav.overall }] : []),
    { to: '/teachers', label: t.nav.teachersDir },
  ];

  const toastOverlay = (
    <div className="fixed bottom-4 end-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className={`pointer-events-auto px-4 py-3 rounded-xl border text-sm font-semibold shadow-xl ${
              toast.type === 'error'
                ? 'bg-white dark:bg-[#253653] border-[#F18B91] text-[#1B2942] dark:text-[#F18B91]'
                : 'bg-white dark:bg-[#253653] border-[#65C9AE] text-[#1B2942] dark:text-white'
            }`}
          >
            {toast.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );

  if (isClassroomShell) {
    return (
      <div className="min-h-screen bg-[#F4F7FA] text-[#1B2942] dark:bg-[#1B2942] dark:text-white transition-colors duration-200">
        {toastOverlay}
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FA] text-[#1B2942] dark:bg-[#1B2942] dark:text-white transition-colors duration-200">
      {/* Top Header in Royal Navy */}
      <header className="sticky top-0 z-40 border-b border-[#253653]/10 dark:border-white/10 bg-white/95 dark:bg-[#253653]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Brand Crest */}
          <Link
            to="/"
            className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-[#1B2942] dark:text-white whitespace-nowrap shrink-0"
          >
            <span className="w-9 h-9 rounded-xl bg-[#344C70] flex items-center justify-center border border-[#F2C66D]/30 shadow-xs">
              <Trophy className="w-5 h-5 text-[#F2C66D]" aria-hidden="true" />
            </span>
            <div className="flex flex-col leading-none">
              <span className="text-sm font-extrabold">{t.brand}</span>
              <span className="text-[10px] font-bold tracking-wider text-[#F2C66D] mt-0.5">
                {t.brandSub}
              </span>
            </div>
          </Link>

          {/* Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-200">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-[#65C9AE] text-[#253653] dark:text-[#65C9AE]'
                      : 'border-transparent hover:text-[#253653] dark:hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Controls */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleLang}
              aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-[#253653]/15 dark:border-white/15 text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#344C70] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#65C9AE]" aria-hidden="true" />
              <span>{lang === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'التبديل للوضع الداكن'}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#253653]/15 dark:border-white/15 text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#344C70] transition-colors shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-[#F2C66D]" /> : <Moon className="w-4 h-4 text-[#344C70]" />}
            </button>

            {user ? (
              <div className="hidden md:flex items-center gap-2 shrink-0">
                <Link
                  to={portalPath}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl bg-[#65C9AE] text-[#1B2942] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 shadow-sm"
                >
                  {user.role === 'admin' ? (
                    <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : user.role === 'teacher' ? (
                    <Users className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{portalLabel}</span>
                </Link>
                {user.role === 'student' && (
                  <Link
                    to="/student"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border border-[#253653]/15 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-[#344C70] whitespace-nowrap shrink-0"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 text-[#8B83D9]" />
                    <span>{t.nav.studentPortal}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label={t.nav.logout}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#253653]/15 dark:border-white/15 text-slate-600 dark:text-slate-200 hover:text-[#F18B91] hover:border-[#F18B91]/40 transition-colors shrink-0 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2 shrink-0">
                <Link
                  to="/login"
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-100 hover:text-[#65C9AE] whitespace-nowrap shrink-0"
                >
                  {t.nav.login}
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-[#65C9AE] text-[#1B2942] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 shadow-sm"
                >
                  {t.nav.register}
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle Menu"
              aria-expanded={mobileOpen}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-[#253653]/15 dark:border-white/15 text-slate-700 dark:text-white cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.16 }}
              className="lg:hidden border-t border-[#253653]/10 dark:border-white/10 bg-white dark:bg-[#253653] px-4 py-4 space-y-3"
            >
              <nav className="grid grid-cols-2 gap-2">
                {navLinks.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `px-3 py-2.5 rounded-xl text-sm font-semibold ${
                        isActive
                          ? 'bg-[#65C9AE]/20 text-[#253653] dark:text-[#65C9AE]'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#344C70]'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>

              <div className="pt-2 border-t border-[#253653]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleLang}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-[#253653]/15 dark:border-white/15 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#65C9AE]" />
                    <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-[#253653]/15 dark:border-white/15 cursor-pointer"
                  >
                    {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[#F2C66D]" /> : <Moon className="w-3.5 h-3.5" />}
                    <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
                  </button>
                </div>

                {user ? (
                  <div className="flex items-center gap-2">
                    <Link
                      to={portalPath}
                      onClick={() => setMobileOpen(false)}
                      className="px-4 py-2 text-xs font-bold rounded-xl bg-[#65C9AE] text-[#1B2942]"
                    >
                      {portalLabel}
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="px-3 py-2 text-xs font-semibold rounded-xl border border-[#F18B91]/40 text-[#F18B91] cursor-pointer"
                    >
                      {t.nav.logout}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Link
                      to="/login"
                      onClick={() => setMobileOpen(false)}
                      className="px-3 py-2 text-xs font-semibold rounded-xl border border-[#253653]/15 dark:border-white/15"
                    >
                      {t.nav.login}
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMobileOpen(false)}
                      className="px-4 py-2 text-xs font-bold rounded-xl bg-[#65C9AE] text-[#1B2942]"
                    >
                      {t.nav.register}
                    </Link>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {toastOverlay}

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>

      <footer className="border-t border-[#253653]/10 dark:border-white/10 bg-white/80 dark:bg-[#253653] mt-12">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-300">
          <div className="flex items-center gap-2 font-semibold">
            <Award className="w-4 h-4 text-[#F2C66D]" aria-hidden="true" />
            <span>{t.brand}</span>
            <span aria-hidden="true">·</span>
            <span>{t.brandSub}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/classes" className="hover:text-[#65C9AE] transition-colors">
              {t.nav.classes}
            </Link>
            <Link to="/teachers" className="hover:text-[#65C9AE] transition-colors">
              {t.nav.teachersDir}
            </Link>
            {user?.role === 'admin' && (
              <Link to="/overall" className="hover:text-[#65C9AE] transition-colors">
                {t.nav.overall}
              </Link>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
