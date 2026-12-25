# Model cards: v2 text classifiers

Classes: clean, offensive, hate, threat (precedence threat > hate > offensive > clean). Urdu and Roman Urdu.
Status: experimental. **The test split has not been read for any of these models.**

## Training data (all three models)

v2 train, `ml/data/processed/v2/train.csv`, 12,516 rows.

| class | rows | rows by source |
|---|---|---|
| clean | 6,185 | hs_ru_20_sheet1 1,140, rou_audiotox 1,976, ruhsold_task2_train 3,069 |
| offensive | 3,692 | rou_audiotox 1,969, ruhsold_task2_train 1,723 |
| hate | 882 | ruhsold_task2_train 882 |
| threat | 1,757 | rou_audiotox 1,723, ruhsold_task2_train 34 |

## Limits that apply to all three

- **Labels are single-annotator (D50).** No agreement figure exists.
- **Source and class are confounded.** All hate rows come from RUHSOLD. 1,723 of 1,757 threat rows come from
  RoU-AudioTox; the other 34 are reviewed RUHSOLD rows (D51, D52), all in train. So validation threat results
  describe RoU-AudioTox only.
- **The external RUT score is weak** for every model. Its labels are toxic / non-toxic only, so it says nothing about
  the four classes.
- No self-harm class.

## tfidf_baseline

**Settings.** TF-IDF char_wb 2-5 grams, min_df 2, sublinear_tf; logistic regression, class_weight balanced (D29).

**Kept:** one fit (seed 42 for the classifier). Vocabulary 55,005 character n-grams.

**Software:** scikit-learn 1.8.0 (read from the saved model). torch and transformers are not used.

| Validation | Macro F1 | Threat precision | Threat recall |
|---|---|---|---|
| argmax | 0.812 | 0.837 | 0.954 |
| per-class thresholds | 0.838 | 0.929 | 0.907 |

**Thresholds** (chosen on validation, so the thresholded scores are slightly optimistic): clean 0.25, offensive 0.3, hate 0.6, threat 0.525.

**External test** (Roman-Urdu-Toxic-Corpus, 72,770 rows, toxic share 0.180, harmful vs clean): PR-AUC 0.572,
precision 0.572, recall 0.530, F1 0.550. This is weak.

**Checkpoint.** `ml/models/tfidf_baseline/baseline_tfidf_lr.joblib` (2.8 MB, git-ignored).

Details: `ml/reports/v2/eval_tfidf_baseline.md`. Test split not read.

## mbert

**Settings.** `bert-base-multilingual-cased`, four classes, max length 128, batch 32, learning rate 2e-5, warm-up none, weight decay 0.01, fp16, class-weighted cross-entropy, at most 6 epochs with patience 2, seeds 42, 43, 44 (D30-D33).

| Seed | Validation macro F1 (argmax) |
|---|---|
| 42 | 0.8363 |
| 43 | 0.8258 |
| 44 | 0.8270 |

**Kept:** seed 42, epoch 6 of 6 (best validation macro F1). The best epoch was the last one allowed, so training may not have converged.

**Software of the training run:** torch 2.14.1+cu130, transformers 5.24.1, Tesla T4 (from the executed notebook).

| Validation | Macro F1 | Threat precision | Threat recall |
|---|---|---|---|
| argmax | 0.836 | 0.921 | 0.921 |
| per-class thresholds | 0.848 | 0.912 | 0.958 |

**Thresholds** (chosen on validation, so the thresholded scores are slightly optimistic): clean 0.4, offensive 0.15, hate 0.675, threat 0.125.

**External test** (Roman-Urdu-Toxic-Corpus, 72,770 rows, toxic share 0.180, harmful vs clean): PR-AUC 0.555,
precision 0.515, recall 0.511, F1 0.513. This is weak.

**Checkpoint.** `ml/models/transformers/mbert/` (714 MB, git-ignored), downloaded from Google Drive `MyDrive/SensoryGuard/v2/checkpoints/mbert`. The notebook saves a checkpoint only when a seed beats the earlier ones; the local files do not record the seed themselves.

Details: `ml/reports/v2/eval_mbert.md`. Test split not read.

## xlmr

**Settings.** `xlm-roberta-base`, four classes, max length 128, batch 32, learning rate 1e-5, warm-up 10% of steps, weight decay 0.01, fp16, class-weighted cross-entropy, at most 6 epochs with patience 2, seeds 42, 43, 44 (D30-D33).

| Seed | Validation macro F1 (argmax) |
|---|---|
| 42 | 0.7938 |
| 43 | 0.7827 |
| 44 | 0.7899 |

**Kept:** seed 42, epoch 6 of 6 (best validation macro F1). The best epoch was the last one allowed, so training may not have converged.

**Software of the training run:** torch 2.14.1+cu130, transformers 5.24.1, Tesla T4 (from the executed notebook).

| Validation | Macro F1 | Threat precision | Threat recall |
|---|---|---|---|
| argmax | 0.794 | 0.808 | 0.954 |
| per-class thresholds | 0.833 | 0.908 | 0.917 |

**Thresholds** (chosen on validation, so the thresholded scores are slightly optimistic): clean 0.1, offensive 0.1, hate 0.575, threat 0.825.

**External test** (Roman-Urdu-Toxic-Corpus, 72,770 rows, toxic share 0.180, harmful vs clean): PR-AUC 0.526,
precision 0.432, recall 0.664, F1 0.523. This is weak.

**Checkpoint.** `ml/models/transformers/xlmr/` (1,129 MB, git-ignored), downloaded from Google Drive `MyDrive/SensoryGuard/v2/checkpoints/xlmr`. The notebook saves a checkpoint only when a seed beats the earlier ones; the local files do not record the seed themselves.

Details: `ml/reports/v2/eval_xlmr.md`. Test split not read.
