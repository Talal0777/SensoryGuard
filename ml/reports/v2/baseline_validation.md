# Phase 7a: TF-IDF + logistic regression baseline (validation only)

Run: 2026-12-14 20:17 (local time). Command: `python ml/src/phase7_baseline.py`. No test or external data was read.
Settings (D29): char_wb 2-5, min_df 2, sublinear_tf; logistic regression, balanced class weights, seed 42.
Train rows 12,516; validation rows 1,567. Default decision rule (argmax); thresholds are set in Phase 8 (D34).

## Per class (validation)
```
              precision    recall  f1-score   support

       clean      0.911     0.868     0.889       774
   offensive      0.847     0.790     0.817       462
        hate      0.572     0.757     0.652       115
      threat      0.837     0.954     0.892       216

    accuracy                          0.849      1567
   macro avg      0.792     0.842     0.812      1567
weighted avg      0.857     0.849     0.851      1567
```

Macro F1 (validation): **0.812**

## Threat (D34: precision and recall together)
- Precision: **0.837** (206 correct of 246 predicted threat)
- Recall: **0.954** (206 of 216 true threat)

## Confusion matrix (validation; rows true, columns predicted)
| true / predicted | pred clean | pred offensive | pred hate | pred threat |
|---|---|---|---|---|
| true clean | 672 | 46 | 28 | 28 |
| true offensive | 49 | 365 | 37 | 11 |
| true hate | 12 | 15 | 87 | 1 |
| true threat | 5 | 5 | 0 | 206 |

## Per source (validation, R1 source confound)
| source | rows | accuracy | macro_f1 |
|---|---|---|---|
| hs_ru_20_sheet1 | 142 | 0.944 | 0.243 |
| rou_audiotox | 711 | 0.895 | 0.676 |
| ruhsold_task2_train | 714 | 0.784 | 0.567 |

Model saved to `ml/models/baseline_tfidf_lr.joblib` (git-ignored).
