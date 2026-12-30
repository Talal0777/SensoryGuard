# v3: mbert (validation and external test; test split not read)

Run: 2026-12-15 23:53. Command: `python ml/src/evaluate_validation.py --version v3 --results`.
Thresholds (clean 0.2, offensive 0.15, hate 0.475, threat 0.475) were chosen on this validation split,
so the thresholded validation scores are slightly optimistic. Labels are single-annotator (D50).

## Validation: Default rule (argmax)
Macro F1 **0.851**. Threat precision **0.825** (405/491), recall **0.925** (405/438), base rate 0.086.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.897 | 0.891 | 0.894 | 1947 |
| offensive | 0.901 | 0.803 | 0.849 | 1846 |
| hate | 0.727 | 0.865 | 0.790 | 864 |
| threat | 0.825 | 0.925 | 0.872 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1734 | 79 | 93 | 41 |
| offensive | 139 | 1482 | 181 | 44 |
| hate | 41 | 75 | 747 | 1 |
| threat | 19 | 8 | 6 | 405 |
## Validation: Per-class thresholds (D34)
Macro F1 **0.860**. Threat precision **0.866** (399/461), recall **0.911** (399/438), base rate 0.086.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.894 | 0.903 | 0.898 | 1947 |
| offensive | 0.874 | 0.851 | 0.862 | 1846 |
| hate | 0.791 | 0.795 | 0.793 | 864 |
| threat | 0.866 | 0.911 | 0.888 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1758 | 90 | 70 | 29 |
| offensive | 136 | 1571 | 107 | 32 |
| hate | 52 | 124 | 687 | 1 |
| threat | 21 | 13 | 5 | 399 |

## Per source (validation, thresholded)
| source | rows | accuracy | F1 over its classes | classes it has |
|---|---|---|---|---|
| hs_ru_20_sheet1 | 285 | 0.937 | 0.967 | clean |
| rou_audiotox | 1420 | 0.899 | 0.902 | clean, offensive, threat |
| ruhsold_task2_train | 1428 | 0.808 | 0.575 | clean, offensive, hate, threat |
| urdu_abusive | 240 | 0.958 | 0.912 | clean, offensive |
| urdu_mobandus | 1722 | 0.864 | 0.819 | clean, offensive, hate |

## Per script (validation, D61)
Train and validation mix two scripts with different class mixes, so read these rows, not only the totals. F1 is averaged over the classes each script has (Urdu has no threat rows).

| script | rows | accuracy (argmax) | macro F1 (argmax) | accuracy (thresholded) | macro F1 (thresholded) | classes it has |
|---|---|---|---|---|---|---|
| Roman Urdu | 3137 | 0.850 | 0.805 | 0.861 | 0.816 | clean, offensive, hate, threat |
| Urdu | 1958 | 0.870 | 0.862 | 0.875 | 0.868 | clean, offensive, hate |

### Roman Urdu (thresholded)
| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.887 | 0.930 | 0.908 | 1550 |
| offensive | 0.866 | 0.772 | 0.816 | 926 |
| hate | 0.646 | 0.655 | 0.650 | 223 |
| threat | 0.866 | 0.911 | 0.888 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1441 | 58 | 22 | 29 |
| offensive | 126 | 715 | 53 | 32 |
| hate | 36 | 40 | 146 | 1 |
| threat | 21 | 13 | 5 | 399 |

### Urdu (thresholded)
| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.924 | 0.798 | 0.857 | 397 |
| offensive | 0.881 | 0.930 | 0.905 | 920 |
| hate | 0.841 | 0.844 | 0.843 | 641 |
| threat | 0.000 | 0.000 | 0.000 | 0 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 317 | 32 | 48 | 0 |
| offensive | 10 | 856 | 54 | 0 |
| hate | 16 | 84 | 541 | 0 |
| threat | 0 | 0 | 0 | 0 |

## External test: Roman-Urdu-Toxic-Corpus, clean vs non-clean (D28, D35, D53)
Not used for thresholds or model choice. Its labels are toxic / non-toxic only and it is Roman Urdu, so it says nothing about Urdu script.

| scope | rows | base rate | PR-AUC | precision | recall | f1 |
|---|---|---|---|---|---|---|
| all rows | 72770 | 0.180 | 0.438 | 0.472 | 0.498 | 0.485 |
| without conflicting-label rows | 72733 | 0.180 | 0.438 | 0.472 | 0.499 | 0.485 |

Difference (without minus all): PR-AUC +0.0002, precision -0.0000, recall +0.0005.

## Error sheet (D36)
`ml/data/review/errors/errors_v3_mbert.csv`: validation has 189 false positives and 209 false
negatives (harmful vs clean); up to 50 of each are sampled. Reserved groups: Urdu clean false positives 25 sampled of 80; Roman Urdu hate false negatives 25 sampled of 36; the rest of each 50 is random. Fill `error_cause` and `note`. Do not relabel (D06).
