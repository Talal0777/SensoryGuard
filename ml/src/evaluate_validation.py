"""Status: active.
Phase 8, everything before the test run: thresholds, external test, error sheets. Never reads test.csv.

Run from the repo root:
    python ml/src/evaluate_validation.py                         # the TF-IDF baseline
    python ml/src/evaluate_validation.py --results                 # models trained on Colab (ml/results/v2/results.zip)

Writes ml/reports/v2/eval_<model>.md, ml/reports/v2/thresholds.json and
ml/data/review/errors/errors_<model>.csv (contains offensive text, git-ignored).

v3 (D61): add --version v3 to score the v3 validation split, with results per script. It needs --results
(ml/results/v3/results.zip) and writes ml/reports/v3/ and errors_v3_<model>.csv. The v3 test split is never read.
"""
import argparse
import io
import json
import sys
import zipfile
from pathlib import Path
from datetime import datetime

import joblib
import pandas as pd

import v2_eval as ev
from source_audit import (PROCESSED, PROCESSED_V3, REPORTS, REPORTS_V3, REPORTS_V3B, RESULTS_V3B, RESULTS_ZIP, RESULTS_ZIP_V3, REVIEW_ERRORS, RUT,
                          TFIDF_MODEL, TFIDF_MODEL_V3, normalise)

EXTERNAL = RUT / "RUT_external_test.parquet"
BASELINE = TFIDF_MODEL
VERSIONS = {"v2": dict(processed=PROCESSED, reports=REPORTS, results=RESULTS_ZIP, sheet="errors_", title="Phase 8", baseline=TFIDF_MODEL),
            "v3": dict(processed=PROCESSED_V3, reports=REPORTS_V3, results=RESULTS_ZIP_V3, sheet="errors_v3_", title="v3", baseline=TFIDF_MODEL_V3),
            "v3b": dict(processed=PROCESSED_V3, reports=REPORTS_V3B, results=RESULTS_V3B / "results_v3b.zip", sheet="errors_v3b_",
                        title="v3b", baseline=TFIDF_MODEL_V3)}
# v3 error sheets: half of each 50 is reserved for the groups the user named (Urdu clean, Roman Urdu hate).
RESERVE = {"false_positive": (lambda p: (p.script == "Urdu") & (p.label == "clean"), 25),
           "false_negative": (lambda p: (p.script == "Roman Urdu") & (p.label == "hate"), 25)}


class Results:
    """The Colab results as a zip file or as the extracted folder (one level of nesting allowed)."""

    def __init__(self, path):
        path = Path(path)
        if path.is_dir():
            if not (path / "models.json").exists():
                inner = [d for d in path.iterdir() if d.is_dir() and (d / "models.json").exists()]
                if len(inner) != 1:
                    sys.exit(f"STOP: no models.json in {path} or in exactly one folder inside it.")
                path = inner[0]
            self.zip, self.dir = None, path
        else:
            self.zip, self.dir = zipfile.ZipFile(path), None

    def names(self):
        return self.zip.namelist() if self.zip else [p.relative_to(self.dir).as_posix() for p in self.dir.rglob("*") if p.is_file()]

    def read(self, name):
        return self.zip.read(name) if self.zip else (self.dir / name).read_bytes()
CFG = VERSIONS["v2"]          # set by main() from --version


def load_validation():
    df = pd.read_csv(CFG["processed"] / "validation.csv", encoding="utf-8", dtype=str, keep_default_na=False)
    df["label_id"] = df.label_id.astype(int)
    return df


def load_external():
    """text, toxic, conflict. conflict = 1 where the same normalised sentence has both labels (D53)."""
    raw = pd.read_parquet(EXTERNAL)
    df = pd.DataFrame({"text": raw.Roman_Urdu.astype(str), "toxic": raw.Toxic.astype(int)})
    key = df.text.map(normalise)
    both = df[key != ""].groupby(key[key != ""]).toxic.nunique()
    df["conflict"] = key.isin(set(both[both > 1].index)).astype(int)
    return df


