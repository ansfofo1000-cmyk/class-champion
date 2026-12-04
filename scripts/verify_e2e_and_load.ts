import assert from 'node:assert/strict';

const BASE = 'http://localhost:3000';

async function req(path: string, opts: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'ClassChampions',
    ...(opts.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

async function run() {
  console.log('1. Testing Health & Initial Seeding...');
  const health = await req('/api/health');
  assert.equal(health.status, 200);

  const overview0 = await req('/api/overview');
  assert.equal(overview0.status, 200);
  assert.equal(overview0.json.classrooms.length, 3);
  assert.deepEqual(
    overview0.json.classrooms.map((c: any) => c.slug),
    ['wheeler-1', 'wheeler-2', 'wheeler-3'],
  );

  console.log('2. Testing First-Run Admin Setup...');
  const adminStatus = await req('/api/auth/admin-status');
  assert.equal(adminStatus.status, 200);
  assert.equal(adminStatus.json.needsSetup, true);

  const adminSetup = await req('/api/auth/setup-admin', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Principal Admin',
      email: 'admin@test.local',
      password: 'AdminPassword123!',
      confirmPassword: 'AdminPassword123!',
    }),
  });
  assert.equal(adminSetup.status, 201);
  const adminToken = adminSetup.json.token;

  // Duplicate setup must be blocked
  const dupAdmin = await req('/api/auth/setup-admin', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Hacker Admin',
      email: 'hacker@test.local',
      password: 'Password123!',
      confirmPassword: 'Password123!',
    }),
  });
  assert.equal(dupAdmin.status, 403);

  console.log('3. Testing Unified Student Registration (Wheeler 1, 2, 3) & RBAC...');
  const st1 = await req('/api/auth/register-student', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Ahmed WheelerOne',
      email: 'ahmed.w1@test.local',
      password: 'StudentPass123',
      confirmPassword: 'StudentPass123',
      classroomSlug: 'wheeler-1',
      positionKey: 'reporter',
      committeeKey: 'scientific',
      role: 'admin', // Attempted privilege escalation must be ignored!
    }),
  });
  assert.equal(st1.status, 201);
  assert.equal(st1.json.user.role, 'student');
  assert.equal(st1.json.user.studentProfile.points, 0);
  assert.equal(st1.json.user.studentProfile.coins, 0);
  assert.equal(st1.json.redirectTo, '/classrooms/wheeler-1');
  const st1Token = st1.json.token;
  const st1Id = st1.json.user.id;

  const st2 = await req('/api/auth/register-student', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Sara WheelerTwo',
      email: 'sara.w2@test.local',
      password: 'StudentPass123',
      confirmPassword: 'StudentPass123',
      classroomSlug: 'wheeler-2',
      positionKey: 'class_monitor',
    }),
  });
  assert.equal(st2.status, 201);
  const st2Id = st2.json.user.id;

  // Duplicate email check
  const dupEmail = await req('/api/auth/register-student', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Dup',
      email: 'ahmed.w1@test.local',
      password: 'StudentPass123',
      confirmPassword: 'StudentPass123',
      classroomSlug: 'wheeler-1',
    }),
  });
  assert.equal(dupEmail.status, 409);

  // Student RBAC checks
  assert.equal((await req('/api/teacher/dashboard', {}, st1Token)).status, 403);
  assert.equal((await req('/api/admin/dashboard', {}, st1Token)).status, 403);
  assert.equal(
    (
      await req(
        '/api/teacher/points',
        { method: 'POST', body: JSON.stringify({ studentId: st1Id, amount: 100, reason: 'Self' }) },
        st1Token,
      )
    ).status,
    403,
  );

  console.log('4. Testing Secure Teacher Registration (teach2027) & Approval...');
  const badTeacher = await req('/api/auth/register-teacher', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Bad Teacher',
      email: 'bad.t@test.local',
      password: 'TeacherPass123',
      confirmPassword: 'TeacherPass123',
      specialization: 'Math',
      accessCode: 'wrongcode',
    }),
  });
  assert.equal(badTeacher.status, 403);

  const goodTeacher = await req('/api/auth/register-teacher', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Mr. Tariq',
      email: 'tariq@test.local',
      password: 'TeacherPass123',
      confirmPassword: 'TeacherPass123',
      specialization: 'Science',
      accessCode: 'teach2027',
    }),
  });
  assert.equal(goodTeacher.status, 201);
  assert.equal(goodTeacher.json.user.role, 'teacher');
  assert.equal(goodTeacher.json.user.status, 'pending');
  const teacherToken = goodTeacher.json.token;
  const teacherId = goodTeacher.json.user.id;

  // Pending teacher blocked from teacher portal APIs
  assert.equal((await req('/api/teacher/dashboard', {}, teacherToken)).status, 403);

  // Admin approves teacher and assigns ONLY Wheeler 1 (id=1)
  const approveRes = await req(
    `/api/admin/teachers/${teacherId}/approve`,
    { method: 'POST', body: JSON.stringify({ classroomIds: [1] }) },
    adminToken,
  );
  assert.equal(approveRes.status, 200);

  console.log('5. Testing Classroom Isolation, Points/Coins, Idempotency & Concurrency...');
  // Teacher cannot manage Wheeler 2 student
  const unauthPoints = await req(
    '/api/teacher/points',
    {
      method: 'POST',
      body: JSON.stringify({ studentId: st2Id, amount: 10, type: 'add', reason: 'Unauthorized' }),
    },
    teacherToken,
  );
  assert.equal(unauthPoints.status, 403);

  // Negative balance rejection
  const negBal = await req(
    '/api/teacher/points',
    {
      method: 'POST',
      body: JSON.stringify({ studentId: st1Id, amount: 10, type: 'deduct', reason: 'Should fail' }),
    },
    teacherToken,
  );
  assert.equal(negBal.status, 400);

  // Add +30 points with idempotency key
  const idemKey = `idem_${Date.now()}`;
  const add1 = await req(
    '/api/teacher/points',
    {
      method: 'POST',
      headers: { 'X-Idempotency-Key': idemKey },
      body: JSON.stringify({
        studentId: st1Id,
        amount: 30,
        type: 'add',
        category: 'academic_excellence',
        reason: 'Science lab leadership',
      }),
    },
    teacherToken,
  );
  assert.equal(add1.status, 200);
  assert.equal(add1.json.newBalance, 30);

  // Duplicate submission with same idempotency key returns duplicate: true without adding twice
  const addDup = await req(
    '/api/teacher/points',
    {
      method: 'POST',
      headers: { 'X-Idempotency-Key': idemKey },
      body: JSON.stringify({
        studentId: st1Id,
        amount: 30,
        type: 'add',
        category: 'academic_excellence',
        reason: 'Science lab leadership',
      }),
    },
    teacherToken,
  );
  assert.equal(addDup.status, 200);
  assert.equal(addDup.json.duplicate, true);

  // Concurrent transactions: 10 parallel +5 points updates -> must equal 30 + 50 = 80
  const concurrentResults = await Promise.all(
    Array.from({ length: 10 }, (_, idx) =>
      req(
        '/api/teacher/points',
        {
          method: 'POST',
          body: JSON.stringify({
            studentId: st1Id,
            amount: 5,
            type: 'add',
            category: 'teamwork',
            reason: `Concurrent step ${idx}`,
          }),
        },
        teacherToken,
      ),
    ),
  );
  assert.ok(concurrentResults.every((r) => r.status === 200));

  const studentDash = await req('/api/student/dashboard', {}, st1Token);
  assert.equal(studentDash.status, 200);
  assert.equal(studentDash.json.profile.points, 80);
  assert.equal(studentDash.json.levelProgress.currentLevel.key, 'active_student');
  assert.ok(studentDash.json.earnedAchievements.length >= 2);
  assert.ok(studentDash.json.unreadCount > 0);

  // Strict classroom isolation checks:
  // 1) Guest cannot access private classroom dashboard or overall leaderboard
  assert.equal((await req('/api/classrooms/wheeler-2')).status, 401);
  assert.equal((await req('/api/leaderboard/overall')).status, 401);

  // 2) Wheeler 1 student can access Wheeler 1 dashboard & reports, but gets 403 on Wheeler 2
  const w1AsSt1 = await req('/api/classrooms/wheeler-1', {}, st1Token);
  assert.equal(w1AsSt1.status, 200);
  assert.ok(w1AsSt1.json.leaderboard.some((s: any) => s.id === st1Id));
  assert.ok(w1AsSt1.json.analytics?.pointsProgression?.length > 0);
  assert.equal((await req('/api/classrooms/wheeler-2', {}, st1Token)).status, 403);
  assert.equal((await req('/api/classrooms/wheeler-2/reports', {}, st1Token)).status, 403);
  assert.equal((await req('/api/leaderboard/overall?classroom=wheeler-2', {}, st1Token)).status, 403);

  // 3) Teacher assigned only to Wheeler 1 gets 403 on Wheeler 2
  assert.equal((await req('/api/classrooms/wheeler-1', {}, teacherToken)).status, 200);
  assert.equal((await req('/api/classrooms/wheeler-2', {}, teacherToken)).status, 403);

  // 4) Admin can access Wheeler 2, and Wheeler 2 leaderboard must NOT contain Wheeler 1 student
  const w2 = await req('/api/classrooms/wheeler-2', {}, adminToken);
  assert.equal(w2.status, 200);
  assert.ok(!w2.json.leaderboard.some((s: any) => s.id === st1Id));

  console.log('6. Testing Reversible Student Archival & Registration Closure...');
  const archRes = await req(
    `/api/admin/students/${st2Id}/status`,
    { method: 'POST', body: JSON.stringify({ status: 'archived', reason: 'Transferred school' }) },
    adminToken,
  );
  assert.equal(archRes.status, 200);
  const w2AfterArch = await req('/api/classrooms/wheeler-2', {}, adminToken);
  assert.equal(w2AfterArch.status, 200);
  assert.equal(w2AfterArch.json.stats.studentCount, 0);
  assert.equal(w2AfterArch.json.classroom.availableCapacity, w2AfterArch.json.classroom.capacityTarget);

  await req(
    '/api/admin/registration-settings',
    { method: 'PUT', body: JSON.stringify({ isOpen: false }) },
    adminToken,
  );
  const closedReg = await req('/api/auth/register-student', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Blocked Student',
      email: 'blocked@test.local',
      password: 'Password123',
      confirmPassword: 'Password123',
      classroomSlug: 'wheeler-1',
    }),
  });
  assert.equal(closedReg.status, 403);

  console.log('7. Running Load Test (120 concurrent requests)...');
  const endpoints: Array<{ path: string; token?: string }> = [
    { path: '/api/overview' },
    { path: '/api/classrooms/wheeler-1', token: st1Token },
    { path: '/api/leaderboard/overall', token: adminToken },
    { path: '/api/teachers/directory' },
  ];
  const durations: number[] = [];
  let errors = 0;
  const loadStart = performance.now();
  await Promise.all(
    Array.from({ length: 120 }, async (_, i) => {
      const target = endpoints[i % endpoints.length];
      const t0 = performance.now();
      const res = await req(target.path, {}, target.token);
      durations.push(performance.now() - t0);
      if (res.status >= 400) errors++;
    }),
  );
  const totalMs = performance.now() - loadStart;
  durations.sort((a, b) => a - b);
  const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
  const median = durations[Math.floor(durations.length / 2)];
  const p95 = durations[Math.floor(durations.length * 0.95)];
  const rps = (120 / (totalMs / 1000)).toFixed(1);

  console.log(
    `Load Test Results (120 concurrent requests): errors=${errors}, avg=${avg.toFixed(1)}ms, median=${median.toFixed(1)}ms, p95=${p95.toFixed(1)}ms, rps=${rps}`,
  );
  assert.equal(errors, 0);

  console.log('8. Testing Additional Admin Registration & Invite Code Isolation...');
  // Teacher code must NOT allow admin registration
  const teacherCodeAsAdmin = await req('/api/auth/register-admin', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Escalated Teacher',
      email: 'esc@test.local',
      password: 'AdminPassword123!',
      confirmPassword: 'AdminPassword123!',
      accessCode: 'teach2027',
    }),
  });
  assert.equal(teacherCodeAsAdmin.status, 403);

  // Missing code must be rejected once an admin exists
  const missingCodeAdmin = await req('/api/auth/register-admin', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'No Code Admin',
      email: 'nocode@test.local',
      password: 'AdminPassword123!',
      confirmPassword: 'AdminPassword123!',
    }),
  });
  assert.equal(missingCodeAdmin.status, 403);

  // Create a single-use admin invitation code via admin portal API
  const createAdmCode = await req(
    '/api/admin/admin-invitation-codes',
    {
      method: 'POST',
      body: JSON.stringify({ label: 'Vice Principal E2E', maxUses: 1 }),
    },
    adminToken,
  );
  assert.equal(createAdmCode.status, 201);
  const plainAdminCode = createAdmCode.json.plainCode;
  assert.ok(plainAdminCode && plainAdminCode.length >= 8);

  // Student cannot create admin invitation codes (RBAC)
  assert.equal(
    (
      await req(
        '/api/admin/admin-invitation-codes',
        { method: 'POST', body: JSON.stringify({ label: 'Hack', maxUses: 1 }) },
        st1Token,
      )
    ).status,
    403,
  );

  // Valid admin invitation code succeeds
  const secondAdmin = await req('/api/auth/register-admin', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Vice Principal Admin',
      email: 'vp.admin@test.local',
      password: 'AdminPassword123!',
      confirmPassword: 'AdminPassword123!',
      accessCode: plainAdminCode,
    }),
  });
  assert.equal(secondAdmin.status, 201);
  assert.equal(secondAdmin.json.user.role, 'admin');
  assert.equal(secondAdmin.json.redirectTo, '/classes');

  // Reusing a single-use admin invitation code must be rejected
  const reusedAdmCode = await req('/api/auth/register-admin', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Third Admin',
      email: 'third.admin@test.local',
      password: 'AdminPassword123!',
      confirmPassword: 'AdminPassword123!',
      accessCode: plainAdminCode,
    }),
  });
  assert.equal(reusedAdmCode.status, 403);

  console.log('ALL E2E, RBAC, CONCURRENCY, AND LOAD TESTS PASSED!');
}

run().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
