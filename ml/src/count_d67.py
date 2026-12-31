"""Count the label changes the D67 rule would make. Changes no data.

Reads ml/data/review/d67/scope.csv (train and validation rows of v3 that
mention "liberal") and verdicts.txt (batch|clean|hate|threat row numbers;
every other row of the batch is offensive). Writes proposed.csv next to
them (git-ignored) and prints counts only, never text. No test file is opened.
"""
import sys
from pathlib import Path

import pandas as pd

sys.stdout.reconfigure(encoding="utf-8")
D67 = Path(__file__).resolve().parents[1] / "data" / "review" / "d67"
ORDER = ["clean", "offensive", "hate", "threat"]
BATCH = 125

scope = pd.read_csv(D67 / "scope.csv", encoding="utf-8-sig")
assert set(scope["split"]) == {"train", "validation"}
assert list(scope["row"]) == list(range(len(scope)))

new = {}
batches = []
for line in (D67 / "verdicts.txt").read_text(encoding="utf-8").splitlines():
    if not line.strip() or line.startswith("#"):
        continue
    batch, *groups = line.split("|")
    batches.append(int(batch))
    first = int(batch) * BATCH
    rows = range(first, min(first + BATCH, len(scope)))
    named = {}
    for label, group in zip(["clean", "hate", "threat"], groups, strict=True):
        for i in (int(x) for x in group.split(",") if x):
            assert i in rows, f"row {i} is outside batch {batch}"
            assert i not in named, f"row {i} is listed twice"
            named[i] = label
    new.update({i: named.get(i, "offensive") for i in rows})
assert sorted(batches) == list(range((len(scope) + BATCH - 1) // BATCH))
assert len(new) == len(scope)

scope["new_label"] = scope["row"].map(new)
scope["changed"] = scope["new_label"] != scope["label"]
scope[["row", "key", "split", "source", "script", "label", "new_label", "changed"]].to_csv(
    D67 / "proposed.csv", index=False, encoding="utf-8-sig"
)

keys = ["split", "script", "source", "label"]
table = (
    scope.groupby(keys + ["new_label"]).size().unstack(fill_value=0)
    .reindex(columns=ORDER, fill_value=0)
)
table["in_scope"] = table[ORDER].sum(axis=1)
table["changed"] = scope.groupby(keys)["changed"].sum()
print(table.to_string())
changed = scope[scope["changed"]]
print()
print(changed.groupby(["split", "label", "new_label"]).size().to_string())
print()
print(changed.groupby("split").size().to_string())
print()
print(scope.groupby(["split", "new_label"]).size().to_string())
