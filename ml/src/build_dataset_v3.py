"""Status: active.
v3 data build: Roman Urdu and Urdu script pooled, four classes, split 60/20/20. Trains nothing.

Run from the repo root:  python ml/src/build_dataset_v3.py
Writes ml/data/processed/v3/{train,validation,test,test_ambiguous}.csv and ml/reports/v3/data_prep_report.md.
Reads the raw files and the D51/D52 review answers. Never reads any v2 split file or v2 test_holdout.csv.
The v3 test split is written, counted and checked for leakage; its rows are never printed or used for a choice.
Mapping: ml/manifests/v3/label_mapping.md (approved, D61).
"""
import sys
import unicodedata
from datetime import datetime

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.model_selection import train_test_split

from build_dataset import CLASSES, MAPPING, NO_THREAT_IN_NOTE, SIMILARITY, near_duplicates, threat_overrides, user_threat_keys
from source_audit import PROCESSED_V3, REPORTS_V3, SEED, THREAT_MINIMUM, load_local, md_table

SOURCES = ["ruhsold_task2_train", "hs_ru_20_sheet1", "rou_audiotox", "urdu_mobandus", "urdu_abusive"]  # first keeps a shared sentence
URDU_MAPPING = {
    ("urdu_abusive", "True"): "offensive",      # D10
    ("urdu_abusive", "False"): "clean",         # D10
    ("urdu_mobandus", "n"): "clean",            # D61
    ("urdu_mobandus", "o"): "offensive",
    ("urdu_mobandus", "h"): "hate",             # D61, option A
}
MAPPING_V3 = {**MAPPING, **URDU_MAPPING}
DEFAULT_SCRIPT = {s: "Roman Urdu" for s in SOURCES[:3]} | {s: "Urdu" for s in SOURCES[3:]}
EXCLUDED = {
    "hs_ru_20_sheet2": "not used",
    "hs_ru_20_sheet1": "hostile (H) rows unaudited (P3)",
    "rou_audiotox": "antinational pending audit; blank label",
    "urdu_mobandus": "blank label (D09), unless Urdu Abusive labels it True (D61)",
}
FRACTIONS = {"train": 0.6, "validation": 0.2, "test": 0.2}


def script_of(text, source):
    """Urdu if Arabic-script letters outnumber Latin letters, else Roman Urdu; no letters at all: the source's script."""
    arabic = sum(1 for c in text if c.isalpha() and unicodedata.name(c, "").startswith("ARABIC"))
    latin = sum(1 for c in text if c.isalpha() and unicodedata.name(c, "").startswith("LATIN"))
    if arabic == latin == 0:
        return DEFAULT_SCRIPT[source]
    return "Urdu" if arabic > latin else "Roman Urdu"


def per_source(df, name):
    return df.groupby("source").size().reindex(SOURCES, fill_value=0).rename(name)


def counts(df, by, columns, order):
    """Counts of rows by `by`, columns = splits."""
    table = df.groupby([*by, "split"]).size().unstack(fill_value=0).reindex(columns=columns, fill_value=0)
    table["total"] = table.sum(axis=1)
    return table.reindex([i for i in order if i in table.index])


