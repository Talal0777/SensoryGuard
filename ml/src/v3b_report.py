"""Status: active.
v3b (D65): learning curves and fit diagnosis, train against validation, evaluation matrix, 5-fold cross-validation.
Uses train, validation and cross-validation on those two. Never reads test.csv.

Run from the repo root, after ml/results/v3b/results_v3b.zip is in place:
    python ml/src/v3b_report.py
Adds the transformer cross-validation if ml/results/v3b/cv_results_v3b.zip is there.
Writes ml/reports/v3b/fit_diagnosis.md, evaluation_matrix.md and figures/.
"""
import io
import itertools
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
from sklearn.metrics import precision_recall_fscore_support, roc_auc_score

import evaluation_matrix_v3 as matrix
import v2_eval as ev
from evaluate_validation import Results
from source_audit import REPORTS_V3B, RESULTS_V3B, TFIDF_MODEL_V3

NAMES = {"tfidf_baseline": "TF-IDF + LR", "mbert": "mBERT v3b", "xlmr": "XLM-R v3b"}
TRANSFORMERS = ("mbert", "xlmr")
SCRIPTS = ("Roman Urdu", "Urdu")
K, MAX_EPOCHS = 5, 20
# Fit rule, fixed before any v3b result existed (D65). Applied to the kept epoch of the best seed, argmax scores.
LOW_TRAIN, WIDE_GAP = 0.90, 0.05
ZIP, CV_ZIP = RESULTS_V3B / "results_v3b.zip", RESULTS_V3B / "cv_results_v3b.zip"
FIGURES = REPORTS_V3B / "figures"
METRICS = ["accuracy", "macro precision", "macro recall", "macro F1", "ROC-AUC (macro, one-vs-rest)"]


def read_probs(results, name, split, frame):
    part = pd.read_csv(io.BytesIO(results.read(f"{name}_{split}_probs.csv")), dtype={"key": str}, keep_default_na=False)
    if list(part.key) != list(frame.key):
        sys.exit(f"STOP: {name} {split} scores were made on a different file.")
    return part[ev.PROB_COLUMNS].to_numpy()


def diagnose(history):
    """(kept epoch row, verdict, reasons). history: one row per epoch of one run."""
    kept = history.loc[history.val_macro_f1.idxmax()]        # first best epoch, as in training
    gap = kept.train_macro_f1 - kept.val_macro_f1
    under, over, reasons = False, False, []
    if kept.train_macro_f1 < LOW_TRAIN:
        under = True
        reasons.append(f"training macro F1 is only {kept.train_macro_f1:.3f} (below {LOW_TRAIN:.2f})")
    if kept.epoch == MAX_EPOCHS:
        under = True
        reasons.append(f"validation was still at its best at the last allowed epoch ({MAX_EPOCHS})")
    if gap > WIDE_GAP:
        over = True
        reasons.append(f"training is {gap:.3f} above validation (more than {WIDE_GAP:.2f})")
    if not reasons:
        reasons.append(f"training macro F1 {kept.train_macro_f1:.3f} is high and only {gap:.3f} above validation")
    verdict = "shows both signs" if under and over else "underfits" if under else "overfits" if over else "neither"
    last = history.iloc[-1]
    if last.epoch > kept.epoch:
        reasons.append(f"from the kept epoch {int(kept.epoch)} to the last epoch {int(last.epoch)}, training F1 moved "
                       f"{last.train_macro_f1 - kept.train_macro_f1:+.3f}, validation F1 {last.val_macro_f1 - kept.val_macro_f1:+.3f} "
                       f"and validation loss {last.val_loss - kept.val_loss:+.3f}")
    return kept, verdict, reasons


def curve_figure(name, seed, history, kept_epoch):
    fig, (f1, loss) = plt.subplots(1, 2, figsize=(10, 4))
    for ax, columns, title in ((f1, ("train_macro_f1", "val_macro_f1"), "macro F1"), (loss, ("train_eval_loss", "val_loss"), "weighted loss")):
        for column, label, style in zip(columns, ("training", "validation"), ("-", "--")):
            ax.plot(history.epoch, history[column], style, marker="o", markersize=3, label=label)
        ax.axvline(kept_epoch, color="grey", linewidth=0.8, label="kept epoch")
        ax.set(xlabel="epoch", title=title)
        ax.legend()
    fig.suptitle(f"{NAMES[name]}, seed {seed}")
    fig.tight_layout()
    fig.savefig(FIGURES / f"curves_{name}.png", dpi=150)
    plt.close(fig)


def by_script(frame, probs, pred):
    """(scope, rows, scores) for all rows and for each script."""
    y = frame.label_id.to_numpy()
    out = [("all", len(y), matrix.scores(y, probs, pred))]
    for script in SCRIPTS:
        mask = (frame.script == script).to_numpy()
        out.append((script, int(mask.sum()), matrix.scores(y[mask], probs[mask], pred[mask])))
    return out


