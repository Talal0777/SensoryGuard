# v2 against v3 (validation and external scores; neither test split was read)

Run: 2026-12-15 23:54. Command: `python ml/src/compare_v2_v3.py`. Numbers come from `reports/v2` and `reports/v3`.

## Scores
| model | v2 val macro F1 (argmax) | v3 val macro F1 (argmax) | v2 (thresholded) | v3 (thresholded) | v2 threat P / R | v3 threat P / R | v2 external F1 | v3 external F1 | v2 external PR-AUC | v3 external PR-AUC |
|---|---|---|---|---|---|---|---|---|---|---|
| tfidf_baseline | 0.812 | 0.830 | 0.838 | 0.845 | 0.929 / 0.907 | 0.857 / 0.879 | 0.550 | 0.541 | 0.572 | 0.512 |
| mbert | 0.836 | 0.851 | 0.848 | 0.860 | 0.912 / 0.958 | 0.866 / 0.911 | 0.513 | 0.485 | 0.555 | 0.438 |
| xlmr | 0.794 | 0.841 | 0.833 | 0.851 | 0.908 / 0.917 | 0.889 / 0.893 | 0.523 | 0.559 | 0.526 | 0.578 |

Thresholds were chosen on each version's own validation split, so thresholded scores are slightly optimistic. The
mBERT and XLM-R rows are the seed with the best validation macro F1 (3 seeds each), which is a second small optimism.

## v3 per script (validation)
| model | script | rows | macro F1 (argmax) | macro F1 (thresholded) |
|---|---|---|---|---|
| tfidf_baseline | Roman Urdu | 3137 | 0.770 | 0.796 |
| tfidf_baseline | Urdu | 1958 | 0.851 | 0.846 |
| mbert | Roman Urdu | 3137 | 0.805 | 0.816 |
| mbert | Urdu | 1958 | 0.862 | 0.868 |
| xlmr | Roman Urdu | 3137 | 0.783 | 0.799 |
| xlmr | Urdu | 1958 | 0.846 | 0.850 |

F1 is averaged over the classes each script has: Urdu has no threat rows, so its average is over three classes, Roman Urdu over four.

## Why this is not like for like
- **Different validation sets.** v2 validation has 1,567 rows, all Roman Urdu. v3 validation has 5,095 rows, 38% in Urdu script.
  The v3 split is a new 60/20/20 draw from the raw files, so no v3 validation row is the same sample as a v2 one.
- **Different class mix.** Urdu rows are 20% clean and have no threat; hate is mostly Urdu-script mobandus `h` rows in v3. The
  threat share of validation is 8.6% in v3. Macro F1 over four classes therefore weighs different things in the two versions.
- **A pooled score hides the script gap.** Compare the v3 per-script rows with each other and with v2, not only the v3 total.
- **Roman Urdu alone is still not v2.** v3 Roman Urdu validation rows are a different draw of mostly the same raw data, and v3
  has 7 reviewed RUHSOLD threat rows in validation (v2 had none there).
- **v2 models cannot be scored on v3 validation.** Many v3 validation sentences were in the v2 training split (below), so that score would be inflated.

| rows | count | of them, number whose sentence is in | that split |
|---|---|---|---|
| v3 validation, Roman Urdu rows | 3137 | 2542 | v2 train |
| v3 validation, Roman Urdu rows | 3137 | 295 | v2 validation |
| v2 validation rows | 1567 | 961 | v3 train |

- **External corpus.** The same file and rule (clean vs non-clean) in both. It is Roman Urdu only, so it cannot show how v3 does on
  Urdu script. v3 training was not filtered against it (D28), so any overlap below would slightly inflate the v3 external score (measured below).

| external corpus rows (72,770) whose sentence is in | rows |
|---|---|
| v2 train | 0 |
| v3 train | 0 |

- **Labels** are single-annotator in both (D50). The mobandus `h` hate label and all Urdu-script labels were not audited (D61).
- **Seeds:** the three seeds of each transformer differ by up to about 0.015 macro F1 in v3 (see `reports/v3/training_logs/seeds.csv`), so differences smaller than that are not evidence.
