"""Status: unused since D50 (the agreement check was skipped).
Phase 3: agreement between the two reviewers. Reads only the two sheets, never the key.

Run from the repo root:  python ml/src/agreement_kappa.py
Refuses to run unless both reviewer columns are completely filled with valid labels.
"""
import argparse
import sys
from datetime import datetime
from pathlib import Path

import pandas as pd
from sklearn.metrics import cohen_kappa_score, confusion_matrix

from source_audit import REPORTS, REVIEW_AGREEMENT

CLASSES = ["clean", "offensive", "hate", "threat"]
ALLOWED = CLASSES + ["ambiguous"]
TARGET = 0.7


def read_sheet(folder, who):
    path = folder / f"agreement_reviewer_{who}.csv"
    column = f"reviewer_{who}"
    sheet = pd.read_csv(path, encoding="utf-8-sig", dtype=str, keep_default_na=False)
    if column not in sheet or "review_id" not in sheet:
        sys.exit(f"STOP: {path.name} needs the columns review_id and {column}.")
    labels = sheet[column].str.strip().str.lower()
    empty = int((labels == "").sum())
    if empty:
        sys.exit(f"STOP: {column} has {empty} empty rows in {path.name}. Nothing was computed.")
    bad = sorted(set(labels) - set(ALLOWED))
    if bad:
        sys.exit(f"STOP: {column} has values outside {ALLOWED}: {bad}. Nothing was computed.")
    if not sheet.review_id.is_unique:
        sys.exit(f"STOP: repeated review_id in {path.name}.")
    return pd.DataFrame({"review_id": sheet.review_id, who: labels})


def kappa(df, labels):
    """Cohen's kappa on the rows where both reviewers used one of `labels`."""
    rows = df[df.a.isin(labels) & df.b.isin(labels)]
    if rows.empty or len(set(rows.a) | set(rows.b)) < 2:
        return len(rows), None, None
    return len(rows), float((rows.a == rows.b).mean()), float(cohen_kappa_score(rows.a, rows.b, labels=labels))


def md_table(header, rows):
    out = ["| " + " | ".join(header) + " |", "|" + "---|" * len(header)]
    return "\n".join(out + ["| " + " | ".join(map(str, r)) + " |" for r in rows])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--review-dir", type=Path, default=REVIEW_AGREEMENT)
    parser.add_argument("--out", type=Path, default=REPORTS / "agreement.md")
    args = parser.parse_args()

    a, b = read_sheet(args.review_dir, "a"), read_sheet(args.review_dir, "b")
    if set(a.review_id) != set(b.review_id):
        sys.exit("STOP: the two sheets do not contain the same review_id values.")
    df = a.merge(b, on="review_id").sort_values("review_id")

    rows = []
    for name, labels in (("Four classes (ambiguous rows left out)", CLASSES),
                         ("Offensive vs clean (only rows where both chose one of the two)", ["clean", "offensive"]),
                         ("Four classes plus ambiguous (all rows)", ALLOWED)):
        n, agreement, k = kappa(df, labels)
        rows.append((name, n, "-" if k is None else f"{agreement:.1%}", "undefined" if k is None else f"{k:.3f}"))
    four = kappa(df, CLASSES)[2]
    verdict = "undefined" if four is None else ("met" if four >= TARGET else "not met")

    matrix = confusion_matrix(df.a, df.b, labels=ALLOWED)
    differ = df[df.a != df.b]
    report = f"""# Phase 3: reviewer agreement

Run: {datetime.now():%Y-%m-%d %H:%M}. Command: `python ml/src/agreement_kappa.py`. Items: {len(df)}.
Reviewer A (user), reviewer B (to be named).

## Cohen's kappa
{md_table(["Comparison", "items", "raw agreement", "kappa"], rows)}

Target (D22): kappa at least {TARGET} on the four classes: **{verdict}**.

## Confusion matrix (rows: reviewer A, columns: reviewer B)
{md_table(["A \\\\ B", *ALLOWED], [(label, *matrix[i]) for i, label in enumerate(ALLOWED)])}

## Disagreements ({len(differ)})
Sentences are not copied here; look up the `review_id` in either review sheet.

{md_table(["review_id", "reviewer A", "reviewer B"], differ[["review_id", "a", "b"]].itertuples(index=False)) if len(differ) else "None."}
"""
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
