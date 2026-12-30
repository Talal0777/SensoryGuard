# v3b: mbert (validation and external test; test split not read)

Run: 2026-12-25 17:55. Command: `python ml/src/evaluate_validation.py --version v3b --results`.
Thresholds (clean 0.325, offensive 0.45, hate 0.475, threat 0.875) were chosen on this validation split,
so the thresholded validation scores are slightly optimistic. Labels are single-annotator (D50).

## Validation: Default rule (argmax)
Macro F1 **0.860**. Threat precision **0.866** (401/463), recall **0.916** (401/438), base rate 0.086.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.913 | 0.856 | 0.884 | 1947 |
| offensive | 0.861 | 0.868 | 0.864 | 1846 |
| hate | 0.766 | 0.839 | 0.801 | 864 |
| threat | 0.866 | 0.916 | 0.890 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1666 | 146 | 102 | 33 |
| offensive | 99 | 1602 | 116 | 29 |
| hate | 44 | 95 | 725 | 0 |
| threat | 15 | 18 | 4 | 401 |
## Validation: Per-class thresholds (D34)
Macro F1 **0.863**. Threat precision **0.880** (396/450), recall **0.904** (396/438), base rate 0.086.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.906 | 0.872 | 0.888 | 1947 |
| offensive | 0.867 | 0.868 | 0.867 | 1846 |
| hate | 0.777 | 0.831 | 0.803 | 864 |
| threat | 0.880 | 0.904 | 0.892 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1697 | 132 | 90 | 28 |
| offensive | 105 | 1602 | 113 | 26 |
| hate | 52 | 94 | 718 | 0 |
| threat | 19 | 20 | 3 | 396 |

## Per source (validation, thresholded)
| source | rows | accuracy | F1 over its classes | classes it has |
|---|---|---|---|---|
| hs_ru_20_sheet1 | 285 | 0.919 | 0.958 | clean |
| rou_audiotox | 1420 | 0.911 | 0.914 | clean, offensive, threat |
| ruhsold_task2_train | 1428 | 0.812 | 0.585 | clean, offensive, hate, threat |
| urdu_abusive | 240 | 0.896 | 0.842 | clean, offensive |
| urdu_mobandus | 1722 | 0.861 | 0.810 | clean, offensive, hate |

## Per script (validation, D61)
Train and validation mix two scripts with different class mixes, so read these rows, not only the totals. F1 is averaged over the classes each script has (Urdu has no threat rows).

| script | rows | accuracy (argmax) | macro F1 (argmax) | accuracy (thresholded) | macro F1 (thresholded) | classes it has |
|---|---|---|---|---|---|---|
| Roman Urdu | 3137 | 0.862 | 0.824 | 0.867 | 0.827 | clean, offensive, hate, threat |
| Urdu | 1958 | 0.863 | 0.850 | 0.865 | 0.854 | clean, offensive, hate |

### Roman Urdu (thresholded)
| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.906 | 0.904 | 0.905 | 1550 |
| offensive | 0.843 | 0.832 | 0.837 | 926 |
| hate | 0.670 | 0.682 | 0.676 | 223 |
| threat | 0.880 | 0.904 | 0.892 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1401 | 90 | 31 | 28 |
| offensive | 89 | 770 | 41 | 26 |
| hate | 38 | 33 | 152 | 0 |
| threat | 19 | 20 | 3 | 396 |

### Urdu (thresholded)
| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.908 | 0.746 | 0.819 | 397 |
| offensive | 0.890 | 0.904 | 0.897 | 920 |
| hate | 0.812 | 0.883 | 0.846 | 641 |
| threat | 0.000 | 0.000 | 0.000 | 0 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 296 | 42 | 59 | 0 |
| offensive | 16 | 832 | 72 | 0 |
| hate | 14 | 61 | 566 | 0 |
| threat | 0 | 0 | 0 | 0 |

## External test: Roman-Urdu-Toxic-Corpus, clean vs non-clean (D28, D35, D53)
Not used for thresholds or model choice. Its labels are toxic / non-toxic only and it is Roman Urdu, so it says nothing about Urdu script.

| scope | rows | base rate | PR-AUC | precision | recall | f1 |
|---|---|---|---|---|---|---|
| all rows | 72770 | 0.180 | 0.515 | 0.485 | 0.581 | 0.529 |
| without conflicting-label rows | 72733 | 0.180 | 0.515 | 0.485 | 0.581 | 0.529 |

Difference (without minus all): PR-AUC +0.0001, precision -0.0000, recall -0.0000.

## Error sheet (D36)
`ml/data/review/errors/errors_v3b_mbert.csv`: validation has 250 false positives and 176 false
negatives (harmful vs clean); up to 50 of each are sampled. Reserved groups: Urdu clean false positives 25 sampled of 101; Roman Urdu hate false negatives 25 sampled of 38; the rest of each 50 is random. Fill `error_cause` and `note`. Do not relabel (D06).
