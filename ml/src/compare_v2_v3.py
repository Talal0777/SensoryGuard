"""Status: active.
v2 against v3 (validation scores only). Never reads either test split.

Run from the repo root:  python ml/src/compare_v2_v3.py
Reads ml/reports/v2/{thresholds.json,eval_*.md}, ml/reports/v3/{thresholds.json,eval_*.md}, the v2 and v3 train and
validation CSVs (for key overlap counts) and the external corpus. Writes ml/reports/v3/v2_vs_v3.md.
"""
import json
import re
import sys
from datetime import datetime

import pandas as pd

import v2_eval as ev
from evaluate_validation import load_external
from source_audit import PROCESSED, PROCESSED_V3, REPORTS, REPORTS_V3, normalise

MODELS = ["tfidf_baseline", "mbert", "xlmr"]


def thresholded_line(folder, name):
    """Macro F1, threat precision and recall of the thresholded section of eval_<name>.md."""
    text = (folder / f"eval_{name}.md").read_text(encoding="utf-8")
    hits = re.findall(r"Macro F1 \*\*([\d.]+)\*\*\. Threat precision \*\*([\d.]+)\*\* \(\d+/\d+\), recall \*\*([\d.]+)\*\*", text)
    macro, precision, recall = hits[1]
    external = re.search(r"\| all rows \| (\d+) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \|", text)
    return float(macro), float(precision), float(recall), [float(external.group(i)) for i in (3, 6)]   # PR-AUC, F1


def keys(path):
    return set(pd.read_csv(path, dtype=str, keep_default_na=False, usecols=["key"]).key)


def main():
    v2, v3 = (json.loads((f / "thresholds.json").read_text(encoding="utf-8")) for f in (REPORTS, REPORTS_V3))
    rows = []
    for name in MODELS:
        a, b = thresholded_line(REPORTS, name), thresholded_line(REPORTS_V3, name)
        rows.append((name, v2[name]["validation_macro_f1_argmax"], v3[name]["validation_macro_f1_argmax"],
                     v2[name]["validation_macro_f1"], v3[name]["validation_macro_f1"],
                     f"{a[1]:.3f} / {a[2]:.3f}", f"{b[1]:.3f} / {b[2]:.3f}", a[3][1], b[3][1], a[3][0], b[3][0]))
    head = ["model", "v2 val macro F1 (argmax)", "v3 val macro F1 (argmax)", "v2 (thresholded)", "v3 (thresholded)",
            "v2 threat P / R", "v3 threat P / R", "v2 external F1", "v3 external F1", "v2 external PR-AUC", "v3 external PR-AUC"]
    scripts = [(n, s, d["rows"], d["macro_f1_argmax"], d["macro_f1_thresholded"])
               for n in MODELS for s, d in v3[n]["per_script"].items()]

    val3 = pd.read_csv(PROCESSED_V3 / "validation.csv", dtype=str, keep_default_na=False, usecols=["key", "script"])
    train2, val2, train3 = keys(PROCESSED / "train.csv"), keys(PROCESSED / "validation.csv"), keys(PROCESSED_V3 / "train.csv")
    roman = val3[val3.script == "Roman Urdu"]
    shared = pd.DataFrame([
        ("v3 validation, Roman Urdu rows", len(roman), int(roman.key.isin(train2).sum()), "v2 train"),
        ("v3 validation, Roman Urdu rows", len(roman), int(roman.key.isin(val2).sum()), "v2 validation"),
        ("v2 validation rows", len(val2), len(val2 & train3), "v3 train"),
    ], columns=["rows", "count", "of them, number whose sentence is in", "that split"])
    ext = load_external()
    ext_keys = ext.text.map(normalise)
    ext_in = pd.DataFrame([("v2 train", int(ext_keys.isin(train2).sum())), ("v3 train", int(ext_keys.isin(train3).sum()))],
                          columns=["external corpus rows (72,770) whose sentence is in", "rows"])

    text = f"""# v2 against v3 (validation and external scores; neither test split was read)

Run: {datetime.now():%Y-%m-%d %H:%M}. Command: `python ml/src/compare_v2_v3.py`. Numbers come from `reports/v2` and `reports/v3`.

## Scores
{ev.table(head, rows)}

Thresholds were chosen on each version's own validation split, so thresholded scores are slightly optimistic. The
mBERT and XLM-R rows are the seed with the best validation macro F1 (3 seeds each), which is a second small optimism.

## v3 per script (validation)
{ev.table(["model", "script", "rows", "macro F1 (argmax)", "macro F1 (thresholded)"], scripts)}

F1 is averaged over the classes each script has: Urdu has no threat rows, so its average is over three classes, Roman Urdu over four.

## Why this is not like for like
- **Different validation sets.** v2 validation has 1,567 rows, all Roman Urdu. v3 validation has 5,095 rows, 38% in Urdu script.
  The v3 split is a new 60/20/20 draw from the raw files, so no v3 validation row is the same sample as a v2 one.
- **Different class mix.** Urdu rows are 20% clean and have no threat; hate is mostly Urdu-script mobandus `h` rows in v3. The
  threat share of validation is 8.6% in v3. Macro F1 over four classes therefore weighs different things in the two versions.
- **A pooled score hides the script gap.** Compare the v3 per-script rows with each other and with v2, not only the v3 total.
- **Roman Urdu alone is still not v2.** v3 Roman Urdu validation rows are a different draw of mostly the same raw data, and v3
  has 7 reviewed RUHSOLD threat rows in validation (v2 had none there).
- **v2 models cannot be scored on v3 validation.** Many v3 validation sentences were in the v2 training split (below), so that score would be inflated.

{ev.table(list(shared.columns), shared.itertuples(index=False))}

- **External corpus.** The same file and rule (clean vs non-clean) in both. It is Roman Urdu only, so it cannot show how v3 does on
  Urdu script. v3 training was not filtered against it (D28), so any overlap below would slightly inflate the v3 external score (measured below).

{ev.table(list(ext_in.columns), ext_in.itertuples(index=False))}

- **Labels** are single-annotator in both (D50). The mobandus `h` hate label and all Urdu-script labels were not audited (D61).
- **Seeds:** the three seeds of each transformer differ by up to about 0.015 macro F1 in v3 (see `reports/v3/training_logs/seeds.csv`), so differences smaller than that are not evidence.
"""
    (REPORTS_V3 / "v2_vs_v3.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
