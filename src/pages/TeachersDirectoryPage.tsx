import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { BookOpen, Users } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { apiFetch } from '../services/api';
import { AvatarBadge } from '../components/GamificationUI';

interface PublicTeacher {
  id: number;
  fullName: string;
  avatarSeed: string;
  specialization: string;
  bio: string;
  managedStudentsCount: number;
  classrooms: Array<{ id: number; slug: string; name: string; nameAr: string; studentCount: number }>;
  recentActivities: Array<{ id: number; titleEn: string; titleAr: string; activityDate: string }>;
}

export function TeachersDirectoryPage() {
  const { lang, t } = useApp();
  const [teachers, setTeachers] = useState<PublicTeacher[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ teachers: PublicTeacher[] }>('/api/teachers/directory')
      .then((res) => setTeachers(res.teachers))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1B2942] dark:text-white">
          {t.nav.teachersDir}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          {lang === 'ar'
            ? 'المعلمون المعتمدون والفصول المسندة إليهم.'
            : 'Approved faculty members and their assigned classrooms.'}
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-48 rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] animate-pulse"
            />
          ))}
        </div>
      ) : teachers.length === 0 ? (
        <div className="rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-8 text-center text-sm text-slate-500 dark:text-slate-300 shadow-lg">
          {t.common.noData}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {teachers.map((teacher, i) => (
            <motion.div
              key={teacher.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              className="rounded-3xl border border-[#253653]/15 dark:border-white/10 bg-white dark:bg-[#253653] p-6 space-y-4 shadow-lg"
            >
              <div className="flex items-center gap-3.5">
                <AvatarBadge name={teacher.fullName} seed={teacher.avatarSeed || 'blue'} size="md" />
                <div>
                  <h2 className="font-extrabold text-base text-[#1B2942] dark:text-white">
                    {teacher.fullName}
                  </h2>
                  <p className="text-xs text-[#8B83D9] font-semibold flex items-center gap-1 mt-0.5">
                    <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{teacher.specialization}</span>
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-[#253653]/10 dark:border-white/10 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span className="flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-[#65C9AE]" aria-hidden="true" />
                  <span>{teacher.managedStudentsCount} {t.stats.students}</span>
                </span>
                <span>
                  {teacher.classrooms.length > 0
                    ? teacher.classrooms.map((c) => (lang === 'ar' ? c.nameAr : c.name)).join(' · ')
                    : t.classrooms.unassigned}
                </span>
              </div>

              {teacher.classrooms.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {teacher.classrooms.map((c) => (
                    <Link
                      key={c.id}
                      to={`/classrooms/${c.slug}`}
                      className="text-xs font-bold text-[#2E9E83] dark:text-[#65C9AE] hover:underline"
                    >
                      {lang === 'ar' ? c.nameAr : c.name}
                    </Link>
                  ))}
                </div>
              )}
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
