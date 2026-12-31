# v3: xlmr (validation and external test; test split not read)

Run: 2026-12-15 23:53. Command: `python ml/src/evaluate_validation.py --version v3 --results`.
Thresholds (clean 0.475, offensive 0.125, hate 0.525, threat 0.45) were chosen on this validation split,
so the thresholded validation scores are slightly optimistic. Labels are single-annotator (D50).

## Validation: Default rule (argmax)
Macro F1 **0.841**. Threat precision **0.857** (394/460), recall **0.900** (394/438), base rate 0.086.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.867 | 0.900 | 0.883 | 1947 |
| offensive | 0.907 | 0.765 | 0.830 | 1846 |
| hate | 0.704 | 0.860 | 0.774 | 864 |
| threat | 0.857 | 0.900 | 0.878 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1752 | 77 | 94 | 24 |
| offensive | 178 | 1413 | 214 | 41 |
| hate | 61 | 59 | 743 | 1 |
| threat | 30 | 9 | 5 | 394 |
## Validation: Per-class thresholds (D34)
Macro F1 **0.851**. Threat precision **0.889** (391/440), recall **0.893** (391/438), base rate 0.086.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.899 | 0.867 | 0.883 | 1947 |
| offensive | 0.845 | 0.853 | 0.849 | 1846 |
| hate | 0.760 | 0.802 | 0.780 | 864 |
| threat | 0.889 | 0.893 | 0.891 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1689 | 151 | 83 | 24 |
| offensive | 114 | 1575 | 132 | 25 |
| hate | 48 | 123 | 693 | 0 |
| threat | 27 | 16 | 4 | 391 |

## Per source (validation, thresholded)
| source | rows | accuracy | F1 over its classes | classes it has |
|---|---|---|---|---|
| hs_ru_20_sheet1 | 285 | 0.888 | 0.941 | clean |
| rou_audiotox | 1420 | 0.896 | 0.901 | clean, offensive, threat |
| ruhsold_task2_train | 1428 | 0.796 | 0.561 | clean, offensive, hate, threat |
| urdu_abusive | 240 | 0.917 | 0.842 | clean, offensive |
| urdu_mobandus | 1722 | 0.851 | 0.800 | clean, offensive, hate |

## Per script (validation, D61)
Train and validation mix two scripts with different class mixes, so read these rows, not only the totals. F1 is averaged over the classes each script has (Urdu has no threat rows).

| script | rows | accuracy (argmax) | macro F1 (argmax) | accuracy (thresholded) | macro F1 (thresholded) | classes it has |
|---|---|---|---|---|---|---|
| Roman Urdu | 3137 | 0.838 | 0.783 | 0.850 | 0.799 | clean, offensive, hate, threat |
| Urdu | 1958 | 0.855 | 0.846 | 0.859 | 0.850 | clean, offensive, hate |

### Roman Urdu (thresholded)
| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.895 | 0.897 | 0.896 | 1550 |
| offensive | 0.799 | 0.822 | 0.810 | 926 |
| hate | 0.653 | 0.556 | 0.600 | 223 |
| threat | 0.889 | 0.893 | 0.891 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1391 | 112 | 23 | 24 |
| offensive | 101 | 761 | 39 | 25 |
| hate | 36 | 63 | 124 | 0 |
| threat | 27 | 16 | 4 | 391 |

### Urdu (thresholded)
| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.923 | 0.751 | 0.828 | 397 |
| offensive | 0.892 | 0.885 | 0.888 | 920 |
| hate | 0.788 | 0.888 | 0.835 | 641 |
| threat | 0.000 | 0.000 | 0.000 | 0 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 298 | 39 | 60 | 0 |
| offensive | 13 | 814 | 93 | 0 |
| hate | 12 | 60 | 569 | 0 |
| threat | 0 | 0 | 0 | 0 |

## External test: Roman-Urdu-Toxic-Corpus, clean vs non-clean (D28, D35, D53)
Not used for thresholds or model choice. Its labels are toxic / non-toxic only and it is Roman Urdu, so it says nothing about Urdu script.

| scope | rows | base rate | PR-AUC | precision | recall | f1 |
|---|---|---|---|---|---|---|
| all rows | 72770 | 0.180 | 0.578 | 0.468 | 0.694 | 0.559 |
| without conflicting-label rows | 72733 | 0.180 | 0.579 | 0.468 | 0.694 | 0.559 |

Difference (without minus all): PR-AUC +0.0002, precision -0.0000, recall +0.0007.

## Error sheet (D36)
`ml/data/review/errors/errors_v3_xlmr.csv`: validation has 258 false positives and 189 false
negatives (harmful vs clean); up to 50 of each are sampled. Reserved groups: Urdu clean false positives 25 sampled of 99; Roman Urdu hate false negatives 25 sampled of 36; the rest of each 50 is random. Fill `error_cause` and `note`. Do not relabel (D06).
