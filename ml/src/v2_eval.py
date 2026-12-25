"""Status: active.
Shared v2 evaluation code (D34, D35, D36, D53). Used locally and inside the Colab notebooks.

Needs only numpy, pandas and scikit-learn.
"""
import numpy as np
import pandas as pd
from sklearn.metrics import (average_precision_score, confusion_matrix, f1_score,
                             precision_recall_fscore_support)
from sklearn.model_selection import StratifiedKFold

CLASSES = ["clean", "offensive", "hate", "threat"]
PROB_COLUMNS = [f"p_{c}" for c in CLASSES]
GRID = np.round(np.arange(0.05, 0.96, 0.025), 3)
SEED = 42


def decide(probs, thresholds):
    """Class with the largest probability / threshold. Equal thresholds give plain argmax."""
    return (np.asarray(probs) / np.asarray(thresholds)).argmax(axis=1)


def macro_f1(y, pred):
    return float(f1_score(y, pred, labels=range(len(CLASSES)), average="macro", zero_division=0))


def tune_thresholds(probs, y):
    """D34: one threshold per class, chosen on validation by coordinate search on macro F1."""
    thresholds = np.full(len(CLASSES), 0.5)
    best = macro_f1(y, decide(probs, thresholds))
    for _ in range(3):
        for i in range(len(CLASSES)):
            for value in GRID:
                trial = thresholds.copy()
                trial[i] = value
                score = macro_f1(y, decide(probs, trial))
                if score > best:
                    best, thresholds = score, trial
    return [float(t) for t in thresholds]


def table(header, rows):
    fmt = lambda v: f"{v:.3f}" if isinstance(v, (float, np.floating)) else str(v)
    out = ["| " + " | ".join(header) + " |", "|" + "---|" * len(header)]
    return "\n".join(out + ["| " + " | ".join(fmt(v) for v in row) + " |" for row in rows])


def class_tables(y, pred):
    p, r, f, n = precision_recall_fscore_support(y, pred, labels=range(4), zero_division=0)
    per_class = table(["class", "precision", "recall", "f1", "rows"],
                      [(c, p[i], r[i], f[i], int(n[i])) for i, c in enumerate(CLASSES)])
    matrix = confusion_matrix(y, pred, labels=range(4))
    confusion = table(["true / predicted", *CLASSES], [(c, *matrix[i]) for i, c in enumerate(CLASSES)])
    return per_class, confusion


def threat_line(y, pred):
    """D34: threat precision and recall are always reported together."""
    y, pred = np.asarray(y), np.asarray(pred)
    hit, said, real = int(((y == 3) & (pred == 3)).sum()), int((pred == 3).sum()), int((y == 3).sum())
    base = real / len(y)
    return (f"Threat precision **{hit / max(said, 1):.3f}** ({hit}/{said}), recall **{hit / max(real, 1):.3f}** "
            f"({hit}/{real}), base rate {base:.3f}.")


def source_table(frame, pred):
    """R1 source confound. F1 is averaged over the classes that source actually has."""
    rows = []
    for source, part in frame.assign(pred=pred).groupby("source"):
        present = sorted(part.label_id.unique())
        score = float(f1_score(part.label_id, part.pred, labels=present, average="macro", zero_division=0))
        rows.append((source, len(part), float((part.pred == part.label_id).mean()),
                     score, ", ".join(CLASSES[i] for i in present)))
    return table(["source", "rows", "accuracy", "F1 over its classes", "classes it has"], rows)


def script_tables(frame, probs, thresholds):
    """v3 (D61): scores per script (Roman Urdu, Urdu), validation only. F1 is averaged over the classes that script has.

    Returns a summary table and one per-class table per script. Urdu has no threat rows, so its threat row shows 0 rows.
    """
    probs = np.asarray(probs)
    argmax, tuned = probs.argmax(1), decide(probs, thresholds)
    summary, details = [], []
    for script in sorted(frame.script.unique()):
        mask = (frame.script == script).to_numpy()
        y = frame.label_id.to_numpy()[mask]
        present = sorted(set(y))
        score = lambda pred: float(f1_score(y, pred[mask], labels=present, average="macro", zero_division=0))
        summary.append((script, int(mask.sum()), float((argmax[mask] == y).mean()), score(argmax), float((tuned[mask] == y).mean()), score(tuned),
                        ", ".join(CLASSES[i] for i in present)))
        per_class, confusion = class_tables(y, tuned[mask])
        details.append(f"### {script} (thresholded)\n{per_class}\n\n{confusion}")
    head = table(["script", "rows", "accuracy (argmax)", "macro F1 (argmax)", "accuracy (thresholded)", "macro F1 (thresholded)", "classes it has"], summary)
    return head, "\n\n".join(details)


