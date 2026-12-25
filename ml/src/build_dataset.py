"""Status: active.
Phase 4: build the v2 train/validation/test files. Trains nothing.

Run from the repo root:  python ml/src/build_dataset.py
Writes ml/data/processed/v2/{train,validation,test}.csv and ml/reports/v2/data_prep_report.md.
"""
import sys
from datetime import datetime

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.model_selection import train_test_split

from source_audit import KEYS, PROCESSED, REPORTS, REVIEW_AGREEMENT, REVIEW_AUDIT, SEED, THREAT_MINIMUM, load_local, md_table, normalise

CLASSES = ["clean", "offensive", "hate", "threat"]          # id = position; later wins under precedence
MAPPING = {                                                 # ml/manifests/v2/label_mapping.md
    ("ruhsold_task2_train", "1"): "clean",
    ("ruhsold_task2_train", "0"): "offensive",
    ("ruhsold_task2_train", "4"): "offensive",
    ("ruhsold_task2_train", "2"): "hate",
    ("ruhsold_task2_train", "3"): "hate",
    ("hs_ru_20_sheet1", "N"): "clean",
    ("rou_audiotox", "neutral"): "clean",
    ("rou_audiotox", "abusive"): "offensive",
    ("rou_audiotox", "threatening"): "threat",
}
SOURCES = ["ruhsold_task2_train", "hs_ru_20_sheet1", "rou_audiotox"]   # first source keeps a shared sentence
EXCLUDED = {
    "urdu_mobandus": "blocked for training, no licence (D39)",
    "urdu_abusive": "licence not decided",
    "hs_ru_20_sheet2": "not used",
    "hs_ru_20_sheet1": "hostile (H) rows unaudited (P3)",
    "rou_audiotox": "antinational pending audit; blank label",
}
SIMILARITY = 0.9
ANSWER = "threat_under_guideline (yes/no)"
# D51 known risk, as listed by the user: yes rows whose note names no threat.
NO_THREAT_IN_NOTE = [f"TC{i:03d}" for i in
                     (1, 2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 17, 18, 23, 24, 27, 28, 31, 32, 33)]


def threat_overrides():
    """D51: the keys of the candidates the user answered yes to. The review sheet is only read."""
    sheet = pd.read_csv(REVIEW_AUDIT / "threat_candidates.csv", encoding="utf-8-sig", dtype=str, keep_default_na=False)
    key = pd.read_csv(KEYS / "threat_candidates_key.csv", encoding="utf-8-sig", dtype=str, keep_default_na=False)
    answers = sheet[ANSWER].str.strip().str.lower()
    if len(sheet) != 33 or not sheet.review_id.is_unique:
        sys.exit(f"STOP: expected 33 review rows with unique ids, found {len(sheet)}.")
    if not answers.isin(["yes", "no"]).all():
        sys.exit("STOP: every answer must be yes or no.")
    if not set(sheet.review_id) <= set(key.review_id) or not key.review_id.is_unique:
        sys.exit("STOP: a review_id is missing from the key, or repeated in it.")
    yes = key[key.review_id.isin(sheet.review_id[answers == "yes"])]
    if len(yes) != 31 or yes.key.nunique() != 31:
        sys.exit(f"STOP: expected 31 distinct yes sentences, found {yes.key.nunique()}.")
    if not set(NO_THREAT_IN_NOTE) <= set(yes.review_id):
        sys.exit("STOP: a listed known-risk row is not a yes row.")
    return set(yes.key), int((answers == "no").sum())


USER_THREAT_IDS = ["AG043", "AG050", "AG057"]          # D52: confirmed as threat by the user, from the agreement sheet


def user_threat_keys():
    """D52: keys of the three agreement items the user confirmed as threat. The sheet is only read."""
    sheet = pd.read_csv(REVIEW_AGREEMENT / "agreement_reviewer_a.csv", encoding="utf-8-sig", dtype=str, keep_default_na=False)
    text = dict(zip(sheet.review_id, sheet.text))
    missing = [r for r in USER_THREAT_IDS if r not in text]
    if missing:
        sys.exit(f"STOP: agreement review ids not found: {missing}")
    return {normalise(text[r]) for r in USER_THREAT_IDS}


