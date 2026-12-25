# Phase 8: mbert (validation and external test; test split not read)

Run: 2026-12-14 20:38. Command: `python ml/src/phase8_validation.py --results ml/data/results/results.zip`.
Thresholds (clean 0.4, offensive 0.15, hate 0.675, threat 0.125) were chosen on this validation split,
so the thresholded validation scores are slightly optimistic. Labels are single-annotator (D50).

## Validation: Default rule (argmax)
Macro F1 **0.836**. Threat precision **0.921** (199/216), recall **0.921** (199/216), base rate 0.138.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.894 | 0.930 | 0.912 | 774 |
| offensive | 0.894 | 0.766 | 0.825 | 462 |
| hate | 0.607 | 0.791 | 0.687 | 115 |
| threat | 0.921 | 0.921 | 0.921 | 216 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 720 | 25 | 20 | 9 |
| offensive | 61 | 354 | 39 | 8 |
| hate | 10 | 14 | 91 | 0 |
| threat | 14 | 3 | 0 | 199 |
## Validation: Per-class thresholds (D34)
Macro F1 **0.848**. Threat precision **0.912** (207/227), recall **0.958** (207/216), base rate 0.138.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.909 | 0.924 | 0.916 | 774 |
| offensive | 0.876 | 0.794 | 0.833 | 462 |
| hate | 0.657 | 0.765 | 0.707 | 115 |
| threat | 0.912 | 0.958 | 0.935 | 216 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 715 | 32 | 16 | 11 |
| offensive | 56 | 367 | 30 | 9 |
| hate | 10 | 17 | 88 | 0 |
| threat | 6 | 3 | 0 | 207 |

## Per source (validation, thresholded)
| source | rows | accuracy | F1 over its classes | classes it has |
|---|---|---|---|---|
| hs_ru_20_sheet1 | 142 | 0.979 | 0.989 | clean |
| rou_audiotox | 711 | 0.918 | 0.923 | clean, offensive, threat |
| ruhsold_task2_train | 714 | 0.819 | 0.789 | clean, offensive, hate |

## External test: Roman-Urdu-Toxic-Corpus, clean vs non-clean (D28, D35, D53)
Not used for thresholds or model choice. Its labels are toxic / non-toxic only.

| scope | rows | base rate | PR-AUC | precision | recall | f1 |
|---|---|---|---|---|---|---|
| all rows | 72770 | 0.180 | 0.555 | 0.515 | 0.511 | 0.513 |
| without conflicting-label rows | 72733 | 0.180 | 0.555 | 0.515 | 0.511 | 0.513 |

Difference (without minus all): PR-AUC +0.0002, precision +0.0000, recall +0.0003.

## Error sheet (D36)
`ml/data/review/errors_mbert.csv`: validation has 59 false positives and 72 false
negatives (harmful vs clean); up to 50 of each are sampled. Fill `error_cause` and `note`. Do not relabel (D06).
