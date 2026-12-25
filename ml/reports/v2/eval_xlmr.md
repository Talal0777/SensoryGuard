# Phase 8: xlmr (validation and external test; test split not read)

Run: 2026-12-14 20:38. Command: `python ml/src/phase8_validation.py --results ml/data/results/results.zip`.
Thresholds (clean 0.1, offensive 0.1, hate 0.575, threat 0.825) were chosen on this validation split,
so the thresholded validation scores are slightly optimistic. Labels are single-annotator (D50).

## Validation: Default rule (argmax)
Macro F1 **0.794**. Threat precision **0.808** (206/255), recall **0.954** (206/216), base rate 0.138.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.934 | 0.855 | 0.893 | 774 |
| offensive | 0.852 | 0.758 | 0.802 | 462 |
| hate | 0.484 | 0.809 | 0.606 | 115 |
| threat | 0.808 | 0.954 | 0.875 | 216 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 662 | 43 | 36 | 33 |
| offensive | 34 | 350 | 63 | 15 |
| hate | 10 | 11 | 93 | 1 |
| threat | 3 | 7 | 0 | 206 |
## Validation: Per-class thresholds (D34)
Macro F1 **0.833**. Threat precision **0.908** (198/218), recall **0.917** (198/216), base rate 0.138.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.923 | 0.897 | 0.910 | 774 |
| offensive | 0.818 | 0.844 | 0.831 | 462 |
| hate | 0.667 | 0.696 | 0.681 | 115 |
| threat | 0.908 | 0.917 | 0.912 | 216 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 694 | 53 | 13 | 14 |
| offensive | 39 | 390 | 27 | 6 |
| hate | 10 | 25 | 80 | 0 |
| threat | 9 | 9 | 0 | 198 |

## Per source (validation, thresholded)
| source | rows | accuracy | F1 over its classes | classes it has |
|---|---|---|---|---|
| hs_ru_20_sheet1 | 142 | 0.944 | 0.971 | clean |
| rou_audiotox | 711 | 0.910 | 0.915 | clean, offensive, threat |
| ruhsold_task2_train | 714 | 0.814 | 0.780 | clean, offensive, hate |

## External test: Roman-Urdu-Toxic-Corpus, clean vs non-clean (D28, D35, D53)
Not used for thresholds or model choice. Its labels are toxic / non-toxic only.

| scope | rows | base rate | PR-AUC | precision | recall | f1 |
|---|---|---|---|---|---|---|
| all rows | 72770 | 0.180 | 0.526 | 0.432 | 0.664 | 0.523 |
| without conflicting-label rows | 72733 | 0.180 | 0.526 | 0.432 | 0.664 | 0.523 |

Difference (without minus all): PR-AUC +0.0002, precision -0.0000, recall +0.0004.

## Error sheet (D36)
`ml/data/review/errors_xlmr.csv`: validation has 80 false positives and 58 false
negatives (harmful vs clean); up to 50 of each are sampled. Fill `error_cause` and `note`. Do not relabel (D06).
