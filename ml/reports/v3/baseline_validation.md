# Phase 7a: TF-IDF + logistic regression baseline (validation only)

Run: 2026-12-15 23:52 (local time). Command: `python ml/src/train_baseline.py --version v3`. No test or external data was read.
Settings (D29): char_wb 2-5, min_df 2, sublinear_tf; logistic regression, balanced class weights, seed 42.
Train rows 15,144; validation rows 5,095. Default decision rule (argmax); thresholds are set in Phase 8 (D34).

## Per class (validation)
```
              precision    recall  f1-score   support

       clean      0.872     0.872     0.872      1947
   offensive      0.904     0.780     0.837      1846
        hate      0.734     0.845     0.785       864
      threat      0.736     0.943     0.827       438

    accuracy                          0.840      5095
   macro avg      0.811     0.860     0.830      5095
weighted avg      0.848     0.840     0.841      5095
```

Macro F1 (validation): **0.830**

## Threat (D34: precision and recall together)
- Precision: **0.736** (413 correct of 561 predicted threat)
- Recall: **0.943** (413 of 438 true threat)

## Confusion matrix (validation; rows true, columns predicted)
| true / predicted | pred clean | pred offensive | pred hate | pred threat |
|---|---|---|---|---|
| true clean | 1698 | 82 | 98 | 69 |
| true offensive | 169 | 1439 | 163 | 75 |
| true hate | 64 | 66 | 730 | 4 |
| true threat | 17 | 4 | 4 | 413 |

## Per source (validation, R1 source confound)
| source | rows | accuracy | macro_f1 |
|---|---|---|---|
| hs_ru_20_sheet1 | 285 | 0.968 | 0.246 |
| rou_audiotox | 1420 | 0.854 | 0.642 |
| ruhsold_task2_train | 1428 | 0.773 | 0.546 |
| urdu_abusive | 240 | 0.933 | 0.442 |
| urdu_mobandus | 1722 | 0.85 | 0.589 |

Model saved to `models/tfidf_baseline_v3/baseline_tfidf_lr.joblib` (git-ignored).