def report(name, validation, val_probs, external, ext_probs):
    y = validation.label_id.to_numpy()
    thresholds = ev.tune_thresholds(val_probs, y)
    sections = []
    for title, t in (("Default rule (argmax)", [0.5] * 4), ("Per-class thresholds (D34)", thresholds)):
        pred = ev.decide(val_probs, t)
        per_class, confusion = ev.class_tables(y, pred)
        sections.append(f"## Validation: {title}\nMacro F1 **{ev.macro_f1(y, pred):.3f}**. {ev.threat_line(y, pred)}\n\n"
                        f"{per_class}\n\n{confusion}")
    pred = ev.decide(val_probs, thresholds)
    errors, totals = ev.error_rows(validation, val_probs, pred, reserve=RESERVE if "script" in validation else None)
    sheet = REVIEW_ERRORS / f'{CFG["sheet"]}{name}.csv'
    if sheet.exists() and pd.read_csv(sheet, encoding="utf-8-sig", keep_default_na=False).error_cause.astype(str).str.strip().any():
        print(f"{sheet.name} already has your notes; it was not overwritten.")
    else:
        errors.to_csv(sheet, index=False, encoding="utf-8-sig")

    by_script, extra = "", {}
    if "script" in validation:
        extra["per_script"] = ev.script_scores(validation, val_probs, thresholds)
        summary_table, script_details = ev.script_tables(validation, val_probs, thresholds)
        by_script = (f"## Per script (validation, D61)\nTrain and validation mix two scripts with different class mixes, so read these "
                     f"rows, not only the totals. F1 is averaged over the classes each script has (Urdu has no threat rows).\n\n"
                     f"{summary_table}\n\n{script_details}\n\n")
    external_part = "Not scored in this run."
    if ext_probs is not None:
        external_part = ev.external_table(external, ext_probs, thresholds)
        extra["external"] = ev.external_scores(external, ext_probs, thresholds)
    focus = ""
    if "false_positive_focus_pool" in totals:
        focus = (f" Reserved groups: Urdu clean false positives {totals['false_positive_focus_sampled']} sampled of "
                 f"{totals['false_positive_focus_pool']}; Roman Urdu hate false negatives {totals['false_negative_focus_sampled']} sampled of "
                 f"{totals['false_negative_focus_pool']}; the rest of each 50 is random.")

    text = f"""# {CFG["title"]}: {name} (validation and external test; test split not read)

Run: {datetime.now():%Y-%m-%d %H:%M}. Command: `python ml/src/evaluate_validation.py {' '.join(sys.argv[1:])}`.
Thresholds ({", ".join(f"{c} {t}" for c, t in zip(ev.CLASSES, thresholds))}) were chosen on this validation split,
so the thresholded validation scores are slightly optimistic. Labels are single-annotator (D50).

{chr(10).join(sections)}

## Per source (validation, thresholded)
{ev.source_table(validation, pred)}

{by_script}## External test: Roman-Urdu-Toxic-Corpus, clean vs non-clean (D28, D35, D53)
Not used for thresholds or model choice. Its labels are toxic / non-toxic only and it is Roman Urdu, so it says nothing about Urdu script.

{external_part}

## Error sheet (D36)
`ml/data/review/errors/{sheet.name}`: validation has {totals["false_positive"]} false positives and {totals["false_negative"]} false
negatives (harmful vs clean); up to 50 of each are sampled.{focus} Fill `error_cause` and `note`. Do not relabel (D06).
"""
    (CFG["reports"] / f"eval_{name}.md").write_text(text, encoding="utf-8")
    print(text)
    return {"thresholds": thresholds, "validation_macro_f1": ev.macro_f1(y, pred),
            "validation_macro_f1_argmax": ev.macro_f1(y, val_probs.argmax(1)), **extra}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--results", nargs="?", const="default",
                        help="score the Colab models; path defaults to ml/results/<version>/results.zip")
    parser.add_argument("--version", choices=VERSIONS, default="v2")
    args = parser.parse_args()
    global CFG
    CFG = VERSIONS[args.version]
    if args.results == "default":
        args.results = str(CFG["results"] if CFG["results"].exists() else CFG["results"].parent)
    validation, external = load_validation(), load_external()
    CFG["reports"].mkdir(parents=True, exist_ok=True)
    REVIEW_ERRORS.mkdir(parents=True, exist_ok=True)
    path = CFG["reports"] / "thresholds.json"
    summary = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}

    if not args.results:
        model = joblib.load(CFG["baseline"])
        summary["tfidf_baseline"] = report("tfidf_baseline", validation, model.predict_proba(validation.text),
                                           external, model.predict_proba(external.text))
    else:
        z = Results(args.results)
        if True:
            read = lambda n: pd.read_csv(io.BytesIO(z.read(n)), keep_default_na=False)
            index = json.loads(z.read("models.json"))
            for name in index:
                val, ext = read(f"{name}_validation_probs.csv"), read(f"{name}_external_probs.csv")
                if list(val.key.astype(str)) != list(validation.key) or len(ext) != len(external):
                    sys.exit(f"STOP: {name} was scored on different files from the local ones.")
                summary[name] = report(name, validation, val[ev.PROB_COLUMNS].to_numpy(),
                                       external, ext[ev.PROB_COLUMNS].to_numpy())
            logs = CFG["reports"] / "training_logs"
            logs.mkdir(exist_ok=True)
            for member in z.names():
                if member.startswith("logs/"):
                    (logs / member.split("/")[-1]).write_bytes(z.read(member))

    path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    ranked = sorted(summary.items(), key=lambda kv: -kv[1]["validation_macro_f1_argmax"])
    print("Ranked by validation macro F1 (argmax):",
          ", ".join(f"{n} {v['validation_macro_f1_argmax']:.4f}" for n, v in ranked))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
