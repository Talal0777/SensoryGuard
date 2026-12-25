"""Status: active.
Phase 9 (D37): v1-style binary models against v2, both trained on v2 train and scored on v2 validation.

Run from the repo root:
    python ml/src/compare_v1_v2.py                                        # TF-IDF rows only
    python ml/src/compare_v1_v2.py --results               # adds the mBERT rows (ml/results/v2/results.zip)
Never reads the test split.
"""
import argparse
import io
import json
import sys
import zipfile
from datetime import datetime

import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import precision_recall_fscore_support, f1_score
from sklearn.pipeline import make_pipeline

import v2_eval as ev
from source_audit import PROCESSED, REPORTS, RESULTS_ZIP, TFIDF_MODEL


def load(name):
    df = pd.read_csv(PROCESSED / f"{name}.csv", encoding="utf-8", dtype=str, keep_default_na=False)
    df["label_id"] = df.label_id.astype(int)
    return df


def binary_row(name, y, pred):
    p, r, f, _ = precision_recall_fscore_support(y, pred, average="binary", zero_division=0)
    return (name, float(p), float(r), float(f), float(f1_score(y, pred, average="macro")))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--results", nargs="?", const=str(RESULTS_ZIP))
    args = parser.parse_args()
    train, validation = load("train"), load("validation")
    y = (validation.label_id > 0).astype(int)

    v1 = make_pipeline(TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), min_df=2, sublinear_tf=True),
                       LogisticRegression(max_iter=2000, class_weight="balanced"))
    v1.fit(train.text, (train.label_id > 0).astype(int))
    v2 = joblib.load(TFIDF_MODEL)
    probs = v2.predict_proba(validation.text)
    rows = [binary_row("v1-style TF-IDF (binary training)", y, v1.predict(validation.text)),
            binary_row("v2 TF-IDF (four classes, collapsed, argmax)", y, probs.argmax(1) > 0)]
    missing = "mBERT rows are missing until the Colab results exist."
    if args.results:
        with zipfile.ZipFile(args.results) as z:
            if "logs/v1_mbert.json" in z.namelist():
                m = json.loads(z.read("logs/v1_mbert.json"))
                rows.append(("v1-style mBERT (binary training)", m["precision"], m["recall"], m["f1"], m["macro_f1"]))
            val = pd.read_csv(io.BytesIO(z.read("mbert_validation_probs.csv")), keep_default_na=False)
            if list(val.key.astype(str)) != list(validation.key):
                sys.exit("STOP: the results were scored on a different validation file.")
            rows.append(("v2 mBERT (four classes, collapsed, argmax)",
                         *binary_row("", y, val[ev.PROB_COLUMNS].to_numpy().argmax(1) > 0)[1:]))
            missing = ""

    text = f"""# Phase 9: v1 against v2 (validation)

Run: {datetime.now():%Y-%m-%d %H:%M}. Command: `python ml/src/compare_v1_v2.py {' '.join(sys.argv[1:])}`.
All models are trained on v2 train and scored on v2 validation ({len(validation):,} rows), harmful vs clean.
{missing}

{ev.table(["model", "precision", "recall", "f1 (harmful)", "macro f1"], rows)}

## Not like for like (D37)
- These are v1 *settings*, not the v1 models: v1 was trained on a different data pool, with its own text
  normalisation. Both are replaced here by v2 data and the original text, so only the training target differs.
- The v1 figures in `docs/progress.md` come from the v1 validation split and cannot be compared with this table.
- A binary model cannot tell offensive, hate and threat apart; this table does not credit v2 for doing so.
"""
    (REPORTS / "v1_vs_v2.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
