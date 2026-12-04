import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Coins,
  Lock,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../services/api';
import { AnimatedCounter } from '../components/GamificationUI';

interface ClassroomCardItem {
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
  studentCount: number;
  totalPoints: number;
  totalCoins: number;
  totalAchievements: number;
  canEnter: boolean;
}

const IDENTITY_FALLBACKS = ['#65C9AE', '#8B83D9', '#F2C66D', '#F18B91'];

export function ClassSelectionPage() {
  const { lang, t, user } = useApp();
  const [classrooms, setClassrooms] = useState<ClassroomCardItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ classrooms: ClassroomCardItem[] }>('/api/overview')
      .then((res) => setClassrooms(res.classrooms || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user?.id, user?.role]);

  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div className="space-y-8">
      {/* Header Banner */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-gradient-to-br from-[#253653] via-[#344C70] to-[#253653] p-6 sm:p-10 text-white shadow-xl relative overflow-hidden"
      >
        <div className="absolute -top-16 -end-16 w-64 h-64 rounded-full bg-[#65C9AE]/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 start-10 w-64 h-64 rounded-full bg-[#8B83D9]/15 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#65C9AE]">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{t.classesPage.badge}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              {t.classesPage.title}
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              {t.classesPage.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-4 py-3 rounded-2xl bg-[#1B2942]/80 border border-white/10 text-center min-w-[120px]">
              <div className="text-[11px] text-slate-300">{t.classesPage.allActiveClasses}</div>
              <div className="text-2xl font-extrabold text-[#F2C66D] tabular-nums font-mono mt-0.5">
                {classrooms.length}
              </div>
            </div>
            {user?.role === 'admin' && (
              <Link
                to="/admin"
                className="px-4 py-3 rounded-2xl bg-[#65C9AE] text-[#1B2942] text-xs font-extrabold hover:opacity-90 transition-opacity"
              >
                {t.nav.adminPortal}
              </Link>
            )}
            {user?.role === 'teacher' && (
              <Link
                to="/teacher"
                className="px-4 py-3 rounded-2xl bg-[#8B83D9] text-white text-xs font-extrabold hover:opacity-90 transition-opacity"
              >
                {t.nav.teacherPortal}
              </Link>
            )}
          </div>
        </div>
      </motion.section>

      {/* Class Selection Cards — Entire Card is Clickable, ZERO "فتح لوحة الفصل" buttons */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((k) => (
            <div
              key={k}
              className="h-80 rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {classrooms.map((cls, idx) => {
            const accent = cls.accentColor || IDENTITY_FALLBACKS[idx % IDENTITY_FALLBACKS.length];
            const fillPct =
              cls.capacityTarget > 0
                ? Math.min(100, Math.round((cls.studentCount / cls.capacityTarget) * 100))
                : 0;
            const isAssignedOrEnrolled = cls.canEnter;
            const isRestrictedForUser = Boolean(user) && !cls.canEnter;

            return (
              <motion.div
                key={cls.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.06 }}
              >
                <Link
                  to={`/classrooms/${cls.slug}`}
                  data-testid={`class-card-${cls.slug}`}
                  aria-label={lang === 'ar' ? cls.nameAr : cls.name}
                  className="group block h-full rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] hover:dark:bg-[#344C70] overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-1.5 focus-visible:outline-2 focus-visible:outline-[#65C9AE]"
                >
                  {/* Top Class Visual Identity Bar */}
                  <div
                    className="h-2 w-full transition-all duration-300 group-hover:h-2.5"
                    style={{ backgroundColor: accent }}
                  />

                  <div className="p-6 flex flex-col justify-between h-[calc(100%-0.5rem)] space-y-5">
                    <div>
                      {/* Card Header: Logo/Badge + Class Name + Enter Arrow Indicator */}
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <div
                            className="w-16 h-16 rounded-2xl overflow-hidden bg-[#1B2942] border-2 shrink-0 flex items-center justify-center shadow-md transition-transform duration-300 group-hover:scale-105"
                            style={{ borderColor: accent }}
                          >
                            {cls.crestImage ? (
                              <img
                                src={cls.crestImage}
                                alt={lang === 'ar' ? cls.nameAr : cls.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Trophy className="w-7 h-7" style={{ color: accent }} />
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h2 className="text-xl font-extrabold text-[#1B2942] dark:text-white group-hover:text-[#65C9AE] transition-colors">
                                {lang === 'ar' ? cls.nameAr : cls.name}
                              </h2>
                              {isAssignedOrEnrolled && (
                                <span
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold"
                                  style={{ backgroundColor: `${accent}26`, color: accent }}
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{lang === 'ar' ? 'فصلك' : 'Access'}</span>
                                </span>
                              )}
                              {isRestrictedForUser && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#F18B91]/20 text-[#F18B91]">
                                  <Lock className="w-3 h-3" />
                                  <span>{lang === 'ar' ? 'مقيد' : 'Locked'}</span>
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-300 mt-1">
                              {lang === 'ar' ? cls.name : cls.nameAr}
                            </p>
                          </div>
                        </div>

                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-[#1B2942] text-slate-500 dark:text-slate-300 group-hover:bg-[#65C9AE] group-hover:text-[#1B2942] transition-colors shrink-0"
                          aria-hidden="true"
                        >
                          <ArrowIcon className="w-4 h-4 transition-transform group-hover:scale-110" />
                        </div>
                      </div>

                      {/* Description */}
                      <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                        {lang === 'ar' ? cls.descriptionAr : cls.description}
                      </p>

                      {/* Capacity Bar */}
                      <div className="mt-5 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#1B2942]/80 border border-[#253653]/10 dark:border-white/10 space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="inline-flex items-center gap-1.5 text-[#1B2942] dark:text-white">
                            <Users className="w-3.5 h-3.5" style={{ color: accent }} />
                            <span className="tabular-nums font-mono">{cls.studentCount}</span>{' '}
                            <span>{t.classesPage.registeredCount}</span>
                          </span>
                          <span className="text-slate-500 dark:text-slate-300 tabular-nums">
                            {cls.availableCapacity > 0 ? (
                              <>
                                <strong className="font-mono" style={{ color: accent }}>
                                  {cls.availableCapacity}
                                </strong>{' '}
                                {t.classesPage.availableSeats}
                              </>
                            ) : (
                              <span className="text-[#F18B91]">{t.classesPage.fullCapacity}</span>
                            )}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-[#253653] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${fillPct}%`, backgroundColor: accent }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Points, Coins & Achievements Summary Footer */}
                    <div className="pt-4 border-t border-[#253653]/10 dark:border-white/10 grid grid-cols-3 gap-3 text-center">
                      <div className="rounded-xl bg-slate-50 dark:bg-[#1B2942]/60 py-2.5 px-2">
                        <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                          <Trophy className="w-3 h-3 text-[#65C9AE]" />
                          <span>{t.classesPage.totalPoints}</span>
                        </div>
                        <div className="mt-1 text-base font-extrabold text-[#2E9E83] dark:text-[#65C9AE]">
                          <AnimatedCounter value={cls.totalPoints} />
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-50 dark:bg-[#1B2942]/60 py-2.5 px-2">
                        <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                          <Coins className="w-3 h-3 text-[#F2C66D]" />
                          <span>{t.classesPage.totalCoins}</span>
                        </div>
                        <div className="mt-1 text-base font-extrabold text-[#D69E2E] dark:text-[#F2C66D]">
                          <AnimatedCounter value={cls.totalCoins} />
                        </div>
                      </div>

                      <div className="rounded-xl bg-slate-50 dark:bg-[#1B2942]/60 py-2.5 px-2">
                        <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-300">
                          <Award className="w-3 h-3 text-[#8B83D9]" />
                          <span>{t.leaderboard.badges}</span>
                        </div>
                        <div className="mt-1 text-base font-extrabold text-[#8B83D9]">
                          <AnimatedCounter value={cls.totalAchievements} />
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
