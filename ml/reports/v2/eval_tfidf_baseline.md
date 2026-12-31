# Phase 8: tfidf_baseline (validation and external test; test split not read)

Run: 2026-12-14 20:28. Command: `python ml/src/phase8_validation.py `.
Thresholds (clean 0.25, offensive 0.3, hate 0.6, threat 0.525) were chosen on this validation split,
so the thresholded validation scores are slightly optimistic. Labels are single-annotator (D50).

## Validation: Default rule (argmax)
Macro F1 **0.812**. Threat precision **0.837** (206/246), recall **0.954** (206/216), base rate 0.138.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.911 | 0.868 | 0.889 | 774 |
| offensive | 0.847 | 0.790 | 0.817 | 462 |
| hate | 0.572 | 0.757 | 0.652 | 115 |
| threat | 0.837 | 0.954 | 0.892 | 216 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 672 | 46 | 28 | 28 |
| offensive | 49 | 365 | 37 | 11 |
| hate | 12 | 15 | 87 | 1 |
| threat | 5 | 5 | 0 | 206 |
## Validation: Per-class thresholds (D34)
Macro F1 **0.838**. Threat precision **0.929** (196/211), recall **0.907** (196/216), base rate 0.138.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.893 | 0.921 | 0.907 | 774 |
| offensive | 0.838 | 0.820 | 0.829 | 462 |
| hate | 0.726 | 0.670 | 0.697 | 115 |
| threat | 0.929 | 0.907 | 0.918 | 216 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 713 | 43 | 10 | 8 |
| offensive | 58 | 379 | 19 | 6 |
| hate | 16 | 21 | 77 | 1 |
| threat | 11 | 9 | 0 | 196 |

## Per source (validation, thresholded)
| source | rows | accuracy | F1 over its classes | classes it has |
|---|---|---|---|---|
| hs_ru_20_sheet1 | 142 | 0.972 | 0.986 | clean |
| rou_audiotox | 711 | 0.914 | 0.918 | clean, offensive, threat |
| ruhsold_task2_train | 714 | 0.808 | 0.776 | clean, offensive, hate |

## External test: Roman-Urdu-Toxic-Corpus, clean vs non-clean (D28, D35, D53)
Not used for thresholds or model choice. Its labels are toxic / non-toxic only.

| scope | rows | base rate | PR-AUC | precision | recall | f1 |
|---|---|---|---|---|---|---|
| all rows | 72770 | 0.180 | 0.572 | 0.572 | 0.530 | 0.550 |
| without conflicting-label rows | 72733 | 0.180 | 0.572 | 0.572 | 0.530 | 0.550 |

Difference (without minus all): PR-AUC +0.0003, precision +0.0000, recall +0.0004.

## Error sheet (D36)
`ml/data/review/errors_tfidf_baseline.csv`: validation has 61 false positives and 85 false
negatives (harmful vs clean); up to 50 of each are sampled. Fill `error_cause` and `note`. Do not relabel (D06).
