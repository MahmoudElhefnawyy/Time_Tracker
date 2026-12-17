# Time Tracker — Admin Web Dashboard

React + Vite + TypeScript + Tailwind CSS admin dashboard featuring Supabase Realtime live attendance tracking, time-entry approvals & corrections, weekly shift planning, and CSV reporting.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Supabase URL, anon key, and backend API URL:
   ```bash
   cp .env.example .env
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Sign in at `http://localhost:5173` using an admin account (e.g. `admin@orderking.dev` / `Admin123!` after seeding).

## Features

- **Live Clocked-In Board**: Subscribes to `time_entries` and `breaks` via Supabase Realtime to show active employees, break state, and live elapsed shift timers.
- **KPI Overview**: Clocked in now, weekly worked hours, overtime hours, late arrivals today, and quick pending approvals.
- **Time Entries Management**: Filter by employee, date, or status; correct timestamps with mandatory audit notes; approve completed entries.
- **Weekly Shift Planner & Reports**: Create/edit/cancel shifts on a 7-day employee grid; view day/week/month summaries and export CSV reports (stored in Supabase Storage `exports` bucket).
- **Dark / Light Theme**: Persisted theme toggle in sidebar.
