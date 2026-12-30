"""Blind spot check of the D67 label changes. Changes no label.

build: draws 65 proposed changes into data/review/d67/spot_check.csv (id, text, your_label) and puts the current and
proposed labels in data/review/d67/key/spot_check_key.csv. Both files are git-ignored.
score: compares your_label with the key and writes counts only, never text, to reports/v3/d67_spot_check.md.
Neither step opens a test file.
"""
import argparse
import sys
from pathlib import Path

import pandas as pd

sys.stdout.reconfigure(encoding="utf-8")
ML = Path(__file__).resolve().parents[1]
D67 = ML / "data" / "review" / "d67"
SHEET = D67 / "spot_check.csv"
KEY = D67 / "key" / "spot_check_key.csv"
REPORT = ML / "reports" / "v3" / "d67_spot_check.md"
LABELS = ["clean", "offensive", "hate", "threat"]
SEED = 67
R, M = "ruhsold_task2_train", "urdu_mobandus"
# Rows to draw per (source, current label, proposed label, split). Every group of proposed changes is here;
# validation has extra weight (39 of 65 against 282 of 1,106 changes).
TARGETS = {
    (R, "clean", "offensive", "train"): 1, (R, "clean", "offensive", "validation"): 2,
    (R, "hate", "offensive", "train"): 1, (R, "hate", "offensive", "validation"): 2,
    (R, "offensive", "threat", "validation"): 1,
    (M, "clean", "offensive", "train"): 2, (M, "clean", "offensive", "validation"): 3,
    (M, "hate", "clean", "train"): 6, (M, "hate", "clean", "validation"): 10,
    (M, "hate", "offensive", "train"): 8, (M, "hate", "offensive", "validation"): 12,
    (M, "hate", "threat", "train"): 2, (M, "hate", "threat", "validation"): 4,
    (M, "offensive", "clean", "train"): 2, (M, "offensive", "clean", "validation"): 1,
    (M, "offensive", "hate", "train"): 2, (M, "offensive", "hate", "validation"): 3,
    (M, "offensive", "threat", "train"): 2, (M, "offensive", "threat", "validation"): 1,
}
GROUP = ["source", "label", "new_label", "split"]


def read(path):
    try:
        return pd.read_csv(path, encoding="utf-8-sig")
    except UnicodeDecodeError:  # Excel "CSV" save; only id and your_label are used from the sheet
        return pd.read_csv(path, encoding="cp1252")


def build():
    if KEY.exists():
        sys.exit(f"STOP: {SHEET} has already been drawn. It is not overwritten: a new draw would not be the same rows.")
    proposed = read(D67 / "proposed.csv")
    changed = proposed[proposed["changed"]]
    groups = dict(tuple(changed.groupby(GROUP)))
    assert set(groups) == set(TARGETS), "the change groups differ from TARGETS"
    # Rows of an earlier sheet that showed proposed labels are avoided where the group is large enough.
    seen = set()
    if SHEET.exists():
        old = read(SHEET)
        if "proposed_label" in old:
            seen = set(old["row"])
    picks = []
    for group, n in TARGETS.items():
        rows = groups[group]
        unseen = rows[~rows["row"].isin(seen)]
        picks.append((unseen if len(unseen) >= n else rows).sample(n, random_state=SEED))
    pick = pd.concat(picks).sample(frac=1, random_state=SEED).reset_index(drop=True)
    pick.insert(0, "id", [f"SC{i:02d}" for i in range(1, len(pick) + 1)])
    scope = read(D67 / "scope.csv")
    sheet = pick[["id", "row"]].merge(scope[["row", "text"]], on="row", how="left")[["id", "text"]]
    sheet["your_label"] = ""
    KEY.parent.mkdir(exist_ok=True)
    pick[["id", "row", "split", "source", "script", "label", "new_label"]].rename(
        columns={"label": "current_label", "new_label": "proposed_label"}
    ).to_csv(KEY, index=False, encoding="utf-8-sig")
    sheet.to_csv(SHEET, index=False, encoding="utf-8-sig")
    print(f"{len(sheet)} rows, {int((pick['split'] == 'validation').sum())} from validation, "
          f"{int(pick['row'].isin(seen).sum())} also in the earlier sheet")


def table(frame, columns, heads):
    lines = ["| " + " | ".join(heads) + " | Checked | Disagreed |", "|" + "---|" * (len(heads) + 2)]
    for values, rows in frame.groupby(columns):
        lines.append("| " + " | ".join(values) + f" | {len(rows)} | {int(rows['disagree'].sum())} |")
    return "\n".join(lines)


def score(sheet_path, report_path):
    sheet, key = read(sheet_path), read(KEY)
    sheet["your_label"] = sheet["your_label"].fillna("").astype(str).str.strip().str.lower()
    data = key.merge(sheet[["id", "your_label"]], on="id", how="left", validate="one_to_one")
    bad = data[~data["your_label"].isin(LABELS)]
    if len(bad):
        sys.exit(f"STOP: {len(bad)} rows have no label or an unknown one: {', '.join(bad['id'])}")
    data["disagree"] = data["your_label"] != data["proposed_label"]
    data["change"] = data["current_label"] + " to " + data["proposed_label"]
    wrong = data[data["disagree"]]

    # The sample is not proportional, so the rate over all changes weights each group by its size.
    proposed = read(D67 / "proposed.csv")
    sizes = proposed[proposed["changed"]].groupby(GROUP).size()
    rates = data.rename(columns={"current_label": "label", "proposed_label": "new_label"}).groupby(GROUP)["disagree"].mean()
    weighted = float((rates * sizes).sum() / sizes.sum())

    parts = [
        "# D67 spot check",
        "The user labelled 65 proposed changes without seeing the current or proposed label. Counts only. No label was changed.",
        f"**Disagreements: {len(wrong)} of {len(data)}.** Weighted to all {int(sizes.sum()):,} proposed changes, the estimated "
        f"disagreement is {weighted:.0%}. Most groups have only a few checked rows, so this and the rows below are rough.",
        "## By kind of change\n\n" + table(data, ["change"], ["Proposed change"]),
        "## By source, script and split\n\n" + table(data, ["source", "script", "split"], ["Source", "Script", "Split"]),
    ]
    if len(wrong):
        lines = ["| Proposed change | Your label | Rows | Ids |", "|---|---|---|---|"]
        for (change, yours), rows in wrong.groupby(["change", "your_label"]):
            lines.append(f"| {change} | {yours} | {len(rows)} | {', '.join(sorted(rows['id']))} |")
        kept = int((wrong["your_label"] == wrong["current_label"]).sum())
        parts.append("## What you chose instead\n\n" + "\n".join(lines))
        parts.append(f"In {kept} of the {len(wrong)} disagreements you chose the current label (no change).")
    report_path.write_text("\n\n".join(parts) + "\n", encoding="utf-8")
    print("\n\n".join(parts))


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("step", choices=["build", "score"])
    args.add_argument("--sheet", type=Path, default=SHEET)
    args.add_argument("--out", type=Path, default=REPORT)
    a = args.parse_args()
    build() if a.step == "build" else score(a.sheet, a.out)
