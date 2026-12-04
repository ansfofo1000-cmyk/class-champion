import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Award, BarChart3, Coins, Lock, Trophy, Users } from 'lucide-react';
import {
  Bar,
  BarChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../contexts/AppContext';
import { ApiError, apiFetch } from '../services/api';
import {
  AnimatedCounter,
  LeaderboardTable,
  PodiumTopThree,
  type LeaderboardStudent,
} from '../components/GamificationUI';

export function OverallDashboardPage() {
  const { lang, t, user } = useApp();
  const [overview, setOverview] = useState<any>(null);
  const [items, setItems] = useState<LeaderboardStudent[]>([]);
  const [selectedClassroom, setSelectedClassroom] = useState('');
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch('/api/overview'),
      apiFetch<{ items: LeaderboardStudent[] }>('/api/leaderboard/overall?pageSize=100'),
    ])
      .then(([ov, lb]) => {
        setOverview(ov);
        setItems(lb.items);
      })
      .catch((err) => {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setAuthError(true);
        }
      })
      .finally(() => setLoading(false));
  }, [user?.id]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 rounded-3xl bg-white dark:bg-[#253653] animate-pulse border border-white/10" />
        <div className="h-80 rounded-3xl bg-white dark:bg-[#253653] animate-pulse border border-white/10" />
      </div>
    );
  }

  if (authError) {
    return (
      <div className="max-w-lg mx-auto rounded-3xl border border-white/10 bg-white dark:bg-[#253653] p-8 text-center shadow-xl space-y-4">
        <Lock className="w-10 h-10 mx-auto text-[#F18B91]" />
        <h1 className="text-xl font-extrabold">{t.dashboard.signInPrompt}</h1>
        <div className="flex justify-center gap-3">
          <Link to="/login" className="px-5 py-2.5 rounded-xl bg-[#65C9AE] text-[#1B2942] text-sm font-extrabold">
            {t.nav.login}
          </Link>
          <Link to="/classes" className="px-5 py-2.5 rounded-xl border border-white/15 text-sm font-bold">
            {t.nav.classes}
          </Link>
        </div>
      </div>
    );
  }

  const comparisonData = (overview?.classrooms || []).map((c: any) => ({
    name: lang === 'ar' ? c.nameAr : c.name,
    points: c.totalPoints,
    coins: c.totalCoins,
    students: c.studentCount,
  }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-8"
    >
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1B2942] dark:text-white">
          {t.nav.overall}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          {user?.role === 'admin'
            ? lang === 'ar'
              ? 'المنافسة الشاملة الموحدة بين جميع الفصول المعتمدة.'
              : 'Combined competition standings across all approved classrooms.'
            : lang === 'ar'
              ? 'ترتيب الطلاب ضمن الفصول المصرح لك بها.'
              : 'Competition standings scoped to your authorized classroom.'}
        </p>
      </div>

      {/* Overall KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-5 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-300 font-semibold">
            <span>{t.stats.students}</span>
            <Users className="w-4 h-4 text-[#8B83D9]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedCounter value={overview?.totals.totalStudents ?? 0} />
          </div>
        </div>
        <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-5 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-300 font-semibold">
            <span>{t.stats.points}</span>
            <Trophy className="w-4 h-4 text-[#65C9AE]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#2E9E83] dark:text-[#65C9AE]">
            <AnimatedCounter value={overview?.totals.totalPoints ?? 0} />
          </div>
        </div>
        <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-5 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-300 font-semibold">
            <span>{t.stats.coins}</span>
            <Coins className="w-4 h-4 text-[#F2C66D]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#D69E2E] dark:text-[#F2C66D]">
            <AnimatedCounter value={overview?.totals.totalCoins ?? 0} />
          </div>
        </div>
        <div className="rounded-2xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-5 shadow-md">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-300 font-semibold">
            <span>{t.stats.achievements}</span>
            <Award className="w-4 h-4 text-[#F18B91]" />
          </div>
          <div className="mt-2 text-2xl font-extrabold">
            <AnimatedCounter value={overview?.totals.totalAchievements ?? 0} />
          </div>
        </div>
      </section>

      {/* Top 3 Podium */}
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold">{t.classrooms.topThree}</h2>
        <PodiumTopThree students={items.slice(0, 3)} showClassroom={user?.role === 'admin'} />
      </section>

      {/* Classroom Comparison Chart */}
      <section className="rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4 shadow-lg">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[#65C9AE]" />
          <h2 className="text-lg font-extrabold">
            {lang === 'ar' ? 'مقارنة أداء الفصول' : 'Classroom Performance Comparison'}
          </h2>
        </div>
        <div className="h-64 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonData}>
              <XAxis dataKey="name" tick={{ fill: '#94A3B8', fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fill: '#94A3B8', fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1B2942',
                  borderColor: 'rgba(255,255,255,0.1)',
                  borderRadius: '12px',
                  color: '#FFFFFF',
                }}
              />
              <Legend />
              <Bar dataKey="points" name={t.leaderboard.points} fill="#65C9AE" radius={[6, 6, 0, 0]} />
              <Bar dataKey="coins" name={t.leaderboard.coins} fill="#F2C66D" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Full Leaderboard */}
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold">{t.classrooms.fullLeaderboard}</h2>
        <LeaderboardTable
          students={items}
          showClassroom={user?.role === 'admin'}
          classroomOptions={user?.role === 'admin' ? overview?.classrooms || [] : undefined}
          selectedClassroom={selectedClassroom}
          onClassroomChange={setSelectedClassroom}
        />
      </section>
    </motion.div>
  );
}
