# v3b: underfitting or overfitting (train and validation only)

Run: 2026-12-25 17:56. Command: `python ml/src/v3b_report.py`.

Rule, fixed before the results (D65), on the kept epoch of the best seed: **underfits** if training macro F1 is below
0.90 or the kept epoch is the last allowed one; **overfits** if training is more than 0.05 above validation.
These two limits are a rule of thumb, not a standard. The kept model is the best validation epoch, so "overfits" means it
fits training rows better than new ones, not that an earlier epoch would have done better. Validation also chose the epoch
and the seed, so the real gap is probably a little wider. Training scores are measured with dropout off.

| model | best seed | kept epoch | epochs run | verdict |
|---|---|---|---|---|
| mBERT v3b | 44 | 8 | 13 | overfits |
| XLM-R v3b | 44 | 10 | 15 | overfits |

## Every seed
| model | seed | epochs run | kept epoch | train macro F1 | validation macro F1 | gap |
|---|---|---|---|---|---|---|
| mBERT v3b | 42 | 14 | 9 | 0.991 | 0.856 | 0.136 |
| mBERT v3b | 43 | 12 | 7 | 0.978 | 0.860 | 0.119 |
| mBERT v3b | 44 | 13 | 8 | 0.990 | 0.860 | 0.131 |
| XLM-R v3b | 42 | 20 | 17 | 0.995 | 0.862 | 0.133 |
| XLM-R v3b | 43 | 20 | 18 | 0.993 | 0.860 | 0.133 |
| XLM-R v3b | 44 | 15 | 10 | 0.974 | 0.865 | 0.109 |

## mBERT v3b: overfits
Best seed 44. training is 0.131 above validation (more than 0.05); from the kept epoch 8 to the last epoch 13, training F1 moved +0.006, validation F1 -0.004 and validation loss +0.275.

![learning curves](figures/curves_mbert.png)

| epoch | train_macro_f1 | val_macro_f1 | train_eval_loss | val_loss |
|---|---|---|---|---|
| 1 | 0.808 | 0.775 | 0.424 | 0.477 |
| 2 | 0.886 | 0.840 | 0.263 | 0.386 |
| 3 | 0.861 | 0.792 | 0.262 | 0.464 |
| 4 | 0.934 | 0.843 | 0.145 | 0.403 |
| 5 | 0.941 | 0.819 | 0.111 | 0.446 |
| 6 | 0.976 | 0.859 | 0.060 | 0.554 |
| 7 | 0.976 | 0.849 | 0.053 | 0.568 |
| 8 | 0.990 | 0.860 | 0.028 | 0.488 |
| 9 | 0.989 | 0.841 | 0.025 | 0.532 |
| 10 | 0.995 | 0.846 | 0.018 | 0.603 |
| 11 | 0.997 | 0.855 | 0.010 | 0.612 |
| 12 | 0.994 | 0.845 | 0.017 | 0.641 |
| 13 | 0.997 | 0.856 | 0.012 | 0.763 |
## XLM-R v3b: overfits
Best seed 44. training is 0.109 above validation (more than 0.05); from the kept epoch 10 to the last epoch 15, training F1 moved +0.017, validation F1 -0.004 and validation loss +0.136.

![learning curves](figures/curves_xlmr.png)

| epoch | train_macro_f1 | val_macro_f1 | train_eval_loss | val_loss |
|---|---|---|---|---|
| 1 | 0.531 | 0.519 | 0.890 | 0.900 |
| 2 | 0.736 | 0.717 | 0.517 | 0.567 |
| 3 | 0.800 | 0.768 | 0.406 | 0.500 |
| 4 | 0.867 | 0.818 | 0.290 | 0.427 |
| 5 | 0.898 | 0.836 | 0.227 | 0.383 |
| 6 | 0.923 | 0.848 | 0.182 | 0.404 |
| 7 | 0.939 | 0.847 | 0.152 | 0.432 |
| 8 | 0.942 | 0.848 | 0.128 | 0.419 |
| 9 | 0.961 | 0.863 | 0.096 | 0.412 |
| 10 | 0.974 | 0.865 | 0.074 | 0.445 |
| 11 | 0.979 | 0.857 | 0.061 | 0.455 |
| 12 | 0.978 | 0.859 | 0.055 | 0.489 |
| 13 | 0.984 | 0.861 | 0.043 | 0.491 |
| 14 | 0.985 | 0.855 | 0.041 | 0.555 |
| 15 | 0.991 | 0.861 | 0.029 | 0.581 |
