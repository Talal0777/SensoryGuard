"""Status: active.
v3 evaluation matrix: accuracy, precision, recall, F1, confusion matrix, ROC curves and AUC, 5-fold cross-validation.
Validation and cross-validation on train + validation only. Never reads test.csv.

Run from the repo root:  python ml/src/evaluation_matrix_v3.py
Needs the v3 TF-IDF baseline, ml/results/v3 and reports/v3/thresholds.json. Reads ml/results/v3/cv_results.zip if present.
Writes ml/reports/v3/evaluation_matrix.md and ml/reports/v3/figures/*.png.
"""
import io
import json
import sys
import zipfile
from datetime import datetime

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, precision_recall_fscore_support, roc_auc_score,
                             roc_curve)

import v2_eval as ev
from evaluate_validation import Results
from source_audit import PROCESSED_V3, REPORTS_V3, RESULTS_V3, TFIDF_MODEL_V3

NAMES = {"tfidf_baseline": "TF-IDF + LR", "mbert": "mBERT", "xlmr": "XLM-R"}
K = 5
FIGURES = REPORTS_V3 / "figures"
CV_ZIP = RESULTS_V3 / "cv_results.zip"


def load(name):
    df = pd.read_csv(PROCESSED_V3 / f"{name}.csv", encoding="utf-8", dtype=str, keep_default_na=False)
    df["label_id"] = df.label_id.astype(int)
    return df


def scores(y, probs, pred):
    """Overall numbers. Macro averages run over the classes present in y (Urdu has no threat)."""
    present = sorted(set(y))
    out = {"accuracy": accuracy_score(y, pred)}
    for average in ("macro", "weighted"):
        p, r, f, _ = precision_recall_fscore_support(y, pred, labels=present, average=average, zero_division=0)
        out |= {f"{average} precision": p, f"{average} recall": r, f"{average} F1": f}
    out["ROC-AUC (macro, one-vs-rest)"] = float(np.mean([roc_auc_score(y == c, probs[:, c]) for c in present]))
    out["ROC-AUC harmful vs clean"] = roc_auc_score(y != 0, 1 - probs[:, 0])
    return out


def confusion_figure(name, y, pred):
    matrix = confusion_matrix(y, pred, labels=range(4))
    share = matrix / matrix.sum(axis=1, keepdims=True).clip(min=1)
    fig, ax = plt.subplots(figsize=(5.5, 4.8))
    image = ax.imshow(share, cmap="Blues", vmin=0, vmax=1)
    for i in range(4):
        for j in range(4):
            ax.text(j, i, f"{matrix[i, j]}\n{share[i, j]:.0%}", ha="center", va="center", color="white" if share[i, j] > 0.5 else "black")
    ax.set(xticks=range(4), yticks=range(4), xticklabels=ev.CLASSES, yticklabels=ev.CLASSES,
           xlabel="predicted", ylabel="true", title=f"{NAMES[name]}: v3 validation (thresholded)")
    fig.colorbar(image, label="share of true class")
    fig.tight_layout()
    fig.savefig(FIGURES / f"confusion_{name}.png", dpi=150)
    plt.close(fig)


def roc_figure(name, y, probs):
    fig, ax = plt.subplots(figsize=(5.5, 5))
    for c, label in enumerate(ev.CLASSES):
        fpr, tpr, _ = roc_curve(y == c, probs[:, c])
        ax.plot(fpr, tpr, label=f"{label} (AUC {roc_auc_score(y == c, probs[:, c]):.3f})")
    ax.plot([0, 1], [0, 1], "k--", linewidth=0.8)
    ax.set(xlabel="false positive rate", ylabel="true positive rate", title=f"{NAMES[name]}: ROC, one class against the rest")
    ax.legend(loc="lower right")
    fig.tight_layout()
    fig.savefig(FIGURES / f"roc_{name}.png", dpi=150)
    plt.close(fig)


def cv_rows(full, probs):
    """One dict of scores per fold, argmax rule (no thresholds are tuned inside cross-validation)."""
    return [scores(full.label_id[full.fold == k].to_numpy(), probs[full.fold == k], probs[full.fold == k].argmax(1))
            for k in range(K)]


def cross_validation(train, validation):
    full = pd.concat([train, validation], ignore_index=True)
    full["fold"] = ev.cv_folds(full, K)
    baseline = joblib.load(TFIDF_MODEL_V3)
    probs = np.zeros((len(full), 4))
    for k in range(K):
        held = (full.fold == k).to_numpy()
        model = clone(baseline).fit(full.text[~held], full.label_id[~held])
        probs[held] = model.predict_proba(full.text[held])
        print("TF-IDF fold", k, "done", flush=True)
    out = {"tfidf_baseline": cv_rows(full, probs)}
    if CV_ZIP.exists():
        with zipfile.ZipFile(CV_ZIP) as z:
            for name in ("mbert", "xlmr"):
                part = pd.read_csv(io.BytesIO(z.read(f"{name}_cv_probs.csv")), dtype={"key": str}, keep_default_na=False).set_index("key")
                if len(part) != len(full) or not part.index.is_unique or set(part.index) != set(full.key):
                    sys.exit(f"STOP: {name} cross-validation was run on different files.")
                part = part.loc[full.key]
                if (part.fold.to_numpy() != full.fold.to_numpy()).any():
                    sys.exit(f"STOP: {name} folds differ from the local ones.")
                out[name] = cv_rows(full, part[ev.PROB_COLUMNS].to_numpy())
    return len(full), out


