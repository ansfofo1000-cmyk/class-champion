import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { translations, type Lang } from '../i18n/translations';
import { apiFetch, setAuthToken } from '../services/api';

export interface CurrentUser {
  id: number;
  fullName: string;
  email: string;
  role: 'student' | 'teacher' | 'admin';
  status: string;
  mustChangePassword: boolean;
  avatarSeed: string;
  studentProfile?: {
    classroomId: number;
    classroomSlug: string;
    classroomName: string;
    classroomNameAr: string;
    points: number;
    coins: number;
    levelKey: string;
    approvedPositionId: number | null;
    approvedCommitteeId: number | null;
  } | null;
  teacherProfile?: {
    specialization: string;
    bio: string;
    canCreateClassrooms: number;
  } | null;
  assignedClassrooms?: Array<{
    id: number;
    slug: string;
    name: string;
    nameAr: string;
  }>;
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface AppContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (typeof translations)['ar'] | (typeof translations)['en'];
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  user: CurrentUser | null;
  authLoading: boolean;
  refreshUser: () => Promise<CurrentUser | null>;
  setUser: React.Dispatch<React.SetStateAction<CurrentUser | null>>;
  logout: () => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (type: 'success' | 'error' | 'info', text: string) => void;
  celebrate: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('ar');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const setLang = useCallback((nextLang: Lang) => {
    setLangState(nextLang);
    document.documentElement.lang = nextLang;
    document.documentElement.dir = nextLang === 'ar' ? 'rtl' : 'ltr';
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'ar' ? 'en' : 'ar');
  }, [lang, setLang]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const pushToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const celebrate = useCallback(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    try {
      confetti({
        particleCount: 70,
        spread: 65,
        origin: { y: 0.65 },
        colors: ['#65C9AE', '#F2C66D', '#8B83D9', '#F18B91', '#FFFFFF'],
      });
    } catch {
      // ignore if canvas unsupported
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: CurrentUser | null }>('/api/auth/me');
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        toggleLang,
        t: translations[lang],
        theme,
        toggleTheme,
        user,
        authLoading,
        refreshUser,
        setUser,
        logout,
        toasts,
        pushToast,
        celebrate,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
