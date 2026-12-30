# v3b against v3 (validation and external test; test split not read)

Written 2026-12-25. Same data, same validation split and same external corpus, so the rows compare directly.
Sources: `reports/v3/` and `reports/v3b/` (`eval_<model>.md`, `thresholds.json`, `training_logs/seeds.csv`). What changed in
training is in D65: up to 20 epochs with patience 5; for XLM-R this also stretches its warm-up and decay.

| Model | Measure | v3 | v3b | Change |
|---|---|---|---|---|
| mBERT | Macro F1, argmax | 0.851 | 0.860 | +0.009 |
| mBERT | Macro F1, thresholded | 0.860 | 0.863 | +0.003 |
| mBERT | Roman Urdu macro F1, thresholded | 0.816 | 0.827 | +0.011 |
| mBERT | Urdu macro F1, thresholded | 0.868 | 0.854 | -0.014 |
| mBERT | Hate F1 | 0.793 | 0.803 | +0.010 |
| mBERT | Threat precision | 0.866 | 0.880 | +0.014 |
| mBERT | Threat recall | 0.911 | 0.904 | -0.007 |
| mBERT | External F1 | 0.485 | 0.529 | +0.044 |
| mBERT | External PR-AUC | 0.438 | 0.515 | +0.077 |
| mBERT | External precision | 0.472 | 0.485 | +0.013 |
| mBERT | External recall | 0.498 | 0.581 | +0.083 |
| XLM-R | Macro F1, argmax | 0.841 | 0.865 | +0.024 |
| XLM-R | Macro F1, thresholded | 0.851 | 0.867 | +0.016 |
| XLM-R | Roman Urdu macro F1, thresholded | 0.799 | 0.826 | +0.027 |
| XLM-R | Urdu macro F1, thresholded | 0.850 | 0.858 | +0.008 |
| XLM-R | Hate F1 | 0.780 | 0.794 | +0.014 |
| XLM-R | Threat precision | 0.889 | 0.898 | +0.009 |
| XLM-R | Threat recall | 0.893 | 0.925 | +0.032 |
| XLM-R | External F1 | 0.559 | 0.588 | +0.029 |
| XLM-R | External PR-AUC | 0.578 | 0.642 | +0.064 |
| XLM-R | External precision | 0.468 | 0.503 | +0.035 |
| XLM-R | External recall | 0.694 | 0.707 | +0.013 |

TF-IDF is the same model in both: macro F1 0.845 thresholded, external F1 0.541.

## Seeds (validation macro F1, argmax)

| Model | v3 mean (range) | v3b mean (range) |
|---|---|---|
| mBERT | 0.842 (0.836 to 0.851) | 0.858 (0.856 to 0.860) |
| XLM-R | 0.836 (0.830 to 0.841) | 0.863 (0.860 to 0.865) |

## What v3b achieved

- Both transformers score higher on validation, and every v3b seed beats the best v3 seed of the same model.
- Both now stand clearly above TF-IDF on validation (thresholded: 0.863 and 0.867 against 0.845).
- XLM-R moved most outside the training sources: external F1 0.559 to 0.588. mBERT's external F1 rose but is still below TF-IDF.
- The epoch limit no longer decides the kept model: no kept epoch is the twentieth. Two XLM-R seeds did run all 20 (kept 17 and 18).

## What it did not achieve

- **Both overfit** by the D65 rule: training macro F1 0.974 to 0.991 against about 0.86 on validation for the best seeds (`fit_diagnosis.md`).
- **mBERT is worse on Urdu script** than in v3 (thresholded 0.868 to 0.854).
- XLM-R and mBERT differ by less than 0.005 in validation macro F1, so validation alone does not separate them.
- Validation chose the epoch, seed and thresholds, so these scores are somewhat optimistic.
- External scores are far below validation scores, and that corpus is Roman Urdu with toxic / non-toxic labels only.
- Urdu hate still carries the label problem recorded in D66, and no label changed between v3 and v3b.

## Still missing

- 5-fold cross-validation of the two transformers (TF-IDF only, as in v3).
- A v3b error review. The sheets `data/review/errors/errors_v3b_<model>.csv` are written and empty; D36 requires the chosen
  model's sheet to be reviewed before the single test run.
- A chosen model, and any test-split score.