def main():
    train, validation = load("train"), load("validation")
    y = validation.label_id.to_numpy()
    summary = json.loads((REPORTS_V3 / "thresholds.json").read_text(encoding="utf-8"))
    probs = {"tfidf_baseline": joblib.load(TFIDF_MODEL_V3).predict_proba(validation.text)}
    results = Results(RESULTS_V3)
    for name in ("mbert", "xlmr"):
        part = pd.read_csv(io.BytesIO(results.read(f"{name}_validation_probs.csv")), dtype={"key": str}, keep_default_na=False)
        if list(part.key) != list(validation.key):
            sys.exit(f"STOP: {name} was scored on a different validation file.")
        probs[name] = part[ev.PROB_COLUMNS].to_numpy()
    FIGURES.mkdir(parents=True, exist_ok=True)

    overall, by_script, per_class, sections = {}, [], {}, []
    for name, p in probs.items():
        pred = ev.decide(p, summary[name]["thresholds"])
        if abs(ev.macro_f1(y, pred) - summary[name]["validation_macro_f1"]) > 1e-6:
            sys.exit(f"STOP: {name} does not reproduce the macro F1 in thresholds.json.")
        overall[name] = (scores(y, p, p.argmax(1)), scores(y, p, pred))
        for script in ("Roman Urdu", "Urdu"):
            mask = (validation.script == script).to_numpy()
            s = scores(y[mask], p[mask], pred[mask])
            by_script.append((NAMES[name], script, int(mask.sum()), s["accuracy"], s["macro precision"], s["macro recall"],
                              s["macro F1"], s["ROC-AUC (macro, one-vs-rest)"]))
        precision, recall, f1, support = precision_recall_fscore_support(y, pred, labels=range(4), zero_division=0)
        rows = [(c, precision[i], recall[i], f1[i], roc_auc_score(y == i, p[:, i]), int(support[i])) for i, c in enumerate(ev.CLASSES)]
        _, matrix = ev.class_tables(y, pred)
        confusion_figure(name, y, pred)
        roc_figure(name, y, p)
        sections.append(f"## {NAMES[name]} (validation, thresholded)\n"
                        f"{ev.table(['class', 'precision', 'recall', 'F1', 'ROC-AUC', 'rows'], rows)}\n\n{matrix}\n\n"
                        f"![confusion matrix](figures/confusion_{name}.png)\n![ROC curves](figures/roc_{name}.png)")

    head = ["metric", *(f"{NAMES[n]} ({rule})" for n in probs for rule in ("argmax", "thresholded"))]
    metrics = list(overall["mbert"][0])
    summary_rows = [(m, *(overall[n][i][m] for n in probs for i in (0, 1))) for m in metrics]

    n_cv, cv = cross_validation(train, validation)
    cv_table = ev.table(["metric (mean ± standard deviation over folds)", *(NAMES[n] for n in cv)],
                        [(m, *(f"{np.mean([f[m] for f in cv[n]]):.3f} ± {np.std([f[m] for f in cv[n]], ddof=1):.3f}" for n in cv))
                         for m in metrics])
    fold_table = ev.table(["fold", *(f"{NAMES[n]} macro F1" for n in cv)],
                          [(k, *(cv[n][k]["macro F1"] for n in cv)) for k in range(K)])
    missing = "" if "mbert" in cv else "\n**mBERT and XLM-R cross-validation has not been run**.\n"

    text = f"""# v3 evaluation matrix (validation and cross-validation; test split not read)

Run: {datetime.now():%Y-%m-%d %H:%M}. Command: `python ml/src/evaluation_matrix_v3.py`.
Validation: {len(validation):,} rows. Labels are single-annotator (D50). Thresholds come from this validation split (D34), and the
transformer seed was picked on it, so those columns are slightly optimistic. ROC curves and AUC do not depend on thresholds.

## Summary (validation)
{ev.table(head, summary_rows)}

## Per script (validation, thresholded)
Averages run over the classes a script has; Urdu has no threat rows.

{ev.table(['model', 'script', 'rows', 'accuracy', 'macro precision', 'macro recall', 'macro F1', 'ROC-AUC (macro)'], by_script)}

## 5-fold cross-validation
Folds over train + validation ({n_cv:,} rows), stratified by script, source and class, seed 42, argmax rule.
TF-IDF is refitted on four folds. The transformers also hold out 10% of those four folds for early stopping.
Near-copies can fall in different folds, as between train and validation (about 1.6%).
{missing}
{cv_table}

{fold_table}

{chr(10).join(sections)}
"""
    (REPORTS_V3 / "evaluation_matrix.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
