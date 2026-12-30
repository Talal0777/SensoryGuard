# v3b: tfidf_baseline (validation and external test; test split not read)

Run: 2026-12-25 17:55. Command: `python ml/src/evaluate_validation.py --version v3b`.
Thresholds (clean 0.45, offensive 0.375, hate 0.375, threat 0.8) were chosen on this validation split,
so the thresholded validation scores are slightly optimistic. Labels are single-annotator (D50).

## Validation: Default rule (argmax)
Macro F1 **0.830**. Threat precision **0.736** (413/561), recall **0.943** (413/438), base rate 0.086.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.872 | 0.872 | 0.872 | 1947 |
| offensive | 0.904 | 0.780 | 0.837 | 1846 |
| hate | 0.734 | 0.845 | 0.785 | 864 |
| threat | 0.736 | 0.943 | 0.827 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1698 | 82 | 98 | 69 |
| offensive | 169 | 1439 | 163 | 75 |
| hate | 64 | 66 | 730 | 4 |
| threat | 17 | 4 | 4 | 413 |
## Validation: Per-class thresholds (D34)
Macro F1 **0.845**. Threat precision **0.857** (385/449), recall **0.879** (385/438), base rate 0.086.

| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.878 | 0.875 | 0.877 | 1947 |
| offensive | 0.889 | 0.810 | 0.848 | 1846 |
| hate | 0.728 | 0.862 | 0.789 | 864 |
| threat | 0.857 | 0.879 | 0.868 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1704 | 104 | 107 | 32 |
| offensive | 151 | 1495 | 168 | 32 |
| hate | 49 | 70 | 745 | 0 |
| threat | 37 | 12 | 4 | 385 |

## Per source (validation, thresholded)
| source | rows | accuracy | F1 over its classes | classes it has |
|---|---|---|---|---|
| hs_ru_20_sheet1 | 285 | 0.968 | 0.984 | clean |
| rou_audiotox | 1420 | 0.874 | 0.878 | clean, offensive, threat |
| ruhsold_task2_train | 1428 | 0.791 | 0.560 | clean, offensive, hate, threat |
| urdu_abusive | 240 | 0.896 | 0.829 | clean, offensive |
| urdu_mobandus | 1722 | 0.852 | 0.788 | clean, offensive, hate |

## Per script (validation, D61)
Train and validation mix two scripts with different class mixes, so read these rows, not only the totals. F1 is averaged over the classes each script has (Urdu has no threat rows).

| script | rows | accuracy (argmax) | macro F1 (argmax) | accuracy (thresholded) | macro F1 (thresholded) | classes it has |
|---|---|---|---|---|---|---|
| Roman Urdu | 3137 | 0.828 | 0.770 | 0.845 | 0.796 | clean, offensive, hate, threat |
| Urdu | 1958 | 0.860 | 0.851 | 0.857 | 0.846 | clean, offensive, hate |

### Roman Urdu (thresholded)
| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.861 | 0.923 | 0.891 | 1550 |
| offensive | 0.861 | 0.757 | 0.806 | 926 |
| hate | 0.631 | 0.605 | 0.618 | 223 |
| threat | 0.857 | 0.879 | 0.868 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1430 | 61 | 27 | 32 |
| offensive | 145 | 701 | 48 | 32 |
| hate | 48 | 40 | 135 | 0 |
| threat | 37 | 12 | 4 | 385 |

### Urdu (thresholded)
| class | precision | recall | f1 | rows |
|---|---|---|---|---|
| clean | 0.975 | 0.690 | 0.808 | 397 |
| offensive | 0.916 | 0.863 | 0.889 | 920 |
| hate | 0.753 | 0.952 | 0.841 | 641 |
| threat | 0.000 | 0.000 | 0.000 | 0 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 274 | 43 | 80 | 0 |
| offensive | 6 | 794 | 120 | 0 |
| hate | 1 | 30 | 610 | 0 |
| threat | 0 | 0 | 0 | 0 |

## External test: Roman-Urdu-Toxic-Corpus, clean vs non-clean (D28, D35, D53)
Not used for thresholds or model choice. Its labels are toxic / non-toxic only and it is Roman Urdu, so it says nothing about Urdu script.

| scope | rows | base rate | PR-AUC | precision | recall | f1 |
|---|---|---|---|---|---|---|
| all rows | 72770 | 0.180 | 0.512 | 0.532 | 0.549 | 0.541 |
| without conflicting-label rows | 72733 | 0.180 | 0.512 | 0.532 | 0.550 | 0.541 |

Difference (without minus all): PR-AUC +0.0002, precision +0.0000, recall +0.0004.

## Error sheet (D36)
`ml/data/review/errors/errors_v3b_tfidf_baseline.csv`: validation has 243 false positives and 237 false
negatives (harmful vs clean); up to 50 of each are sampled. Reserved groups: Urdu clean false positives 25 sampled of 123; Roman Urdu hate false negatives 25 sampled of 48; the rest of each 50 is random. Fill `error_cause` and `note`. Do not relabel (D06).
