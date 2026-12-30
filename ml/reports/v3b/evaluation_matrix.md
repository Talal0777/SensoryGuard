# v3b evaluation matrix (train, validation, cross-validation; test split not read)

Run: 2026-12-25 17:57. Command: `python ml/src/v3b_report.py`.
Labels are single-annotator (D50). Thresholds are chosen on validation (D34) and then applied to train as well. The
transformer epoch and seed were also chosen on validation, so validation scores are slightly optimistic. Learning curves
and the underfitting / overfitting verdicts are in `fit_diagnosis.md`. TF-IDF is the v3 baseline, unchanged.

## Train against validation (thresholded)
Macro averages run over the classes a script has; Urdu has no threat rows. Count is train / validation rows.

| model | rows | count | accuracy train | accuracy val | macro precision train | macro precision val | macro recall train | macro recall val | macro F1 train | macro F1 val | ROC-AUC train | ROC-AUC val | macro F1 gap |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TF-IDF + LR | all | 15144 / 5095 | 0.911 | 0.850 | 0.901 | 0.838 | 0.926 | 0.857 | 0.911 | 0.845 | 0.985 | 0.964 | 0.066 |
| TF-IDF + LR | Roman Urdu | 9390 / 3137 | 0.924 | 0.845 | 0.897 | 0.803 | 0.914 | 0.791 | 0.905 | 0.796 | 0.988 | 0.959 | 0.109 |
| TF-IDF + LR | Urdu | 5754 / 1958 | 0.889 | 0.857 | 0.905 | 0.881 | 0.866 | 0.835 | 0.877 | 0.846 | 0.972 | 0.945 | 0.031 |
| mBERT v3b | all | 15144 / 5095 | 0.992 | 0.866 | 0.989 | 0.857 | 0.994 | 0.869 | 0.991 | 0.863 | 1.000 | 0.969 | 0.129 |
| mBERT v3b | Roman Urdu | 9390 / 3137 | 0.994 | 0.867 | 0.988 | 0.825 | 0.995 | 0.830 | 0.991 | 0.827 | 1.000 | 0.964 | 0.164 |
| mBERT v3b | Urdu | 5754 / 1958 | 0.988 | 0.865 | 0.988 | 0.870 | 0.987 | 0.844 | 0.988 | 0.854 | 0.999 | 0.951 | 0.134 |
| XLM-R v3b | all | 15144 / 5095 | 0.974 | 0.869 | 0.970 | 0.862 | 0.979 | 0.873 | 0.974 | 0.867 | 0.998 | 0.971 | 0.107 |
| XLM-R v3b | Roman Urdu | 9390 / 3137 | 0.981 | 0.872 | 0.968 | 0.832 | 0.977 | 0.821 | 0.972 | 0.826 | 0.999 | 0.966 | 0.146 |
| XLM-R v3b | Urdu | 5754 / 1958 | 0.962 | 0.866 | 0.964 | 0.875 | 0.955 | 0.848 | 0.959 | 0.858 | 0.994 | 0.956 | 0.101 |

## Validation without thresholds (argmax)
| model | rows | accuracy | macro precision | macro recall | macro F1 | ROC-AUC (macro, one-vs-rest) |
|---|---|---|---|---|---|---|
| TF-IDF + LR | all | 0.840 | 0.811 | 0.860 | 0.830 | 0.964 |
| TF-IDF + LR | Roman Urdu | 0.828 | 0.779 | 0.774 | 0.770 | 0.959 |
| TF-IDF + LR | Urdu | 0.860 | 0.880 | 0.842 | 0.851 | 0.945 |
| mBERT v3b | all | 0.862 | 0.851 | 0.870 | 0.860 | 0.969 |
| mBERT v3b | Roman Urdu | 0.862 | 0.815 | 0.834 | 0.824 | 0.964 |
| mBERT v3b | Urdu | 0.863 | 0.870 | 0.839 | 0.850 | 0.951 |
| XLM-R v3b | all | 0.869 | 0.860 | 0.870 | 0.865 | 0.971 |
| XLM-R v3b | Roman Urdu | 0.870 | 0.829 | 0.814 | 0.820 | 0.966 |
| XLM-R v3b | Urdu | 0.867 | 0.873 | 0.853 | 0.860 | 0.956 |

