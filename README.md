# Momentum 2.0 — Personal Operating System

A modern, offline-first **Personal Operating System & RPG Progression Engine** built with **React 19, TypeScript (strict), Vite, Tailwind CSS v4, Zustand, Recharts, Motion, and Lucide Icons**, plus an **optional FastAPI + SQLAlchemy + OpenAI-compatible/Ollama AI backend** in `server/`.

- **Live Web App (GitHub Pages):** https://arteshman.github.io/habit-tracker/
- **Android APK (direct install):** https://github.com/ARTESHMAN/habit-tracker/releases/download/android-latest/Momentum.apk

---

## Architecture

```text
├── src/
│   ├── core/          # constants, schema v4, zero-loss migrations (v2/v3 -> v4), Gregorian↔Jalali date math, i18n
│   ├── engine/        # pure TypeScript business logic: planner, habits, rpg (idempotent XP)
│   ├── services/      # export (.ics / JSON / CSV), audio chimes, optional AI proxy client
│   ├── store/         # Zustand store with undo stack & safe localStorage persistence
│   ├── components/    # AppShell, editorial UI primitives, TaskModal
│   ├── views/         # 14 views (Dashboard, Tasks, Habits, Planner, Calendar, Focus, Projects, Goals, Skills, RPG, Analytics, Journal, AI Assistant, Settings)
│   └── styles/        # Tailwind CSS v4 + Obsidian Editorial design tokens
├── server/            # Optional FastAPI + SQLAlchemy + Ollama/OpenAI-compatible AI proxy (Docker-ready)
├── public/            # PWA manifest, service worker, PNG app icons
├── tests/             # Vitest unit tests
└── .github/workflows/ # GitHub Pages deploy + Capacitor 7 Android APK builder
```

---

## Zero-Loss Data Migration

On boot, Momentum 2.0 automatically checks (in order):
1. `momentum_os_v4`
2. `momentum_os_v3` (previous ES Modules version — saved to `momentum_backup_pre_v4`)
3. `study_habit_planner_v2` (original legacy version — saved to `momentum_backup_pre_v4`)

All tasks, deadlines, completed sessions, locked sessions, habit histories, XP ledgers, and capacities migrate cleanly without data loss.

---

## Local Development

```bash
npm install
npm run dev        # Start Vite dev server
npm run typecheck  # Strict TypeScript check
npm run lint       # ESLint check
npm test           # Vitest unit tests
npm run build      # Production build -> dist/
```

---

## Optional FastAPI & AI Backend (`server/`)

The frontend works **100% offline without any backend or API key**. When you want LLM-powered natural language habit parsing, goal-to-plan generation, and weekly schedule audits:

```bash
cd server
cp .env.example .env
# Edit AI_BASE_URL / AI_MODEL / AI_API_KEY (supports local Ollama or any OpenAI-compatible API)
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

Then enter `http://localhost:8000` (or your hosted HTTPS URL) under **Settings → Optional FastAPI / AI Backend**. API keys stay strictly on the server and are never exposed in frontend code.

---

## Deployment

- **GitHub Pages:** `.github/workflows/deploy-pages.yml` automatically builds `dist/` and deploys on push to `main`.
- **Android APK:** `.github/workflows/build-apk.yml` bundles `dist/` into a Capacitor 7 offline Android APK with dark system bars and Android 15/16 edge-to-edge inset padding, publishing `Momentum.apk` to the `android-latest` GitHub Release.

## License

MIT
