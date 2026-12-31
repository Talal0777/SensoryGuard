# v3b: xlmr (validation and external test; test split not read)

Run: 2026-12-25 17:55. Command: `python ml/src/evaluate_validation.py --version v3b --results`.
Thresholds (clean 0.775, offensive 0.5, hate 0.5, threat 0.7) were chosen on this validation split,
so the thresholded validation scores are slightly optimistic. Labels are single-annotator (D50).

## Validation: Default rule (argmax)
Macro F1 **0.865**. Threat precision **0.892** (403/452), recall **0.920** (403/438), base rate 0.086.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.905 | 0.898 | 0.902 | 1947 |
| offensive | 0.875 | 0.853 | 0.864 | 1846 |
| hate | 0.769 | 0.810 | 0.789 | 864 |
| threat | 0.892 | 0.920 | 0.906 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1749 | 110 | 72 | 16 |
| offensive | 108 | 1575 | 134 | 29 |
| hate | 54 | 106 | 700 | 4 |
| threat | 22 | 9 | 4 | 403 |
## Validation: Per-class thresholds (D34)
Macro F1 **0.867**. Threat precision **0.898** (405/451), recall **0.925** (405/438), base rate 0.086.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.913 | 0.889 | 0.901 | 1947 |
| offensive | 0.868 | 0.859 | 0.864 | 1846 |
| hate | 0.768 | 0.821 | 0.794 | 864 |
| threat | 0.898 | 0.925 | 0.911 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1731 | 124 | 76 | 16 |
| offensive | 99 | 1585 | 134 | 28 |
| hate | 46 | 107 | 709 | 2 |
| threat | 20 | 9 | 4 | 405 |

## Per source (validation, thresholded)
| source | rows | accuracy | F1 over its classes | classes it has |
|---|---|---|---|---|
| hs_ru_20_sheet1 | 285 | 0.944 | 0.971 | clean |
| rou_audiotox | 1420 | 0.919 | 0.923 | clean, offensive, threat |
| ruhsold_task2_train | 1428 | 0.810 | 0.607 | clean, offensive, hate, threat |
| urdu_abusive | 240 | 0.933 | 0.875 | clean, offensive |
| urdu_mobandus | 1722 | 0.857 | 0.807 | clean, offensive, hate |

## Per script (validation, D61)
Train and validation mix two scripts with different class mixes, so read these rows, not only the totals. F1 is averaged over the classes each script has (Urdu has no threat rows).

| script | rows | accuracy (argmax) | macro F1 (argmax) | accuracy (thresholded) | macro F1 (thresholded) | classes it has |
|---|---|---|---|---|---|---|
| Roman Urdu | 3137 | 0.870 | 0.820 | 0.872 | 0.826 | clean, offensive, hate, threat |
| Urdu | 1958 | 0.867 | 0.860 | 0.866 | 0.858 | clean, offensive, hate |

### Roman Urdu (thresholded)
| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.909 | 0.922 | 0.915 | 1550 |
| offensive | 0.836 | 0.825 | 0.830 | 926 |
| hate | 0.685 | 0.614 | 0.648 | 223 |
| threat | 0.898 | 0.925 | 0.911 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1429 | 89 | 16 | 16 |
| offensive | 91 | 764 | 43 | 28 |
| hate | 32 | 52 | 137 | 2 |
| threat | 20 | 9 | 4 | 405 |

### Urdu (thresholded)
| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.932 | 0.761 | 0.838 | 397 |
| offensive | 0.901 | 0.892 | 0.897 | 920 |
| hate | 0.791 | 0.892 | 0.839 | 641 |
| threat | 0.000 | 0.000 | 0.000 | 0 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 302 | 35 | 60 | 0 |
| offensive | 8 | 821 | 91 | 0 |
| hate | 14 | 55 | 572 | 0 |
| threat | 0 | 0 | 0 | 0 |

## External test: Roman-Urdu-Toxic-Corpus, clean vs non-clean (D28, D35, D53)
Not used for thresholds or model choice. Its labels are toxic / non-toxic only and it is Roman Urdu, so it says nothing about Urdu script.

| scope | rows | base rate | PR-AUC | precision | recall | f1 |
|---|---|---|---|---|---|---|
| all rows | 72770 | 0.180 | 0.642 | 0.503 | 0.707 | 0.588 |
| without conflicting-label rows | 72733 | 0.180 | 0.642 | 0.503 | 0.708 | 0.588 |

Difference (without minus all): PR-AUC +0.0002, precision +0.0000, recall +0.0005.

## Error sheet (D36)
`ml/data/review/errors/errors_v3b_xlmr.csv`: validation has 216 false positives and 165 false
negatives (harmful vs clean); up to 50 of each are sampled. Reserved groups: Urdu clean false positives 25 sampled of 95; Roman Urdu hate false negatives 25 sampled of 32; the rest of each 50 is random. Fill `error_cause` and `note`. Do not relabel (D06).