Thresholds used above: TF-IDF + LR clean 0.45, offensive 0.375, hate 0.375, threat 0.8; mBERT v3b clean 0.325, offensive 0.45, hate 0.475, threat 0.875; XLM-R v3b clean 0.775, offensive 0.5, hate 0.5, threat 0.7.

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
## mBERT v3b (validation, thresholded)
| class | precision | recall | F1 | ROC-AUC | rows |
|---|---|---|---|---|---|
| clean | 0.906 | 0.872 | 0.888 | 0.968 | 1947 |
| offensive | 0.867 | 0.868 | 0.867 | 0.953 | 1846 |
| hate | 0.777 | 0.831 | 0.803 | 0.961 | 864 |
| threat | 0.880 | 0.904 | 0.892 | 0.992 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1697 | 132 | 90 | 28 |
| offensive | 105 | 1602 | 113 | 26 |
| hate | 52 | 94 | 718 | 0 |
| threat | 19 | 20 | 3 | 396 |

![confusion matrix](figures/confusion_mbert.png)
![ROC curves](figures/roc_mbert.png)
## XLM-R v3b (validation, thresholded)
| class | precision | recall | F1 | ROC-AUC | rows |
|---|---|---|---|---|---|
| clean | 0.913 | 0.889 | 0.901 | 0.972 | 1947 |
| offensive | 0.868 | 0.859 | 0.864 | 0.957 | 1846 |
| hate | 0.768 | 0.821 | 0.794 | 0.962 | 864 |
| threat | 0.898 | 0.925 | 0.911 | 0.994 | 438 |

| true / predicted | clean | offensive | hate | threat |
|---|---|---|---|---|
| clean | 1731 | 124 | 76 | 16 |
| offensive | 99 | 1585 | 134 | 28 |
| hate | 46 | 107 | 709 | 2 |
| threat | 20 | 9 | 4 | 405 |

![confusion matrix](figures/confusion_xlmr.png)
![ROC curves](figures/roc_xlmr.png)

## 5-fold cross-validation
Folds over train + validation (20,239 rows), stratified by script, source and class, seed 42, argmax rule, one seed per
fold. TF-IDF is fitted on four folds; the transformers hold out 10% of those four folds for early stopping.
Near-copies can fall in different folds (about 1.6% between train and validation).

**mBERT and XLM-R cross-validation has not been run**.

### all
| mean ± standard deviation | TF-IDF + LR |
|---|---|
| accuracy | 0.844 ± 0.009 |
| macro precision | 0.816 ± 0.011 |
| macro recall | 0.862 ± 0.009 |
| macro F1 | 0.835 ± 0.011 |
| ROC-AUC (macro, one-vs-rest) | 0.963 ± 0.003 |
### Roman Urdu
| mean ± standard deviation | TF-IDF + LR |
|---|---|
| accuracy | 0.835 ± 0.010 |
| macro precision | 0.788 ± 0.014 |
| macro recall | 0.795 ± 0.015 |
| macro F1 | 0.786 ± 0.015 |
| ROC-AUC (macro, one-vs-rest) | 0.960 ± 0.003 |
### Urdu
| mean ± standard deviation | TF-IDF + LR |
|---|---|
| accuracy | 0.858 ± 0.007 |
| macro precision | 0.871 ± 0.006 |
| macro recall | 0.837 ± 0.007 |
| macro F1 | 0.846 ± 0.006 |
| ROC-AUC (macro, one-vs-rest) | 0.940 ± 0.006 |

| fold | TF-IDF + LR macro F1 |
|---|---|
| 0 | 0.821 |
| 1 | 0.836 |
| 2 | 0.828 |
| 3 | 0.848 |
| 4 | 0.841 |

### Are the differences larger than the spread?
"Larger" means the difference of the means exceeds the larger of the two standard deviations. With 5 folds this is a
description, not a significance test.

No pair to compare yet.
