# SensoryGuard

Real-time multimodal safeguard for YouTube Shorts on Android.
Final Year Project.

One Android app for parents and children:

- **Parent mode:** sign in, link a child's phone with a QR code, see each
  child's status, Shorts and screen time, and set limits.
- **Child's phone:** notices YouTube Shorts, covers them when the parent's
  controls say so, and reports to the parent.
- **Child mode:** a parent gives their own phone to a child for a while. Only
  the apps they allowed open, and a PIN takes the phone back.

## Repository layout

| Folder | What it holds | Status |
|---|---|---|
| `mobile/` | React Native app (parent, child's phone, Child mode) | Pairing, protection, Child mode, reports, screen time, parent controls, settings |
| `backend/` | PostgreSQL database on Supabase: tables, security rules, functions and their tests | In use |
| `website/` | Project website and parent web dashboard | Planned |
| `ml/` | Datasets, model training and evaluation | Data preparation and baselines; detection models in FYP 2 |
| `docs/` | Proposal and diagrams | In use |

## Features

**Parent**
- Email and Google sign-in, password reset, account deletion
- Link a child's phone by QR code or a 6-character code
- Each child's status: online or offline, protection on or off, uninstall
  protection, last seen
- Today's Shorts (watched and hidden), screen time and most-used apps, with
  7-day charts
- Controls: daily Shorts limit, daily screen time limit, demo mode
- Alerts when protection is switched off, the phone has not checked in for a
  day, or uninstall protection or screen time is off

**Child mode on the parent's phone**
- PIN, recovery code, and a list of allowed apps for each child
- The daily limits count all phones together
- Summary after each time, and a 7-day history
- Quick settings button, a quiet notification, and a question after a long break
- Warnings when protection is off or reports stop

**Child's phone**
- Three guided setup steps: protection (Accessibility), screen time
  (Usage access) and uninstall protection (device admin)
- Shorts are covered in demo mode or once the daily Shorts limit is used up
- Apps are covered once the daily screen time limit is used up; calls,
  messages and Settings always stay usable
- Reports reach the parent in the background, even with the app closed

## Getting started

- App: see [`mobile/README.md`](mobile/README.md)
- Database: see [`backend/README.md`](backend/README.md)

## Workflow

- `main` only changes through pull requests
- One feature per branch: `feature/<name>`, e.g. `feature/screen-time`
- Small commits, one change each: `feat: ...`, `fix: ...`, `docs: ...`, `test: ...`
- Run `npm run check` in `mobile/` and `npm test` in `backend/` before opening a pull request
