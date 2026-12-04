import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DEFAULT_LEVELS } from '../src/shared/gamification.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.SQLITE_DB_PATH
  ? path.resolve(process.cwd(), process.env.SQLITE_DB_PATH)
  : path.join(DATA_DIR, 'class_champions.db');

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending', 'rejected', 'suspended', 'archived')),
      must_change_password INTEGER NOT NULL DEFAULT 0,
      avatar_seed TEXT NOT NULL DEFAULT 'emerald',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_users_role_status ON users(role, status);

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS classrooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL UNIQUE,
      name_ar TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      description_ar TEXT NOT NULL DEFAULT '',
      capacity_target INTEGER NOT NULL DEFAULT 22,
      accent_color TEXT NOT NULL DEFAULT '#65C9AE',
      crest_image TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'archived')),
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS positions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_ar TEXT NOT NULL,
      responsibilities_en TEXT NOT NULL,
      responsibilities_ar TEXT NOT NULL,
      is_exclusive INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS committees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_ar TEXT NOT NULL,
      responsibilities_en TEXT NOT NULL,
      responsibilities_ar TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE RESTRICT,
      points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0),
      coins INTEGER NOT NULL DEFAULT 0 CHECK (coins >= 0),
      level_key TEXT NOT NULL DEFAULT 'beginner',
      approved_position_id INTEGER REFERENCES positions(id) ON DELETE SET NULL,
      approved_committee_id INTEGER REFERENCES committees(id) ON DELETE SET NULL,
      bio TEXT NOT NULL DEFAULT '',
      joined_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_student_classroom_points ON student_profiles(classroom_id, points DESC, coins DESC);
    CREATE INDEX IF NOT EXISTS idx_student_points ON student_profiles(points DESC, coins DESC);

    CREATE TABLE IF NOT EXISTS teacher_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      specialization TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      can_create_classrooms INTEGER NOT NULL DEFAULT 0,
      approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      approved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS teacher_classroom_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      assigned_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(teacher_id, classroom_id)
    );

    CREATE INDEX IF NOT EXISTS idx_tca_teacher_status ON teacher_classroom_assignments(teacher_id, status);

    CREATE TABLE IF NOT EXISTS position_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      position_id INTEGER NOT NULL REFERENCES positions(id) ON DELETE CASCADE,
      committee_id INTEGER REFERENCES committees(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      review_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_posreq_classroom_status ON position_requests(classroom_id, status);

    CREATE TABLE IF NOT EXISTS points_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('add', 'deduct', 'adjustment', 'challenge_reward')),
      category TEXT NOT NULL DEFAULT 'other',
      reason TEXT NOT NULL,
      performed_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      previous_balance INTEGER NOT NULL,
      new_balance INTEGER NOT NULL,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_ptx_student ON points_transactions(student_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ptx_classroom ON points_transactions(classroom_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS coins_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('award', 'deduct', 'adjustment', 'challenge_reward')),
      reason TEXT NOT NULL,
      performed_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      previous_balance INTEGER NOT NULL,
      new_balance INTEGER NOT NULL,
      idempotency_key TEXT UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_ctx_student ON coins_transactions(student_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ctx_classroom ON coins_transactions(classroom_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT NOT NULL UNIQUE,
      name_en TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_ar TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'award',
      condition_type TEXT NOT NULL CHECK (condition_type IN ('first_points', 'min_points', 'top_classroom_rank', 'top_overall_rank', 'completed_challenges', 'manual')),
      condition_value INTEGER NOT NULL DEFAULT 0,
      is_auto INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS student_achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      achievement_id INTEGER NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
      awarded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      note TEXT NOT NULL DEFAULT '',
      earned_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, achievement_id)
    );

    CREATE INDEX IF NOT EXISTS idx_stu_ach_student ON student_achievements(student_id, earned_at DESC);

    CREATE TABLE IF NOT EXISTS challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_en TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_ar TEXT NOT NULL,
      classroom_id INTEGER REFERENCES classrooms(id) ON DELETE CASCADE,
      committee_id INTEGER REFERENCES committees(id) ON DELETE SET NULL,
      target_points INTEGER NOT NULL DEFAULT 0,
      reward_points INTEGER NOT NULL DEFAULT 15,
      reward_coins INTEGER NOT NULL DEFAULT 5,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'completed')),
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_challenges_status ON challenges(status, classroom_id);

    CREATE TABLE IF NOT EXISTS challenge_participations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      challenge_id INTEGER NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'joined' CHECK (status IN ('joined', 'completed')),
      rewarded INTEGER NOT NULL DEFAULT 0,
      completed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(challenge_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS classroom_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      classroom_id INTEGER NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      title_en TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      description_en TEXT NOT NULL DEFAULT '',
      description_ar TEXT NOT NULL DEFAULT '',
      committee_id INTEGER REFERENCES committees(id) ON DELETE SET NULL,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      activity_date TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_activities_classroom ON classroom_activities(classroom_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      classroom_id INTEGER REFERENCES classrooms(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title_en TEXT NOT NULL,
      title_ar TEXT NOT NULL,
      message_en TEXT NOT NULL,
      message_ar TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_notif_user_read ON notifications(user_id, is_read, created_at DESC);

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      classroom_id INTEGER REFERENCES classrooms(id) ON DELETE SET NULL,
      reason TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);

    CREATE TABLE IF NOT EXISTS teacher_invitation_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code_hash TEXT NOT NULL,
      label TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      max_uses INTEGER,
      uses_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_invitation_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code_hash TEXT NOT NULL,
      label TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      max_uses INTEGER,
      uses_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Safe additive migration for existing databases
  const notifCols = db.prepare(`PRAGMA table_info(notifications)`).all() as Array<{ name: string }>;
  if (!notifCols.some((c) => c.name === 'classroom_id')) {
    db.exec(`ALTER TABLE notifications ADD COLUMN classroom_id INTEGER REFERENCES classrooms(id) ON DELETE CASCADE`);
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_notif_user_class ON notifications(user_id, classroom_id, is_read, created_at DESC);`);

  seedInitialData();
}

function seedInitialData(): void {
  // 1. Safe non-destructive seed for Wheeler 1, Wheeler 2, Wheeler 3
  const insertClassroom = db.prepare(`
    INSERT OR IGNORE INTO classrooms (slug, name, name_ar, description, description_ar, capacity_target, accent_color, crest_image, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved')
  `);

  insertClassroom.run(
    'wheeler-1',
    'Wheeler 1',
    'ويلر ١',
    'Independent competition arena for Wheeler 1 students, leaders, and committees.',
    'ساحة المنافسة المستقلة لطلاب فصل ويلر ١ والقادة واللجان.',
    22,
    '#65C9AE',
    '/src/assets/images/crest_wheeler_one_1796411813010.jpg',
  );

  insertClassroom.run(
    'wheeler-2',
    'Wheeler 2',
    'ويلر ٢',
    'Independent competition arena for Wheeler 2 students, leaders, and committees.',
    'ساحة المنافسة المستقلة لطلاب فصل ويلر ٢ والقادة واللجان.',
    22,
    '#8B83D9',
    '/src/assets/images/crest_wheeler_two_1796411812744.jpg',
  );

  insertClassroom.run(
    'wheeler-3',
    'Wheeler 3',
    'ويلر ٣',
    'Independent competition arena for Wheeler 3 students, leaders, and committees.',
    'ساحة المنافسة المستقلة لطلاب فصل ويلر ٣ والقادة واللجان.',
    22,
    '#F2C66D',
    '/src/assets/images/crest_wheeler_three_1796411813579.jpg',
  );

  // Sync legacy accent colors to official CLASS CHAMPIONS palette
  db.prepare(`UPDATE classrooms SET accent_color = '#65C9AE' WHERE slug = 'wheeler-1' AND accent_color = '#53E0AD'`).run();
  db.prepare(`UPDATE classrooms SET accent_color = '#8B83D9' WHERE slug = 'wheeler-2' AND accent_color = '#38BDF8'`).run();
  db.prepare(`UPDATE classrooms SET accent_color = '#F2C66D' WHERE slug = 'wheeler-3' AND accent_color = '#FBBF24'`).run();

  // 2. Default Positions
  const insertPosition = db.prepare(`
    INSERT OR IGNORE INTO positions (key, name_en, name_ar, description_en, description_ar, responsibilities_en, responsibilities_ar, is_exclusive)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertPosition.run(
    'class_monitor',
    'Class Monitor',
    'أمين الفصل',
    'Leads classroom coordination, represents students, and supports classroom harmony.',
    'يقود تنسيق الفصل ويمثل الطلاب ويدعم الانضباط والروح الجماعية.',
    'Coordinate classroom meetings, communicate student feedback, and model leadership.',
    'تنسيق اجتماعات الفصل ونقل مقترحات الطلاب وتمثيل القدوة القيادية.',
    1,
  );
  insertPosition.run(
    'assistant_monitor',
    'Assistant Monitor',
    'أمين مساعد',
    'Supports the Class Monitor and oversees daily readiness and peer support.',
    'يساند أمين الفصل ويتابع الجاهزية اليومية ودعم الزملاء.',
    'Assist with attendance readiness, substitute for the monitor, and support committees.',
    'المساعدة في التنظيم اليومي والنيابة عن أمين الفصل ودعم عمل اللجان.',
    1,
  );
  insertPosition.run(
    'reporter',
    'Reporter',
    'مقرر',
    'Coordinates specialized committee initiatives and documents classroom activities.',
    'ينسق مبادرات اللجنة المتخصصة ويوثق أنشطة الفصل.',
    'Lead committee tasks, track participation, and coordinate events with teachers.',
    'قيادة مهام اللجنة ومتابعة المشاركات وتنسيق الفعاليات مع المعلمين.',
    0,
  );

  // 3. Default Reporter Committees
  const insertCommittee = db.prepare(`
    INSERT OR IGNORE INTO committees (key, name_en, name_ar, description_en, description_ar, responsibilities_en, responsibilities_ar)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertCommittee.run(
    'scientific',
    'Scientific Committee',
    'المقرر العلمي',
    'Organizes science fairs, study circles, and academic peer-mentoring.',
    'تنظم المسابقات العلمية وحلقات المذاكرة والدعم الأكاديمي بين الطلاب.',
    'Coordinate STEM quizzes, knowledge challenges, and study guides.',
    'تنسيق المسابقات العلمية وتحديات المعرفة ومبادرات التفوق الدراسي.',
  );
  insertCommittee.run(
    'cultural',
    'Cultural Committee',
    'المقرر الثقافي',
    'Drives reading clubs, debates, writing, and school cultural events.',
    'تقود أندية القراءة والمناظرات والكتابة والفعاليات الثقافية.',
    'Host reading challenges, morning assemblies, and literary competitions.',
    'تنظيم تحديات القراءة والإذاعة المدرسية والمسابقات الأدبية.',
  );
  insertCommittee.run(
    'social',
    'Social Committee',
    'المقرر الاجتماعي',
    'Builds teamwork, welcoming culture, volunteering, and peer support.',
    'تعزز العمل الجماعي وروح التعاون والمبادرات التطوعية.',
    'Welcome new peers, organize volunteering drives, and foster teamwork.',
    'الترحيب بالزملاء وتنظيم المبادرات التطوعية وتعزيز روح الفريق.',
  );
  insertCommittee.run(
    'sports',
    'Sports Committee',
    'المقرر الرياضي',
    'Coordinates athletic tournaments, fitness challenges, and fair play.',
    'تشرف على البطولات الرياضية وتحديات اللياقة والروح الرياضية.',
    'Organize classroom matches, relay events, and sportsmanship tracking.',
    'تنظيم المنافسات الرياضية ومتابعة الروح الرياضية في الأنشطة.',
  );
  insertCommittee.run(
    'artistic',
    'Artistic / Technical Committee',
    'المقرر الفني',
    'Leads design, creative projects, classroom aesthetics, and media.',
    'تبدع في التصميم والمشاريع الفنية وتجميل الفصل والإعلام الطلابي.',
    'Create visual boards, digital presentations, and artistic showcase projects.',
    'إعداد اللوحات الإبداعية والعروض التقنية والمشاريع الفنية.',
  );

  // 4. Default Achievements
  const insertAchievement = db.prepare(`
    INSERT OR IGNORE INTO achievements (key, name_en, name_ar, description_en, description_ar, icon, condition_type, condition_value, is_auto)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const defaultAchievements = [
    ['first_achievement', 'First Achievement', 'الإنجاز الأول', 'Earned your very first points transaction.', 'حصلت على أول رصيد نقاط لك في المنصة.', 'sparkles', 'first_points', 1, 1],
    ['active_student', 'Active Student', 'طالب نشط', 'Reached 50 total points through consistent participation.', 'وصلت إلى 50 نقطة بالمشاركة المستمرة.', 'flame', 'min_points', 50, 1],
    ['achiever_tier', 'Achiever', 'متفوق', 'Reached 100 total points in competition.', 'وصلت إلى 100 نقطة في المنافسة.', 'award', 'min_points', 100, 1],
    ['classroom_hero', 'Classroom Hero', 'بطل الفصل', 'Reached 200 total points and Champion tier.', 'وصلت إلى 200 نقطة ومستوى البطل.', 'shield', 'min_points', 200, 1],
    ['legend_status', 'Legend', 'أسطورة الفصل', 'Reached 350+ total points.', 'وصلت إلى 350 نقطة فأكثر.', 'crown', 'min_points', 350, 1],
    ['top_ten', 'Top Ten Student', 'ضمن أفضل عشرة', 'Placed inside the Top 10 of your classroom leaderboard.', 'دخلت قائمة أفضل 10 طلاب في فصلك.', 'trending-up', 'top_classroom_rank', 10, 1],
    ['top_three', 'Top Three Champion', 'أحد الثلاثة الأوائل', 'Reached the Top 3 podium in your classroom.', 'صعدت إلى منصة التتويج ضمن الثلاثة الأوائل في فصلك.', 'trophy', 'top_classroom_rank', 3, 1],
    ['weekly_winner', 'Weekly Winner', 'بطل الأسبوع', 'Awarded by teachers for standout weekly excellence.', 'يمنحه المعلم للطالب المتميز أسبوعياً.', 'calendar', 'manual', 0, 0],
    ['helping_hand', 'Helping Hand', 'يد العون', 'Recognized for supporting classmates and teamwork.', 'تقدير لمساعدة الزملاء وروح التعاون.', 'heart-handshake', 'manual', 0, 0],
    ['science_star', 'Science Star', 'نجم العلوم', 'Awarded for excellence in scientific challenges.', 'تقدير للتميز في الأنشطة والتحديات العلمية.', 'atom', 'manual', 0, 0],
    ['creative_mind', 'Creative Mind', 'عقل مبدع', 'Awarded for artistic or technical creativity.', 'تقدير للإبداع الفني والتقني.', 'palette', 'manual', 0, 0],
    ['sports_champion', 'Sports Champion', 'بطل الرياضة', 'Awarded for athletic spirit and participation.', 'تقدير للتميز والمشاركة الرياضية.', 'medal', 'manual', 0, 0],
    ['perfect_commitment', 'Perfect Commitment', 'التزام مثالي', 'Completed at least 3 classroom challenges.', 'أتممت 3 تحديات صفية بنجاح.', 'check-circle', 'completed_challenges', 3, 1],
  ] as const;

  for (const row of defaultAchievements) {
    insertAchievement.run(...row);
  }

  // 5. Default System Settings (safe insert-if-missing)
  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO system_settings (key, value_json) VALUES (?, ?)
  `);
  insertSetting.run(
    'registration_settings',
    JSON.stringify({ isOpen: true, startDate: null, endDate: null }),
  );
  insertSetting.run('level_thresholds', JSON.stringify(DEFAULT_LEVELS));
  insertSetting.run(
    'points_rules',
    JSON.stringify({ allowNegativePoints: false, allowNegativeCoins: false, maxSingleTransaction: 1000 }),
  );

  // 6. Seed salted scrypt hash of default teacher registration code ONLY if none exist
  const codeCount = db.prepare(`SELECT COUNT(*) AS count FROM teacher_invitation_codes`).get() as { count: number };
  if (codeCount.count === 0) {
    // Salted scrypt hash generated offline; plaintext code is never stored in source or DB
    const defaultHashedCode =
      '98161f9eb4e6ce9df93e30b7b61ed74a:045712e08f1c12881b50ddfa6b603f197e9b38692f5085287974abe81c07a99768da6c9440dd007d19f6c37a81397659b72c8478e388c143a10175163a049c71';
    db.prepare(`
      INSERT INTO teacher_invitation_codes (code_hash, label, is_active, max_uses)
      VALUES (?, ?, 1, NULL)
    `).run(defaultHashedCode, 'Default Faculty Code (2027)');
  }
}

export function withTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback error if transaction already closed
    }
    throw err;
  }
}
