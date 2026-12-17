# OrderKing Time Tracker

Full-stack employee time tracking platform built with **Expo React Native**, **Fastify**, **Supabase (PostgreSQL + Auth + Storage + Realtime)**, and **React + Vite + Tailwind CSS**.

## Project Structure

- `supabase/` — PostgreSQL schema (`001_schema.sql`) and Row-Level Security + Storage policies (`002_rls_and_storage.sql`)
- `backend/` — Node.js + Fastify + TypeScript + Zod REST API & database seed script
- `dashboard/` — React + Vite + Tailwind CSS Admin Dashboard (with Supabase Realtime Live Board)
- `mobile/` — Expo React Native + TypeScript mobile time clock app

## Quick Start

1. **Supabase Setup**
   - Open your Supabase project's **SQL Editor** and run [`supabase/001_schema.sql`](./supabase/001_schema.sql).
   - Run [`supabase/002_rls_and_storage.sql`](./supabase/002_rls_and_storage.sql).
2. **Backend API (`/backend`)**
   - See [`backend/README.md`](./backend/README.md) to configure `.env`, run tests, seed 6 users + 2 weeks of data (`npm run seed`), and start the server (`npm run dev`).
3. **Admin Dashboard (`/dashboard`)**
   - See [`dashboard/README.md`](./dashboard/README.md) to configure `.env` and start `npm run dev`.
4. **Mobile App (`/mobile`)**
   - See [`mobile/README.md`](./mobile/README.md) to configure `.env` and launch Expo (`npm start`).

## Test Credentials (after running `backend` seed)

| Role | Email | Password |
|---|---|---|
| Admin / Manager | `admin@orderking.dev` | `Admin123!` |
| Employee | `employee@orderking.dev` | `Employee123!` |

## Video Deliverables

- **Application Walkthrough (4–5 min, MP4)**: _Add link here before submitting_
- **Strength Showcase — Dashboard (2–3 min, MP4)**: _Add link here before submitting_
