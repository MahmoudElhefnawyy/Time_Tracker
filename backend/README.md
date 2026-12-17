# Time Tracker — Backend API

Fastify + TypeScript + Zod + Supabase REST API.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Supabase credentials:
   ```bash
   cp .env.example .env
   ```
   Required variables:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
3. Make sure you have executed `../supabase/001_schema.sql` and `../supabase/002_rls_and_storage.sql` in your Supabase SQL Editor.
4. Seed test accounts, 2 weeks of shifts, time entries (with overtime & late arrivals), and live entries:
   ```bash
   npm run seed
   ```
5. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start Fastify API with hot reload (`http://localhost:4000`)
- `npm run build` — Compile TypeScript to `dist/`
- `npm run typecheck` — Run `tsc --noEmit`
- `npm test` — Run Vitest unit & API contract tests
- `npm run seed` — Populate Supabase Auth users, profiles, shifts, entries, and breaks

## API Overview

- **Auth**: `POST /auth/register`, `POST /auth/login`, `POST /auth/forgot-password`, `GET /auth/me`, `POST /auth/avatar`
- **Shifts**: `GET /shifts/my`, `GET /shifts`, `POST /shifts`, `PATCH /shifts/:id`
- **Time Entries & Breaks**: `POST /time-entries/clock-in`, `POST /time-entries/clock-out`, `POST /time-entries/:id/breaks`, `PATCH /breaks/:id/end`, `GET /time-entries/my`, `GET /time-entries`, `PATCH /time-entries/:id`, `PATCH /time-entries/:id/approve`
- **Reports**: `GET /reports/summary`, `GET /reports/export`
- **Reference**: `GET /employees`, `GET /break-rules`, `GET /health`
