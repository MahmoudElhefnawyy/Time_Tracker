# Time Tracker — Mobile App

Expo SDK 52 + React Native + TypeScript employee time-clock application.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`:
   - Web / iOS simulator: `http://localhost:4000`
   - Android emulator: `http://10.0.2.2:4000`
   - Physical device (Expo Go): `http://<YOUR_LAN_IP>:4000`
3. Start Expo:
   ```bash
   npm start
   ```

## Features

- **Authentication**: Email/password login, registration, Supabase password reset email, JWT stored in `expo-secure-store`, automatic logout on token expiry.
- **Clock**: Large clock-in/clock-out button with live running timer, side-by-side planned shift vs. actual today comparison, break start/end with live break timer, in-app break policy & non-compliance warnings, pull-to-refresh.
- **Shifts**: Upcoming planned shifts with date, time window, location, and status.
- **History**: Past time entries grouped by Day or Week, worked hours, overtime, breaks, approval/correction status badges, and correction notes.
- **Profile**: Avatar upload to Supabase Storage, Light/Dark theme toggle, and Expo Notifications shift & break reminders.
