"""Status: active.
Phase 7a: TF-IDF + logistic regression baseline (D29). Reads train and validation only.

Run from the repo root:  python ml/src/train_baseline.py
The test split is never read here (D06, D36). The external corpus is never read here (D28, D53).
Writes ml/reports/v2/baseline_validation.md and ml/models/tfidf_baseline/baseline_tfidf_lr.joblib.
"""
import argparse
import sys
from datetime import datetime

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix, f1_score
from sklearn.pipeline import make_pipeline

from source_audit import PROCESSED, PROCESSED_V3, REPORTS, REPORTS_V3, SEED, TFIDF_MODEL, TFIDF_MODEL_V3, md_table

FOLDER = {"v2": (PROCESSED, REPORTS, TFIDF_MODEL), "v3": (PROCESSED_V3, REPORTS_V3, TFIDF_MODEL_V3)}
PROCESSED_DIR = PROCESSED          # set by main() from --version

CLASSES = ["clean", "offensive", "hate", "threat"]


def load(name):
    df = pd.read_csv(PROCESSED_DIR / f"{name}.csv", encoding="utf-8", dtype=str, keep_default_na=False)
    df["label_id"] = df.label_id.astype(int)
    return df


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--version", choices=FOLDER, default="v2")
    args = parser.parse_args()
    global PROCESSED_DIR
    PROCESSED_DIR, REPORTS_DIR, MODEL_PATH = FOLDER[args.version]
    train, validation = load("train"), load("validation")
    model = make_pipeline(
        TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=2, sublinear_tf=True),
        LogisticRegression(class_weight="balanced", max_iter=2000, random_state=SEED),
    )
    model.fit(train.text, train.label_id)
    pred = model.predict(validation.text)
    y = validation.label_id

    report = classification_report(y, pred, labels=range(4), target_names=CLASSES, digits=3, zero_division=0)
    matrix = confusion_matrix(y, pred, labels=range(4))
    macro = f1_score(y, pred, average="macro", labels=range(4))
    threat_pred = pred == 3
    threat_true = y == 3
    tp = int((threat_pred & threat_true).sum())
    threat_precision = tp / max(int(threat_pred.sum()), 1)
    threat_recall = tp / max(int(threat_true.sum()), 1)

    per_source = []
    for source, rows in validation.assign(pred=pred).groupby("source"):
        per_source.append({"source": source, "rows": len(rows),
                           "accuracy": round(float((rows.pred == rows.label_id).mean()), 3),
                           "macro_f1": round(float(f1_score(rows.label_id, rows.pred, average="macro",
                                                           labels=range(4), zero_division=0)), 3)})

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, MODEL_PATH)

    matrix_df = pd.DataFrame(matrix, index=[f"true {c}" for c in CLASSES], columns=[f"pred {c}" for c in CLASSES])
    matrix_table = md_table(matrix_df.reset_index().rename(columns={"index": "true / predicted"}))
    run = datetime.now().strftime("%Y-%m-%d %H:%M")
    text = f"""# Phase 7a: TF-IDF + logistic regression baseline (validation only)

Run: {run} (local time). Command: `python ml/src/train_baseline.py {' '.join(sys.argv[1:])}`. No test or external data was read.
Settings (D29): char_wb 2-5, min_df 2, sublinear_tf; logistic regression, balanced class weights, seed {SEED}.
Train rows {len(train):,}; validation rows {len(validation):,}. Default decision rule (argmax); thresholds are set in Phase 8 (D34).

## Per class (validation)
```
{report}```

Macro F1 (validation): **{macro:.3f}**

## Threat (D34: precision and recall together)
- Precision: **{threat_precision:.3f}** ({tp} correct of {int(threat_pred.sum())} predicted threat)
- Recall: **{threat_recall:.3f}** ({tp} of {int(threat_true.sum())} true threat)

## Confusion matrix (validation; rows true, columns predicted)
{matrix_table}

## Per source (validation, R1 source confound)
{md_table(pd.DataFrame(per_source))}

Model saved to `{MODEL_PATH.relative_to(MODEL_PATH.parents[2]).as_posix()}` (git-ignored).
"""
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    (REPORTS_DIR / "baseline_validation.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
