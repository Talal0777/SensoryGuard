# Phase 9: v1 against v2 (validation)

Run: 2026-12-14 20:32. Command: `python ml/src/phase9_compare.py `.
All models are trained on v2 train and scored on v2 validation (1,567 rows), harmful vs clean.
mBERT rows are missing until the Colab results exist.

| model | precision | recall | f1 (harmful) | macro f1 |
|---|---|---|---|---|
| v1-style TF-IDF (binary training) | 0.901 | 0.893 | 0.897 | 0.896 |
| v2 TF-IDF (four classes, collapsed, argmax) | 0.877 | 0.917 | 0.896 | 0.893 |

## Not like for like (D37)
- These are v1 *settings*, not the v1 models: v1 was trained on a different data pool, with its own text
  normalisation. Both are replaced here by v2 data and the original text, so only the training target differs.
- The v1 figures in `docs/progress.md` come from the v1 validation split and cannot be compared with this table.
- A binary model cannot tell offensive, hate and threat apart; this table does not credit v2 for doing so.
