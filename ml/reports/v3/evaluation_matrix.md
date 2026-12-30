# v3 evaluation matrix (validation and cross-validation; test split not read)

Run: 2026-12-17 21:06. Command: `python ml/src/evaluation_matrix_v3.py`.
Validation: 5,095 rows. Labels are single-annotator (D50). Thresholds come from this validation split (D34), and the
transformer seed was picked on it, so those columns are slightly optimistic. ROC curves and AUC do not depend on thresholds.

## Summary (validation)
| metric | TF-IDF + LR (argmax) | TF-IDF + LR (thresholded) | mBERT (argmax) | mBERT (thresholded) | XLM-R (argmax) | XLM-R (thresholded) |
|---|---|---|---|---|---|---|
| accuracy | 0.840 | 0.850 | 0.857 | 0.867 | 0.844 | 0.853 |
| macro precision | 0.811 | 0.838 | 0.838 | 0.856 | 0.833 | 0.848 |
| macro recall | 0.860 | 0.857 | 0.871 | 0.865 | 0.856 | 0.854 |
| macro F1 | 0.830 | 0.845 | 0.851 | 0.860 | 0.841 | 0.851 |
| weighted precision | 0.848 | 0.855 | 0.864 | 0.867 | 0.853 | 0.855 |
| weighted recall | 0.840 | 0.850 | 0.857 | 0.867 | 0.844 | 0.853 |
| weighted F1 | 0.841 | 0.851 | 0.858 | 0.866 | 0.845 | 0.854 |
| ROC-AUC (macro, one-vs-rest) | 0.964 | 0.964 | 0.969 | 0.969 | 0.967 | 0.967 |
| ROC-AUC harmful vs clean | 0.958 | 0.958 | 0.968 | 0.968 | 0.966 | 0.966 |

## Per script (validation, thresholded)
Averages run over the classes a script has; Urdu has no threat rows.

| model | script | rows | accuracy | macro precision | macro recall | macro F1 | ROC-AUC (macro) |
|---|---|---|---|---|---|---|---|
| TF-IDF + LR | Roman Urdu | 3137 | 0.845 | 0.803 | 0.791 | 0.796 | 0.959 |
| TF-IDF + LR | Urdu | 1958 | 0.857 | 0.881 | 0.835 | 0.846 | 0.945 |
| mBERT | Roman Urdu | 3137 | 0.861 | 0.816 | 0.817 | 0.816 | 0.962 |
| mBERT | Urdu | 1958 | 0.875 | 0.882 | 0.858 | 0.868 | 0.958 |
| XLM-R | Roman Urdu | 3137 | 0.850 | 0.809 | 0.792 | 0.799 | 0.958 |
| XLM-R | Urdu | 1958 | 0.859 | 0.867 | 0.841 | 0.850 | 0.953 |

## 5-fold cross-validation
Folds over train + validation (20,239 rows), stratified by script, source and class, seed 42, argmax rule.
TF-IDF is refitted on four folds. The transformers also hold out 10% of those four folds for early stopping.
Near-copies can fall in different folds, as between train and validation (about 1.6%).

**mBERT and XLM-R cross-validation has not been run** (`notebooks/v3/07_cross_validation_v3.ipynb`).

| metric (mean ± standard deviation over folds) | TF-IDF + LR |
|---|---|
| accuracy | 0.844 ± 0.009 |
| macro precision | 0.816 ± 0.011 |
| macro recall | 0.862 ± 0.009 |
| macro F1 | 0.835 ± 0.011 |
| weighted precision | 0.852 ± 0.008 |
| weighted recall | 0.844 ± 0.009 |
| weighted F1 | 0.845 ± 0.009 |
| ROC-AUC (macro, one-vs-rest) | 0.963 ± 0.003 |
| ROC-AUC harmful vs clean | 0.956 ± 0.004 |

| fold | TF-IDF + LR macro F1 |
|---|---|
| 0 | 0.821 |
| 1 | 0.836 |
| 2 | 0.828 |
| 3 | 0.848 |
| 4 | 0.841 |

## TF-IDF + LR (validation, thresholded)
| class | precision | recall | F1 | ROC-AUC | rows |
|---|---|---|---|---|---|
| clean | 0.878 | 0.875 | 0.877 | 0.958 | 1947 |
| offensive | 0.889 | 0.810 | 0.848 | 0.945 | 1846 |
| hate | 0.728 | 0.862 | 0.789 | 0.963 | 864 |
| threat | 0.857 | 0.879 | 0.868 | 0.990 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1704 | 104 | 107 | 32 |
| offensive | 151 | 1495 | 168 | 32 |
| hate | 49 | 70 | 745 | 0 |
| threat | 37 | 12 | 4 | 385 |

![confusion matrix](figures/confusion_tfidf_baseline.png)
![ROC curves](figures/roc_tfidf_baseline.png)
## mBERT (validation, thresholded)
| class | precision | recall | F1 | ROC-AUC | rows |
|---|---|---|---|---|---|
| clean | 0.894 | 0.903 | 0.898 | 0.968 | 1947 |
| offensive | 0.874 | 0.851 | 0.862 | 0.951 | 1846 |
| hate | 0.791 | 0.795 | 0.793 | 0.963 | 864 |
| threat | 0.866 | 0.911 | 0.888 | 0.993 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1758 | 90 | 70 | 29 |
| offensive | 136 | 1571 | 107 | 32 |
| hate | 52 | 124 | 687 | 1 |
| threat | 21 | 13 | 5 | 399 |

![confusion matrix](figures/confusion_mbert.png)
![ROC curves](figures/roc_mbert.png)
## XLM-R (validation, thresholded)
| class | precision | recall | F1 | ROC-AUC | rows |
|---|---|---|---|---|---|
| clean | 0.899 | 0.867 | 0.883 | 0.966 | 1947 |
| offensive | 0.845 | 0.853 | 0.849 | 0.951 | 1846 |
| hate | 0.760 | 0.802 | 0.780 | 0.958 | 864 |
| threat | 0.889 | 0.893 | 0.891 | 0.993 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1689 | 151 | 83 | 24 |
| offensive | 114 | 1575 | 132 | 25 |
| hate | 48 | 123 | 693 | 0 |
| threat | 27 | 16 | 4 | 391 |

![confusion matrix](figures/confusion_xlmr.png)
![ROC curves](figures/roc_xlmr.png)
