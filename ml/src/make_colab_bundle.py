"""Status: active.
Pack the files a notebook needs into one zip.

Run from the repo root:
    python ml/src/make_colab_bundle.py          # training bundle: train, validation, external test. No test split.
    python ml/src/make_colab_bundle.py --test   # test bundle, only after thresholds and the error review exist
    python ml/src/make_colab_bundle.py --version v3   # v3 training bundle (D61): train, validation, external test. No test split.
    python ml/src/make_colab_bundle.py --version v3b  # same v3 data, current training code (D65)
Writes to ml/data/bundles/ (git-ignored).
"""
import argparse
import hashlib
import json
import sys
import zipfile
from datetime import datetime

import pandas as pd

from source_audit import BUNDLES, PROCESSED, PROCESSED_V3, REPORTS, REVIEW_ERRORS, SRC
from evaluate_validation import load_external


def write_zip(path, files):
    manifest = {"created": f"{datetime.now():%Y-%m-%d %H:%M}",
                "md5": {name: hashlib.md5(data).hexdigest() for name, data in files.items()}}
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data)
        z.writestr("manifest.json", json.dumps(manifest, indent=2))
    print(path, f"{path.stat().st_size / 1e6:.1f} MB", list(files))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--version", choices=("v2", "v3", "v3b"), default="v2")
    args = parser.parse_args()
    if args.version != "v2" and args.test:
        sys.exit("STOP: no v3 / v3b test bundle yet. It needs a chosen model, its thresholds and its error review (D36) first.")
    BUNDLES.mkdir(parents=True, exist_ok=True)
    code = {n: (SRC / n).read_bytes() for n in ("v2_eval.py", "v2_train.py")}

    if not args.test:
        folder = PROCESSED if args.version == "v2" else PROCESSED_V3
        files = {n: (folder / n).read_bytes() for n in ("train.csv", "validation.csv")}
        files["external.csv"] = load_external().to_csv(index=False).encode("utf-8")
        write_zip(BUNDLES / f"sensoryguard_{args.version}_train.zip", {**files, **code})
        return

    path = REPORTS / "thresholds.json"
    summary = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    models = {n: v for n, v in summary.items() if n != "tfidf_baseline"}
    if not models:
        sys.exit("STOP: no transformer results yet. Run evaluate_validation.py --results first.")
    chosen = max(models, key=lambda n: models[n]["validation_macro_f1_argmax"])
    sheet = pd.read_csv(REVIEW_ERRORS / f"errors_{chosen}.csv", encoding="utf-8-sig", dtype=str, keep_default_na=False)
    open_rows = int((sheet.error_cause.str.strip() == "").sum())
    if open_rows:
        sys.exit(f"STOP (D36): {open_rows} rows of errors_{chosen}.csv have no error_cause. Review them first.")
    choice = json.dumps({"model": chosen, "thresholds": models[chosen]["thresholds"]}, indent=2).encode()
    files = {n: (PROCESSED / n).read_bytes() for n in ("test.csv", "test_ambiguous.csv")}
    write_zip(BUNDLES / "sensoryguard_v2_test.zip", {**files, **code, "choice.json": choice})


if __name__ == "__main__":
    main()