def main():
    data = load_local()
    data["text"] = data.text.map(lambda t: "" if pd.isna(t) else str(t))
    data["label"] = [MAPPING_V3.get((s, l), "") for s, l in zip(data.source, data.raw_label)]
    data = data[data.source.isin(SOURCES) & (data.source != "hs_ru_20_sheet2")].copy()

    excluded = data[data.label == ""]
    excluded_table = (excluded.assign(raw_label=excluded.raw_label.replace("", "(blank)"), ukey=excluded.key.where(excluded.key != ""))
                      .groupby(["source", "raw_label"], sort=False)
                      .agg(rows=("key", "size"), unique_sentences=("ukey", "nunique")).reset_index())
    excluded_table["reason"] = excluded_table.source.map(EXCLUDED).fillna("not mapped")

    # D61 cross-source rules between the two Urdu sources.
    ua_true = set(data.key[(data.source == "urdu_abusive") & (data.raw_label == "True")]) - {""}
    mob_blank_true = data[(data.source == "urdu_mobandus") & (data.raw_label == "") & data.key.isin(ua_true)]
    mob_h_keys = set(data.key[(data.source == "urdu_mobandus") & (data.raw_label == "h")])
    h_true = (data.source == "urdu_abusive") & (data.raw_label == "True") & data.key.isin(mob_h_keys)
    rows = data[(data.label != "") & ~h_true].copy()        # the Urdu Abusive row of an h sentence is dropped: the sentence stays hate

    sheet_keys, answered_no = threat_overrides()
    extra_keys = user_threat_keys()
    override = sheet_keys | extra_keys
    hit = rows.key.isin(override)
    rows["mapped"] = rows.label
    if set(rows.key[hit]) != override or set(rows.mapped[hit]) != {"hate"}:
        sys.exit("STOP: every override sentence must be in the build and mapped to hate before the override.")
    rows.loc[hit, "label"] = "threat"
    rows.loc[hit, "source"] = "ruhsold_task2_train"
    rows["order"] = rows.source.map(SOURCES.index)
    rows = rows.sort_values("order", kind="stable")
    steps = [per_source(rows, "mapped rows")]

    empty = rows.key == ""
    steps.append(per_source(rows[empty], "removed: empty after normalisation"))
    rows = rows[~empty]
    exact = rows.duplicated(["text", "label"])
    steps.append(per_source(rows[exact], "removed: exact duplicate"))
    rows = rows[~exact]
    near_exact = rows.duplicated(["key", "label"])
    steps.append(per_source(rows[near_exact], "removed: normalised duplicate (same class)"))
    rows = rows[~near_exact]
    conflict = rows.duplicated("key", keep=False)          # D25
    conflicts = rows[conflict]
    steps.append(per_source(conflicts, "removed: label conflict (all copies)"))
    rows = rows[~conflict]
    short = rows.key.str.split().str.len() < 3             # D21
    short_rows = rows[short]
    steps.append(per_source(short_rows, "removed: fewer than 3 words"))
    rows = rows[~short].reset_index(drop=True)
    steps.append(per_source(rows, "sentences kept"))
    steps_table = pd.concat(steps, axis=1).T
    steps_table["total"] = steps_table.sum(axis=1)
    steps_table = steps_table.rename_axis("step").reset_index()
    assert rows.key.is_unique

    rows["script"] = [script_of(t, s) for t, s in zip(rows.text, rows.source)]

    # Split 60/20/20, stratified by script, source and final class; strata under 10 sentences are pooled.
    strata = rows.script + "|" + rows.source + "|" + rows.label
    strata = strata.mask(strata.map(strata.value_counts()) < 10, "rare")
    rest, test = train_test_split(rows, test_size=FRACTIONS["test"], random_state=SEED, stratify=strata)
    train, validation = train_test_split(rest, test_size=FRACTIONS["validation"] / (1 - FRACTIONS["test"]),
                                         random_state=SEED, stratify=strata[rest.index])

    vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5)).fit(rows.key)
    near_test = near_duplicates(vectorizer, train, test)
    removed_near = train[near_test]
    train = train[~near_test]                              # D27
    before_validation = len(validation)
    val_near_train = near_duplicates(vectorizer, validation, train)
    train_near_val = near_duplicates(vectorizer, train, validation)
    still_near_test = int(near_duplicates(vectorizer, train, test).sum())
    assert still_near_test == 0
    near_table = pd.DataFrame([
        ("train rows near a test row", int(near_test.sum()), "removed from train (D27)"),
        ("train rows still near a test row", still_near_test, "check"),
        ("validation rows near a train row", int(val_near_train.sum()), f"kept, reported ({val_near_train.mean():.1%} of validation)"),
        ("train rows near a validation row", int(train_near_val.sum()), f"kept, reported ({train_near_val.mean():.1%} of train)"),
        ("validation rows near a test row", int(near_duplicates(vectorizer, validation, test).sum()), "kept, reported"),
    ], columns=["comparison", f"count (cosine > {SIMILARITY})", "action"])
    near_by_script = (validation.assign(near=val_near_train).groupby("script")
                      .agg(validation_rows=("near", "size"), near_a_train_row=("near", "sum")).reset_index())
    near_by_script["rate"] = (near_by_script.near_a_train_row / near_by_script.validation_rows).map("{:.1%}".format)

    splits = {"train": train, "validation": validation, "test": test}
    keys = {name: set(df.key) for name, df in splits.items()}
    overlaps = {f"{a} / {b}": len(keys[a] & keys[b]) for a, b in
                (("train", "validation"), ("train", "test"), ("validation", "test"))}
    assert not any(overlaps.values()), overlaps
    for name, df in splits.items():                       # classes and sources in every split
        assert set(df.label) == set(CLASSES), (name, "class missing")
        assert set(df.source) == set(SOURCES), (name, "source missing")
        assert set(df.script) == {"Roman Urdu", "Urdu"}, (name, "script missing")
    assert len(train) + len(removed_near) + len(validation) + len(test) == len(rows)

    PROCESSED_V3.mkdir(parents=True, exist_ok=True)
    REPORTS_V3.mkdir(parents=True, exist_ok=True)
    for name, df in splits.items():
        out = df.assign(label_id=df.label.map(CLASSES.index)).sample(frac=1, random_state=SEED)
        out[["text", "key", "label", "label_id", "source", "raw_label", "script"]].to_csv(
            PROCESSED_V3 / f"{name}.csv", index=False, encoding="utf-8")

    # D21: ambiguous sentences are never in a split; kept as their own test slice.
    mapped_keys = set(data.key[data.label != ""]) - {""}
    amb_keys = (set(conflicts.key) | set(short_rows.key)) & mapped_keys
    assert not amb_keys & (keys["train"] | keys["validation"] | keys["test"]), "STOP: ambiguous slice leaks into a split."
    conflict_keys = set(conflicts.key)
    amb = data[data.key.isin(amb_keys) & (data.label != "")].copy()
    amb["reason"] = amb.key.map(lambda k: "label conflict" if k in conflict_keys else "fewer than 3 words")
    amb.loc[amb.reason == "label conflict", "label"] = "ambiguous"
    amb = amb.drop_duplicates("key")
    amb["script"] = [script_of(t, s) for t, s in zip(amb.text, amb.source)]
    amb = amb[["text", "key", "label", "source", "raw_label", "script", "reason"]]
    amb.to_csv(PROCESSED_V3 / "test_ambiguous.csv", index=False, encoding="utf-8")

    both = pd.concat(df.assign(split=name) for name, df in splits.items())
    cols = list(splits)
    by_class = counts(both, ["label"], cols, CLASSES)
    by_class.loc["all"] = by_class.sum()
    by_script = counts(both, ["script"], cols, ["Roman Urdu", "Urdu"])
    by_script.loc["all"] = by_script.sum()
    by_source = counts(both, ["source"], cols, SOURCES)
    by_script_class = counts(both, ["script", "label"], cols,
                             [(s, c) for s in ("Roman Urdu", "Urdu") for c in CLASSES])
    by_source_class = counts(both, ["source", "label"], cols, [(s, c) for s in SOURCES for c in CLASSES])
    share = both.groupby("script").label.value_counts(normalize=True).unstack(fill_value=0).reindex(columns=CLASSES)
    share = share.map("{:.1%}".format).reset_index()

    def flat(t, names):
        t = t.reset_index()
        t.columns = [*names, *t.columns[len(names):]]
        return t

    total = sum(len(df) for df in splits.values())
    shares = " / ".join(f"{len(df) / total:.1%}" for df in splits.values())
    threat_total = int((rows.label == "threat").sum())
    assert threat_total >= THREAT_MINIMUM
    moved = pd.DataFrame([(name, int((df.key.isin(override)).sum())) for name, df in splits.items()],
                         columns=["split", "override sentences (hate to threat)"])
    cross = pd.DataFrame([
        ("Urdu Abusive True rows dropped because mobandus has the same sentence as h (kept as hate)", int(h_true.sum())),
        ("mobandus blank rows whose sentence Urdu Abusive labels True (kept as offensive from the Urdu Abusive row)", len(mob_blank_true)),
        ("sentences removed as label conflicts (all sources)", conflicts.key.nunique()),
        ("  of which in both Urdu sources", len(set(conflicts.key[conflicts.source == "urdu_mobandus"]) &
                                                  set(conflicts.key[conflicts.source == "urdu_abusive"]))),
    ], columns=["cross-source rule (D61)", "count"])
    mixed = int(((rows.script == "Roman Urdu") & rows.source.isin(SOURCES[3:])).sum()
                + ((rows.script == "Urdu") & rows.source.isin(SOURCES[:3])).sum())

    report = f"""# v3 data preparation

Run: {datetime.now():%Y-%m-%d %H:%M} (local time). Command: `python ml/src/build_dataset_v3.py`. No model was trained.
Mapping: `ml/manifests/v3/label_mapping.md` (approved, D61). Everything below is **measured** by this run.
The v2 files were not read or changed. The v3 test split was written and counted only; its rows were not printed or used for any choice.

## Label quality (D50, D61)
Labels are single-annotator: the source datasets' own labels, mapped by the approved rules. No agreement figure exists.
Urdu-script labels were not audited. The mobandus `h` label is treated as hate under D61 (option A); no definition of `h` is
published, so some `h` rows may be opinions rather than attacks on a group. The {len(override)} threat overrides come from the
user's review (D51, D52). **No Urdu-script sentence is labelled threat.**

## Splits
Sizes: train {len(train):,}, validation {len(validation):,}, test {len(test):,} ({shares}); {len(removed_near)} train rows were removed as
near-copies of test rows (D27) before these sizes. One row per normalised sentence, seed {SEED}, stratified by script, source and class.
Script is read from the text (Arabic-script letters outnumber Latin letters = Urdu); {mixed} kept rows have a script different from their source's usual one.

### Per class
{md_table(flat(by_class, ["class"]))}

### Per script
{md_table(flat(by_script, ["script"]))}

### Per source
A sentence found in several sources is counted under the first of: {", ".join(SOURCES)}.

{md_table(flat(by_source, ["source"]))}

### Per script and class
{md_table(flat(by_script_class, ["script", "class"]))}

Class shares within each script (all splits together):

{md_table(share)}

### Per source and class
{md_table(flat(by_source_class, ["source", "class"]))}

### Threat override (D51, D52, D61)
{len(sheet_keys)} sentences marked yes in the D51 review and {len(extra_keys)} agreement items confirmed under D52 are threat ({answered_no} D51 answers of no stay hate).
Under D61 they are split like any other row.

{md_table(moved)}

## Known risks
- **Script and class are tangled.** Urdu-script rows are mostly offensive or hate and have no threat; Roman Urdu has most of the clean and all of the threat rows. A model can learn "Urdu script means abusive". Every evaluation reports per script.
- **Offensive or abusive rows labelled threat.** {len(NO_THREAT_IN_NOTE)} of the {len(sheet_keys)} D51 yes rows have notes that name no threat (D51 risk). With D61 some of them can now be in validation and test.
- **Threats the word screen missed**, in RUHSOLD and in both Urdu sources, are still labelled as the source says.
- **Source and class are confounded**, as in v2: threat is RoU-AudioTox apart from the {len(override)} override rows; hate is RUHSOLD and mobandus.
- **Licences:** accepted by the user for private, non-published use (D60).

## Removals, by source
{md_table(steps_table)}

- Label conflicts are removed, not resolved by precedence (D25). Sentences under 3 words are ambiguous (D21).
- Unique threat sentences kept before near-duplicate removal: {threat_total:,} (minimum {THREAT_MINIMUM}).

### Cross-source rules between the Urdu sources
{md_table(cross)}

## Excluded sources and labels (not in any split)
{md_table(excluded_table)}

`Urdu_Comments_Dataset.xlsx` is a sentiment dataset and is not used (D61). Roman-Urdu-Toxic-Corpus stays an external test only (D28, D35).

## Ambiguous test slice
`test_ambiguous.csv`: {len(amb)} sentences ({int((amb.reason == "label conflict").sum())} label conflicts, {int((amb.reason != "label conflict").sum())} under 3 words). In no split.

## Leakage and near-duplicates
Exact key overlap: {", ".join(f"{k}: {v}" for k, v in overlaps.items())} (asserted zero). Every class, source and script is in every split (asserted).

Near-duplicates (character 3-5-gram TF-IDF cosine > {SIMILARITY}). The removed train rows are already excluded from the counts above.

{md_table(near_table)}

Validation rows near a train row, by script:

{md_table(near_by_script)}

## Not done yet
- Overlap with Roman-Urdu-Toxic-Corpus is not removed from training (D28).
- Lexicon matches are review flags only (P4) and are not part of this build.
- No model was trained on v3 and no v3 score exists.
"""
    (REPORTS_V3 / "data_prep_report.md").write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