def fit_report(results):
    seeds, sections, verdicts = [], [], []
    for name in TRANSFORMERS:
        runs = {int(m.rsplit("_s", 1)[1][:-4]): pd.read_csv(io.BytesIO(results.read(m)))
                for m in sorted(results.names()) if m.startswith(f"logs/{name}_s")}
        if not runs:
            sys.exit(f"STOP: no training logs for {name}.")
        for seed, history in runs.items():
            kept = history.loc[history.val_macro_f1.idxmax()]
            seeds.append((NAMES[name], seed, len(history), int(kept.epoch), kept.train_macro_f1, kept.val_macro_f1,
                          kept.train_macro_f1 - kept.val_macro_f1))
        best = max(runs, key=lambda s: runs[s].val_macro_f1.max())
        history = runs[best]
        kept, verdict, reasons = diagnose(history)
        curve_figure(name, best, history, kept.epoch)
        verdicts.append((NAMES[name], best, int(kept.epoch), len(history), verdict))
        columns = ["epoch", "train_macro_f1", "val_macro_f1", "train_eval_loss", "val_loss"]
        rows = [(int(r[0]), *map(float, r[1:])) for r in history[columns].itertuples(index=False)]
        sections.append(f"## {NAMES[name]}: {verdict}\nBest seed {best}. " + "; ".join(reasons) + ".\n\n"
                        f"![learning curves](figures/curves_{name}.png)\n\n{ev.table(columns, rows)}")

    text = f"""# v3b: underfitting or overfitting (train and validation only)

Run: {datetime.now():%Y-%m-%d %H:%M}. Command: `python ml/src/v3b_report.py`.

Rule, fixed before the results (D65), on the kept epoch of the best seed: **underfits** if training macro F1 is below
{LOW_TRAIN:.2f} or the kept epoch is the last allowed one; **overfits** if training is more than {WIDE_GAP:.2f} above validation.
These two limits are a rule of thumb, not a standard. The kept model is the best validation epoch, so "overfits" means it
fits training rows better than new ones, not that an earlier epoch would have done better. Validation also chose the epoch
and the seed, so the real gap is probably a little wider. Training scores are measured with dropout off.

{ev.table(['model', 'best seed', 'kept epoch', 'epochs run', 'verdict'], verdicts)}

## Every seed
{ev.table(['model', 'seed', 'epochs run', 'kept epoch', 'train macro F1', 'validation macro F1', 'gap'], seeds)}

{chr(10).join(sections)}
"""
    (REPORTS_V3B / "fit_diagnosis.md").write_text(text, encoding="utf-8")


def cross_validation(train, validation):
    """{model: {scope: [scores per fold]}}, argmax rule. Same folds as the v3 TF-IDF cross-validation."""
    full = pd.concat([train, validation], ignore_index=True)
    full["fold"] = ev.cv_folds(full, K)
    baseline = joblib.load(TFIDF_MODEL_V3)
    probs = {"tfidf_baseline": np.zeros((len(full), 4))}
    for k in range(K):
        held = (full.fold == k).to_numpy()
        model = clone(baseline).fit(full.text[~held], full.label_id[~held])
        probs["tfidf_baseline"][held] = model.predict_proba(full.text[held])
        print("TF-IDF fold", k, "done", flush=True)
    if CV_ZIP.exists():
        with zipfile.ZipFile(CV_ZIP) as z:
            for name in TRANSFORMERS:
                part = pd.read_csv(io.BytesIO(z.read(f"{name}_cv_probs.csv")), dtype={"key": str}, keep_default_na=False).set_index("key")
                if len(part) != len(full) or not part.index.is_unique or set(part.index) != set(full.key):
                    sys.exit(f"STOP: {name} cross-validation was run on different files.")
                part = part.loc[full.key]
                if (part.fold.to_numpy() != full.fold.to_numpy()).any():
                    sys.exit(f"STOP: {name} folds differ from the local ones.")
                probs[name] = part[ev.PROB_COLUMNS].to_numpy()
    out = {name: {} for name in probs}
    for name, p in probs.items():
        for k in range(K):
            held = (full.fold == k).to_numpy()
            for scope, _, s in by_script(full[held], p[held], p[held].argmax(1)):
                out[name].setdefault(scope, []).append(s)
    return len(full), out


def cv_section(cv):
    spread = lambda values: f"{np.mean(values):.3f} ± {np.std(values, ddof=1):.3f}"
    parts = []
    for scope in ("all", *SCRIPTS):
        rows = [(m, *(spread([f[m] for f in cv[n][scope]]) for n in cv)) for m in METRICS]
        parts.append(f"### {scope}\n{ev.table(['mean ± standard deviation', *(NAMES[n] for n in cv)], rows)}")
    folds = ev.table(["fold", *(f"{NAMES[n]} macro F1" for n in cv)],
                     [(k, *(cv[n]["all"][k]["macro F1"] for n in cv)) for k in range(K)])
    pairs = []
    for (a, b), scope in itertools.product(itertools.combinations(cv, 2), ("all", *SCRIPTS)):
        x, y = (np.array([f["macro F1"] for f in cv[n][scope]]) for n in (a, b))
        difference, widest = x.mean() - y.mean(), max(x.std(ddof=1), y.std(ddof=1))
        verdict = "larger than the fold-to-fold spread" if abs(difference) > widest else "**not** larger than the fold-to-fold spread"
        pairs.append((f"{NAMES[a]} minus {NAMES[b]}", scope, f"{difference:+.3f}", f"{widest:.3f}", f"{int((x > y).sum())} of {K}", verdict))
    missing = "" if "mbert" in cv else "**mBERT and XLM-R cross-validation has not been run**.\n\n"
    head = ["difference in macro F1", "rows", "mean", "widest fold spread", "folds where the first is higher", "verdict"]
    compare = ev.table(head, pairs) if pairs else "No pair to compare yet."
    return f"""{missing}{chr(10).join(parts)}

{folds}

### Are the differences larger than the spread?
"Larger" means the difference of the means exceeds the larger of the two standard deviations. With {K} folds this is a
description, not a significance test.

{compare}"""


