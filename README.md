# 365×13h Productivity & 200-School CRM Tracker

Fast, mobile-first **PWA (Progressive Web App)** built with **React + Tailwind + Node.js + SQLite** (`node:sqlite`), ready for **Android** and **VPS deployment**, with **Gemini AI** productivity coaching.

## Features
- **Hourly & Clubbed-Hour Tracking**: Log every single hour or club 2–5+ hours (e.g., `9:00 AM – 12:00 PM`) into one focused block.
- **Consistency Reviews**: Instant analytics for **Today (1d)**, **7 Days**, **10 Days**, **15 Days**, **30 Days**, and a **365-Day Heatmap** + **265-Day Marathon** progress bar.
- **200-School CRM Pipeline**: Track schools from `Lead` → `Contacted` → `Demo Scheduled` → `Demo Done` → `Negotiation` → `Closed Won`.
- **Gemini AI Coach**: Connect your Gemini API key in **Settings** (or `.env`) to generate personalized End-of-Day, Weekly, 10-Day, 15-Day, and Monthly coaching reports.
- **Android PWA**: Installable directly from Chrome on Android ("Add to Home Screen").

## Quick Start (Local)
```bash
npm install
npm run build
node server/index.js
```
Open `http://localhost:3000`.

## VPS Deployment (Ubuntu / Debian)
1. Install Node.js 22+ (`curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs`).
2. Copy this folder to your VPS, then run:
   ```bash
   npm install
   npm run build
   cp .env.example .env
   # Optionally edit .env to set PORT, APP_TIMEZONE, GEMINI_API_KEY, and APP_PIN
   npm i -g pm2
   pm2 start ecosystem.config.cjs
   pm2 save
   ```
3. Put **Nginx + Certbot (HTTPS)** in front of `localhost:3000` so your Android APK (and Chrome PWA) connects securely over `https://`.
