# Class Champions — أبطال الفصل

A full-stack, bilingual (Arabic RTL default + English LTR), dual-theme (Dark & Light) school competition, student leadership, and classroom management platform built for **Wheeler 1**, **Wheeler 2**, and **Wheeler 3**.

## Architecture & Runtime

- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router, Motion (Framer Motion), Recharts, Lucide React, Canvas Confetti.
- **Backend**: Express + TypeScript (`server.ts`, `server/`), Helmet security headers, `express-rate-limit`, `scrypt` password hashing, `HttpOnly` + CSRF-protected cookie sessions (with `Authorization: Bearer` support), and strict server-side Role-Based Access Control (RBAC).
- **Database**: Persistent embedded ACID database using Node.js 22 built-in `node:sqlite` (`data/class_champions.db`) with WAL mode, foreign keys, indexes, and `BEGIN IMMEDIATE` atomic transactions.
  - *Runtime Note*: In this sandbox container, a standalone MongoDB daemon and Python Django server are not installed, so the live full-stack server uses Node.js + Express + `node:sqlite` on port `3000` to deliver full persistent database transactions, RBAC, and real-time APIs out of the box. See `.env.example` for external `MONGODB_URI` / production scaling notes.

## Key Features

1. **Three Independent Classrooms**: Safe idempotent seeding for `Wheeler 1`, `Wheeler 2`, and `Wheeler 3` (`/classrooms/wheeler-1`, `/classrooms/wheeler-2`, `/classrooms/wheeler-3`) plus `/overall` combined dashboard. Extensible for additional classrooms by Administrators or authorized Teachers.
2. **Unified Registration & Security**:
   - Single `/register` entry supporting **Student Registration** (with classroom selection and optional leadership position / Reporter committee request) and **Teacher Registration** (protected by backend-validated access code `teach2027` via `TEACHER_REGISTRATION_CODE` env var or hashed invitation codes).
   - Teachers start in `pending` status until approved and assigned specific classrooms by an Administrator.
3. **Administrator Initialization**:
   - First-run admin account can be initialized either via the inline **First-Run Administrator Setup** form on `/login` (when `INITIAL_ADMIN_PASSWORD` is unset) or via `INITIAL_ADMIN_PASSWORD` in `.env` (which enforces a password change on first login).
4. **Points, Coins, Levels & Achievements**:
   - Separate Points and Coins balances with mandatory transaction reasons, categories, idempotency protection, atomic balance updates, and permanent audit trails.
   - Automatic level recalculation (`Beginner`, `Active Student`, `Achiever`, `Champion`, `Legend`) and automatic/manual achievement unlocking with in-app notifications.
5. **Reports & Exports**: Date-filtered analytics charts, CSV export (UTF-8 BOM for Arabic Excel support), and Print/PDF report generation.

## Local Setup

### Prerequisites
- Node.js 22+ (`node -v`)
- npm

### Manual Commands
```bash
cp .env.example .env
npm install
npm test
npm run build
npm run dev
```
Open `http://localhost:3000` in your browser.

### Windows Scripts
- Run `setup.bat` once to check Node.js, prepare `.env`, and install dependencies.
- Run `run.bat` to start the application on `http://localhost:3000`.

## Environment Variables (`.env.example`)
- `TEACHER_REGISTRATION_CODE`: Teacher access code validated strictly on the backend (defaults to hashed `teach2027` invitation code until rotated in the Admin Panel).
- `INITIAL_ADMIN_PASSWORD`: Optional one-time initial administrator password for headless setup (forces password update on first login).
- `SESSION_SECRET`: Cryptographic secret for HMAC session signing.

## Security & Known Limitations
- Passwords and invitation codes are hashed with salted `scrypt` and verified with `crypto.timingSafeEqual`.
- Rate limiting protects login, registration, and teacher code verification endpoints.
- Students cannot modify points, coins, roles, classrooms, or approve positions; teachers can only manage classrooms explicitly assigned to them by an administrator.
- **Scaling Note**: Embedded SQLite WAL handles 100–150 concurrent school users comfortably on a single node; for multi-instance horizontal scaling across multiple servers, migrate persistence to a shared cluster database (e.g., PostgreSQL or MongoDB replica set) with centralized Redis session storage.
