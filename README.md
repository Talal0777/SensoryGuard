# SensoryGuard

Real-time multimodal safeguard for YouTube Shorts on Android.
Final Year Project, Riphah International University.

## Repository layout

| Folder | What it holds | Status |
|---|---|---|
| `mobile/` | React Native app (parent mode + child mode) | Started: splash, role select |
| `website/` | Landing page, APK download page, parent web dashboard | Not started |
| `backend/` | Firebase: Cloud Functions, Firestore rules, hosting | Not started |
| `shared/` | Types and constants shared by mobile, website and backend | Not started |
| `ml/` | Datasets, model training, evaluation, export | Not started |
| `docs/` | Proposal, diagrams, test results | Not started |

## Getting started

See `mobile/README.md` to run the app.

## Workflow

- `main` is protected: all changes go through pull requests
- One feature per branch: `feature/<name>`, e.g. `feature/qr-pairing`
- Commit messages: `feat: ...`, `fix: ...`, `docs: ...`, `test: ...`
- Run `npm run check` in `mobile/` before opening a pull request
Real-Time Multimodal Background Safeguard for Short-Form Videos