def main():
    if not ZIP.exists():
        sys.exit(f"STOP: {ZIP} is not there yet. Run notebooks/v3b/08_train_transformers_v3b.ipynb first.")
    train, validation = matrix.load("train"), matrix.load("validation")
    y = validation.label_id.to_numpy()
    results = Results(ZIP)
    FIGURES.mkdir(parents=True, exist_ok=True)
    matrix.FIGURES, matrix.NAMES = FIGURES, NAMES
    fit_report(results)

    baseline = joblib.load(TFIDF_MODEL_V3)
    probs = {"tfidf_baseline": (baseline.predict_proba(train.text), baseline.predict_proba(validation.text))}
    for name in TRANSFORMERS:
        probs[name] = (read_probs(results, name, "train", train), read_probs(results, name, "validation", validation))

    head = ["model", "rows", "count", *(f"{m.split(' (')[0]} {split}" for m in METRICS for split in ("train", "val")), "macro F1 gap"]
    gaps, argmax_rows, thresholds, sections = [], [], {}, []
    for name, (p_train, p_val) in probs.items():
        thresholds[name] = t = ev.tune_thresholds(p_val, y)
        pred = ev.decide(p_val, t)
        for (scope, _, a), (_, n_val, b) in zip(by_script(train, p_train, ev.decide(p_train, t)), by_script(validation, p_val, pred)):
            count = f"{int((train.script == scope).sum()) if scope != 'all' else len(train)} / {n_val}"
            gaps.append((NAMES[name], scope, count, *(v for m in METRICS for v in (a[m], b[m])), a["macro F1"] - b["macro F1"]))
        for scope, _, s in by_script(validation, p_val, p_val.argmax(1)):
            argmax_rows.append((NAMES[name], scope, *(s[m] for m in METRICS)))
        precision, recall, f1, support = precision_recall_fscore_support(y, pred, labels=range(4), zero_division=0)
        rows = [(c, precision[i], recall[i], f1[i], roc_auc_score(y == i, p_val[:, i]), int(support[i])) for i, c in enumerate(ev.CLASSES)]
        _, confusion = ev.class_tables(y, pred)
        matrix.confusion_figure(name, y, pred)
        matrix.roc_figure(name, y, p_val)
        sections.append(f"## {NAMES[name]} (validation, thresholded)\n"
                        f"{ev.table(['class', 'precision', 'recall', 'F1', 'ROC-AUC', 'rows'], rows)}\n\n{confusion}\n\n"
                        f"![confusion matrix](figures/confusion_{name}.png)\n![ROC curves](figures/roc_{name}.png)")

    n_cv, cv = cross_validation(train, validation)
    text = f"""# v3b evaluation matrix (train, validation, cross-validation; test split not read)

Run: {datetime.now():%Y-%m-%d %H:%M}. Command: `python ml/src/v3b_report.py`.
Labels are single-annotator (D50). Thresholds are chosen on validation (D34) and then applied to train as well. The
transformer epoch and seed were also chosen on validation, so validation scores are slightly optimistic. Learning curves
and the underfitting / overfitting verdicts are in `fit_diagnosis.md`. TF-IDF is the v3 baseline, unchanged.

## Train against validation (thresholded)
Macro averages run over the classes a script has; Urdu has no threat rows. Count is train / validation rows.

{ev.table(head, gaps)}

## Validation without thresholds (argmax)
{ev.table(['model', 'rows', *METRICS], argmax_rows)}

Thresholds used above: {"; ".join(f"{NAMES[n]} " + ", ".join(f"{c} {v}" for c, v in zip(ev.CLASSES, t)) for n, t in thresholds.items())}.

{chr(10).join(sections)}

## 5-fold cross-validation
Folds over train + validation ({n_cv:,} rows), stratified by script, source and class, seed 42, argmax rule, one seed per
fold. TF-IDF is fitted on four folds; the transformers hold out 10% of those four folds for early stopping.
Near-copies can fall in different folds (about 1.6% between train and validation).

{cv_section(cv)}
"""
    (REPORTS_V3B / "evaluation_matrix.md").write_text(text, encoding="utf-8")
    print("Wrote", REPORTS_V3B / "fit_diagnosis.md", "and", REPORTS_V3B / "evaluation_matrix.md")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