def near_duplicates(vectorizer, rows, others):
    """Boolean array: which rows have a character n-gram cosine above SIMILARITY with any of `others`."""
    if not len(rows) or not len(others):
        return np.zeros(len(rows), dtype=bool)
    x, y = vectorizer.transform(rows.key), vectorizer.transform(others.key).T.tocsr()
    return np.concatenate([(x[i:i + 2000] @ y).max(axis=1).toarray().ravel() > SIMILARITY
                           for i in range(0, x.shape[0], 2000)])


def per_source(df, name):
    return df.groupby("source").size().reindex(SOURCES, fill_value=0).rename(name)


def main():
    data = load_local()
    data["text"] = data.text.map(lambda t: "" if pd.isna(t) else str(t))
    data["label"] = [MAPPING.get((s, l), "") for s, l in zip(data.source, data.raw_label)]

    excluded = data[data.label == ""]
    excluded_table = (excluded.assign(raw_label=excluded.raw_label.replace("", "(blank)"), ukey=excluded.key.where(excluded.key != ""))
                      .groupby(["source", "raw_label"], sort=False)
                      .agg(rows=("key", "size"), unique_sentences=("ukey", "nunique")).reset_index())
    excluded_table["reason"] = excluded_table.source.map(EXCLUDED)

    rows = data[data.label != ""].copy()
    sheet_keys, answered_no = threat_overrides()
    extra_keys = user_threat_keys()
    override = sheet_keys | extra_keys
    hit = rows.key.isin(override)
    rows["mapped"] = rows.label                            # class before D51; the split is stratified on it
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
    steps.append(per_source(rows[near_exact], "removed: normalised duplicate"))
    rows = rows[~near_exact]
    conflict = rows.duplicated("key", keep=False)          # D25: same sentence, different classes
    conflicts = rows[conflict]
    steps.append(per_source(conflicts, "removed: label conflict (all copies)"))
    rows = rows[~conflict]
    short = rows.key.str.split().str.len() < 3             # D21: ambiguous
    short_rows = rows[short]
    steps.append(per_source(short_rows, "removed: fewer than 3 words"))
    rows = rows[~short].reset_index(drop=True)
    steps.append(per_source(rows, "sentences kept"))
    steps_table = pd.concat(steps, axis=1).T
    steps_table["total"] = steps_table.sum(axis=1)
    steps_table = steps_table.rename_axis("step").reset_index()

    holdout = set(pd.read_csv(PROCESSED / "test_holdout.csv", dtype=str, keep_default_na=False).key)
    assert rows.key.is_unique
    test = rows[rows.key.isin(holdout)]
    rest = rows[~rows.key.isin(holdout)]
    train, validation = train_test_split(rest, test_size=round(0.1 * len(rows)), random_state=SEED,
                                         stratify=rest.source + "|" + rest.mapped)

    vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5)).fit(rows.key)
    near_test = near_duplicates(vectorizer, train, test)
    removed_near = train[near_test]
    train = train[~near_test]                              # D27
    near_counts = pd.DataFrame([
        ("train rows near a test row", int(near_test.sum()), "removed from train (D27)"),
        ("train rows still near a test row", int(near_duplicates(vectorizer, train, test).sum()), "check"),
        ("train rows near a validation row", int(near_duplicates(vectorizer, train, validation).sum()), "kept, reported"),
        ("validation rows near a test row", int(near_duplicates(vectorizer, validation, test).sum()), "kept, reported"),
    ], columns=["comparison", f"count (cosine > {SIMILARITY})", "action"])

    splits = {"train": train, "validation": validation, "test": test}
    keys = {name: set(df.key) for name, df in splits.items()}
    if not override <= keys["train"] or override & (keys["validation"] | keys["test"]):
        sys.exit("STOP: every override sentence must be in train, and none in validation or test.")
    overlaps = {f"{a} / {b}": len(keys[a] & keys[b]) for a, b in
                (("train", "validation"), ("train", "test"), ("validation", "test"))}
    assert not any(overlaps.values()), overlaps
    assert not (keys["train"] | keys["validation"]) & holdout
    assert set(rows.key) & holdout == keys["test"]

    for name, df in splits.items():
        out = df.assign(label_id=df.label.map(CLASSES.index))
        out = out.sample(frac=1, random_state=SEED)[["text", "key", "label", "label_id", "source", "raw_label"]]
        out.to_csv(PROCESSED / f"{name}.csv", index=False, encoding="utf-8")

    both = pd.concat(df.assign(split=name) for name, df in splits.items())
    order = pd.MultiIndex.from_product([SOURCES, CLASSES], names=["source", "class"])
    by_source = (both.groupby(["source", "label", "split"]).size().unstack(fill_value=0)
                 .rename_axis(["source", "class"]))
    by_source = by_source.reindex([i for i in order if i in by_source.index])[list(splits)]
    by_source["total"] = by_source.sum(axis=1)
    by_class = both.groupby(["label", "split"]).size().unstack(fill_value=0).reindex(CLASSES)[list(splits)]
    by_class["total"] = by_class.sum(axis=1)
    by_class.loc["all"] = by_class.sum()

    # Test-holdout sentences that are in no split, by why.
    unused = holdout - keys["test"]
    holdout_table = pd.DataFrame([
        ("sentences in test_holdout.csv", len(holdout)),
        ("in the test split", len(keys["test"])),
        ("not used: only in excluded sources or labels", len(unused - set(data.key[data.label != ""]))),
        ("not used: label conflict", len(unused & set(conflicts.key))),
        ("not used: fewer than 3 words", len(unused & set(short_rows.key))),
    ], columns=["holdout", "sentences"])

    # D21 (revised 2026-12-14): ambiguous holdout sentences are kept in test as a separate slice, never in train.
    amb_keys = set(conflicts.key) | set(short_rows.key)     # all ambiguous sentences, not only holdout ones
    assert not amb_keys & (keys["train"] | keys["validation"] | keys["test"]), "STOP: ambiguous slice leaks into a split."
    amb = data[data.key.isin(amb_keys)].copy()
    amb["reason"] = amb.key.map(lambda k: "label conflict" if k in set(conflicts.key) else "fewer than 3 words")
    amb.loc[amb.reason == "label conflict", "label"] = "ambiguous"
    amb = amb.drop_duplicates("key")[["text", "key", "label", "source", "raw_label", "reason"]]
    amb.to_csv(PROCESSED / "test_ambiguous.csv", index=False, encoding="utf-8")
    holdout_table.loc[len(holdout_table)] = ("ambiguous test slice (test_ambiguous.csv, D21)", len(amb))
    precedence = (conflicts.assign(rank=conflicts.label.map(CLASSES.index)).groupby("key")["rank"].max()
                  .map(lambda r: CLASSES[r]).value_counts().to_dict())
    moved = pd.DataFrame([(name, int((df.key.isin(override) & (df.mapped == "hate") & (df.label == "threat")).sum()))
                          for name, df in splits.items()], columns=["split", "moved from hate to threat"])
    ruhsold_near = near_duplicates(vectorizer, train[train.key.isin(override)], validation).sum()
    also_h = set(data.key[(data.source == "hs_ru_20_sheet1") & (data.raw_label == "H")])
    clean_but_h = int((rows.key.isin(also_h) & (rows.label == "clean")).sum())
    threat_total = int((rows.label == "threat").sum())
    assert threat_total >= THREAT_MINIMUM
    urdu = data[data.source == "urdu_abusive"]
    urdu_keys = set(urdu.key) - {""}
    urdu_table = pd.DataFrame([
        ("rows", len(urdu)),
        ("  labelled True (offensive)", int((urdu.raw_label == "True").sum())),
        ("  labelled False (clean)", int((urdu.raw_label == "False").sum())),
        ("unique normalised sentences", len(urdu_keys)),
        ("of which also in the build through another source", len(urdu_keys & set().union(*keys.values()))),
    ], columns=["Urdu Abusive", "count"])
    total = sum(len(df) for df in splits.values())
    shares = " / ".join(f"{len(df) / total:.1%}" for df in splits.values())

    report = f"""# v2 data preparation (Phase 4)

Run: {datetime.now():%Y-%m-%d %H:%M} (local time). Command: `python ml/src/build_dataset.py`. No model was trained.

## Label quality (D50)
**v2 labels are single-annotator.** The two-reviewer agreement check was skipped by the user's decision, so there is
**no inter-annotator agreement figure** for v2. The labels in this build are the source datasets' own labels, mapped by
the rules in `ml/manifests/v2/label_mapping.md`, with one exception: the user reviewed {len(sheet_keys) + answered_no} RUHSOLD threat
candidates alone (D51), and confirmed {len(extra_keys)} agreement items as threat (D52). No other sentence was re-annotated under label guideline v2 and no source group was audited.

## Published figures (from the sources, not measured here)
| Source | Published figure | Where recorded |
|---|---|---|
| RUHSOLD (Rizwan et al., EMNLP 2020) | 10,012 tweets: abusive/offensive 2,402, normal 5,349, religious hate 782, sexism 839, profane 640. These cover all splits; this build uses the train file only | project kickoff plan; not re-checked for this run |
| RoU-AudioTox (IEEE DataPort) | about 10,000 clips, four labels | project kickoff plan; not re-checked for this run |
| HS-RU-20 | not recorded | - |

Everything below is **measured** by the run above.

## Splits
Sizes: train {len(train):,}, validation {len(validation):,}, test {len(test):,} ({shares}). One row per normalised sentence.
Test is exactly the holdout sentences that survive the steps below. Validation is stratified by source and by the class
before the D51 override, seed {SEED}, so the override changes labels and moves no sentence between splits.

### Per class
{md_table(by_class.rename_axis("class").reset_index())}

### Per source and class
A sentence found in several sources is counted under the first of: {", ".join(SOURCES)}.

{md_table(by_source.reset_index())}

### Threat override (D51)
{len(sheet_keys)} sentences the user marked yes in `ml/data/review/audit/threat_candidates.csv` are threat; {answered_no} marked no stay hate.
A further {len(extra_keys)} agreement items the user confirmed as threat are added under D52 ({", ".join(USER_THREAT_IDS)}).

{md_table(moved)}

## Known risks
- **Offensive or abusive rows labelled threat.** {len(NO_THREAT_IN_NOTE)} of the {len(sheet_keys)} yes rows have notes that name no threat
  (offensive language, harassment, abuse or hate): {", ".join(NO_THREAT_IN_NOTE)}.
  The labels are kept as given. They put non-threat sentences in the threat class and are expected to lower threat precision.
- **RUHSOLD threats only in train.** The candidates came from a word screen of RUHSOLD hate train items. Unflagged train
  items, and all validation and test items, were not reviewed: a RUHSOLD threat there is still labelled hate or offensive.
  No RUHSOLD threat is in validation or test, so threat performance is measured on RoU-AudioTox only.
- **Threats the word screen missed.** AG043, AG050 and AG057 were not in the D51 candidate set. You confirmed them as threat (D52), so they are labelled threat. The word screen therefore missed threats; others may be in RUHSOLD hate or sexism that was not reviewed.
- **Source and class are confounded.** Threat is RoU-AudioTox apart from the {len(override)} override rows; hate is RUHSOLD only.

## Removals, by source
{md_table(steps_table)}

- Label conflicts are removed, not resolved by precedence (D25). Sentences affected: {conflicts.key.nunique()}. Under precedence they would have been: {", ".join(f"{k} {v}" for k, v in precedence.items()) or "none"}.
- Sentences under 3 words are ambiguous (D21). Self-harm statements (D43) are **not** filtered: no rule or labels identify them.
- Unique threat sentences kept before near-duplicate removal: {threat_total:,} (minimum {THREAT_MINIMUM}).
- {clean_but_h} sentences kept as clean are also marked hostile (H) in the excluded HS-RU-20 rows.

## Excluded sources and labels (not in any split)
{md_table(excluded_table)}

## Urdu Abusive, reported separately (excluded until the licence is decided)
{md_table(urdu_table)}

## Test holdout
{md_table(holdout_table)}

`test_holdout.csv` was drawn from all labelled sources, so its excluded-source sentences have no usable label and are in no split.

## Leakage checks
Exact key overlap: {", ".join(f"{k}: {v}" for k, v in overlaps.items())} (asserted zero).

Near-duplicates (character 3-5-gram TF-IDF cosine):

{md_table(near_counts)}

The {len(removed_near)} removed train rows are already excluded from the counts above.
Override rows with a near-duplicate in validation: {ruhsold_near}.

## Not done yet
- Overlap with Roman-Urdu-Toxic-Corpus is not removed from training (D28): the corpus is not in this build.
- Lexicon matches are review flags only (P4) and are not part of this build.
"""
    REPORTS.mkdir(parents=True, exist_ok=True)
    (REPORTS / "data_prep_report.md").write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
