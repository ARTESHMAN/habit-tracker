# Momentum — Personal Operating System

A zero-dependency, offline-first **Personal Operating System** built with Vanilla HTML, CSS, and ES Modules. Combines the clarity of Linear/Notion with an anti-abuse RPG progression engine, dual Gregorian/Jalali calendar, smart study scheduler, habit tracking, focus timer, analytics, and personal journaling.

**No frameworks. No build step. No mandatory backend. Works directly on GitHub Pages.**

---

## Modules

- **Dashboard**: Customizable widget overview with daily progress, remaining capacity, priority tasks, upcoming deadlines, habits today, daily quests, focus stats, XP/level, and weekly progress chart.
- **Tasks & Deadlines**: Create, edit, archive, and delete tasks with priorities (P1–P4), categories, start dates, deadlines, estimated vs. actual time, subtasks, dependencies, recurrence (`daily`/`weekly`/`monthly`), notes, search/filtering, and **List + drag-and-drop Kanban** views.
- **Habit Engine**: Daily, weekly target, monthly target, and custom weekday habits. Supports binary, quantity, and time-based tracking, pause state, real consecutive & best streak math, 30-day success rates, notes, and 12-week heatmaps.
- **Smart Planner**: Pure half-hour integer scheduling engine that respects task priorities, deadlines, dependencies, per-weekday capacities, date overrides (including `0h` unavailable days), blocking calendar events, locked sessions, configurable breaks, and work hours. Preserves **all completed & locked sessions**, warns explicitly on impossible schedules, explains every decision, and supports rescheduling missed sessions.
- **Calendar**: **Month, Week, and Day** views with built-in **Gregorian & Jalali (Solar Hijri)** dual display and toggle, one-off & recurring events, drag-and-drop rescheduling, filtering, day inspection, capacity overrides, and RFC 5545 `.ics` export.
- **Focus Engine**: Persistent Pomodoro (`Focus` / `Short Break` / `Long Break`) & Stopwatch modes that keep ticking across view changes, link to active tasks to log real study time, track distractions, play Web Audio completion chimes, support fullscreen mode, and record session history.
- **RPG Progression**: Global XP, level curve, skill-specific XP, daily/weekly/monthly quests, achievements, Boss Fights for major goals, streak bonuses, and an **idempotent anti-abuse XP ledger** with daily caps so toggling tasks cannot farm duplicate XP.
- **Skills & Learning**: Custom skills, current/target levels, prerequisites, learning roadmaps, external resources, linked tasks/projects, and study time tracking.
- **Projects**: Status management (`active`, `on_hold`, `completed`, `archived`), deadlines, milestones, linked tasks, progress bars, and tracked time.
- **Goals**: Monthly, quarterly, and yearly goals with milestones, dependencies, linked projects/skills, and deadline warnings.
- **Analytics**: Day / Week / Month / Year reports comparing periods, study & focus trend chart, workload by category, 12-week productivity heatmap, skill progression, planned vs. actual time, and **CSV + JSON export**.
- **Journal & Knowledge Base**: Daily journal, weekly/monthly reviews, personal notes linked to tasks/projects, tags, mood tracking, wins/reflections, and full-text search.
- **Settings & Data Center**: Themes (`Dark`, `Midnight`, `Forest`, `Light`), accent color presets, **English (LTR) & Persian (RTL)** language support, Gregorian/Jalali calendar preference, 12/24h clock, sound & notification preferences, customizable XP rules, integrity checks, JSON import **with preview**, auto-backups, and optional Firebase sync with conflict detection.

---

## Architecture

```text
habit-tracker-main/
├── index.html          # App shell & navigation
├── manifest.json       # PWA manifest
├── sw.js               # Offline Service Worker
├── css/                # variables, base, layout, components, responsive
├── js/
│   ├── app.js          # ES Module bootstrap, router, shared rewards, shortcuts
│   ├── core/           # constants, events, schema, migrations, storage, state, i18n
│   ├── utils/          # date (Gregorian↔Jalali), format, dom
│   ├── services/       # backup (JSON/CSV), export (.ics), sync (Firebase), notifications, audio
│   ├── engine/         # planner, habits, rpg (pure testable logic)
│   └── modules/        # 13 independent UI modules
└── tests/              # Automated Node.js unit tests (zero dependencies)
```

---

## Backward Compatibility & Data Safety

- Existing legacy data stored under `localStorage["study_habit_planner_v2"]` is **automatically migrated** to schema v3 (`momentum_os_v3`) on first load.
- An untouched pre-migration snapshot is saved under `momentum_backup_pre_v3`.
- Deleting items supports **Undo** from the topbar or toast notification.
- JSON imports validate structure and show a **preview summary** before overwriting local data.
- **Firebase Security Notice**: Optional Firebase sync is completely unnecessary for local use. A Sync Path Key is **not** authentication — configure Firebase Authentication and Database Security Rules before syncing sensitive data.

---

## Quick Start

ES Modules require an HTTP origin (GitHub Pages or any local server):

```bash
python3 -m http.server 8000
# Open http://localhost:8000
```

Or deploy directly via **GitHub Pages** (`Settings → Pages → Deploy from branch`).

### Keyboard Shortcuts

- `n` — New Task / Deadline
- `g` — Dashboard
- `t` — Tasks
- `c` — Calendar
- `f` — Focus Timer

---

## Running Automated Tests

```bash
node tests/run-tests.mjs
```

Tests cover legacy v2 migration & storage integrity, Gregorian↔Jalali conversions & leap years, smart scheduling engine constraints, habit streaks & schedules, idempotent anti-abuse RPG XP, and RFC 5545 `.ics` export.

---

## License

MIT