def external_table(external, probs, thresholds):
    """D35, D53: clean vs non-clean on the external corpus, with and without conflicting-label rows.

    `external` needs columns toxic (0/1) and conflict (0/1), in the same order as `probs`.
    """
    probs = np.asarray(probs)
    harmful = (decide(probs, thresholds) != 0).astype(int)
    score = 1.0 - probs[:, 0]
    toxic = external.toxic.astype(int).to_numpy()
    keep_all = np.ones(len(external), dtype=bool)
    without = external.conflict.astype(int).to_numpy() == 0
    rows = []
    for name, keep in (("all rows", keep_all), ("without conflicting-label rows", without)):
        y, p = toxic[keep], harmful[keep]
        precision, recall, f1, _ = precision_recall_fscore_support(y, p, average="binary", zero_division=0)
        rows.append((name, int(keep.sum()), float(y.mean()), float(average_precision_score(y, score[keep])),
                     float(precision), float(recall), float(f1)))
    out = table(["scope", "rows", "base rate", "PR-AUC", "precision", "recall", "f1"], rows)
    gap = ", ".join(f"{n} {rows[1][i] - rows[0][i]:+.4f}" for i, n in ((3, "PR-AUC"), (4, "precision"), (5, "recall")))
    return out + f"\n\nDifference (without minus all): {gap}."


def script_scores(frame, probs, thresholds):
    """Macro F1 per script (over the classes that script has), argmax and thresholded. For the JSON summary."""
    probs = np.asarray(probs)
    out = {}
    for script in sorted(frame.script.unique()):
        mask = (frame.script == script).to_numpy()
        y = frame.label_id.to_numpy()[mask]
        present = sorted(set(y))
        f = lambda pred: float(f1_score(y, pred[mask], labels=present, average="macro", zero_division=0))
        out[script] = {"rows": int(mask.sum()), "macro_f1_argmax": f(probs.argmax(1)), "macro_f1_thresholded": f(decide(probs, thresholds))}
    return out


def cv_folds(frame, k=5, seed=SEED):
    """v3 cross-validation: a fold number per row of train + validation, stratified by script, source and class."""
    strata = frame.script + "|" + frame.source + "|" + frame.label
    strata = strata.mask(strata.map(strata.value_counts()) < 2 * k, "rare")
    fold = np.zeros(len(frame), dtype=int)
    for i, (_, held) in enumerate(StratifiedKFold(k, shuffle=True, random_state=seed).split(frame, strata)):
        fold[held] = i
    return fold


def external_scores(external, probs, thresholds):
    """The 'all rows' line of external_table as numbers."""
    probs = np.asarray(probs)
    harmful = (decide(probs, thresholds) != 0).astype(int)
    toxic = external.toxic.astype(int).to_numpy()
    p, r, f, _ = precision_recall_fscore_support(toxic, harmful, average="binary", zero_division=0)
    return {"rows": len(toxic), "base_rate": float(toxic.mean()), "pr_auc": float(average_precision_score(toxic, 1.0 - probs[:, 0])),
            "precision": float(p), "recall": float(r), "f1": float(f)}


def error_rows(frame, probs, pred, n=50, seed=SEED, reserve=None):
    """D36: up to n false positives (clean flagged as harmful) and n false negatives (harmful passed as clean).

    reserve (v3): {kind: (function(pool) -> boolean mask, k)} puts up to k rows of that group into the n, the rest is random.
    """
    data = frame.assign(predicted=[CLASSES[i] for i in pred], confidence=np.asarray(probs).max(axis=1).round(3))
    kinds = (("false_positive", (data.label_id == 0) & (data.predicted != "clean")),
             ("false_negative", (data.label_id != 0) & (data.predicted == "clean")))
    parts, totals = [], {}
    for kind, mask in kinds:
        pool = data[mask]
        totals[kind] = len(pool)
        if reserve and kind in reserve:
            focus = pool[reserve[kind][0](pool)]
            first = focus.sample(min(reserve[kind][1], len(focus), n), random_state=seed)
            rest = pool.drop(first.index)
            chosen = pd.concat([first, rest.sample(min(n - len(first), len(rest)), random_state=seed)])
            totals[kind + "_focus_pool"], totals[kind + "_focus_sampled"] = len(focus), len(first)
        else:
            chosen = pool.sample(min(n, len(pool)), random_state=seed)
        parts.append(chosen.assign(error=kind))
    out = pd.concat(parts)[["error", "text", "label", "predicted", "confidence", "source"] + (["script"] if "script" in data else [])]
    out.insert(0, "review_id", [f"ER{i:03d}" for i in range(1, len(out) + 1)])
    return out.assign(error_cause="", note=""), totals
