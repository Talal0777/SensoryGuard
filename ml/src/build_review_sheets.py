"""Status: unused since D50 (the agreement check was skipped).
Phase 3 setup: draw 100 items and write two blind review sheets plus a separate key. Labels nothing.

Run from the repo root:  python ml/src/build_review_sheets.py
Reads the audit sample, the test holdout and the lexicon entry marks. Never reads ml/data/processed/v2/keys/.
Existing sheets are never overwritten.
"""
import sys

import pandas as pd

from source_audit import KEYS, PROCESSED, REVIEW_AGREEMENT, REVIEW_AUDIT, SEED, normalise

PER_CLASS = 17          # 4 x 17 = 68
PER_PENDING = 6         # 2 x 6 = 12
SLURS = 20              # 68 + 12 + 20 = 100

MAPPED = {              # provisional source mapping, used only to stratify and for the key
    ("ruhsold_task2_train", "0"): "offensive", ("ruhsold_task2_train", "1"): "clean",
    ("ruhsold_task2_train", "2"): "hate", ("ruhsold_task2_train", "3"): "hate",
    ("ruhsold_task2_train", "4"): "offensive",
    ("urdu_mobandus", "n"): "clean", ("urdu_mobandus", "o"): "offensive", ("urdu_mobandus", "h"): "hate",
    ("urdu_abusive", "True"): "offensive", ("urdu_abusive", "False"): "clean",
    ("hs_ru_20_sheet1", "N"): "clean", ("hs_ru_20_sheet1", "H"): "pending",
    ("hs_ru_20_sheet2", "O"): "offensive", ("hs_ru_20_sheet2", "H"): "hate",
    ("rou_audiotox", "neutral"): "clean", ("rou_audiotox", "abusive"): "offensive",
    ("rou_audiotox", "threatening"): "threat", ("rou_audiotox", "antinational"): "pending",
}
ADDRESS = set("tu tum tera teri tere tujhe tujhy tujh tumhara tumhari tumhare tumhein tumhen abay abe oye you your "
              "تو تم تیرا تیری تیرے تجھے تمہارا تمہاری تمہارے تمہیں".split())

WARNING = """# CONTENT WARNING

**The sheet that comes with this note contains offensive material: slurs, obscene and sexual abuse, hate speech against
religious, ethnic and gender groups, and threats of violence.** You may stop at any time.

## How to label (reviewer {who})

1. Read `ml/docs/label_guideline_v2.md` first.
2. In `agreement_reviewer_{low}.csv`, fill the `reviewer_{low}` column for all 100 rows with one of:
   `clean`, `offensive`, `hate`, `threat`, `ambiguous`.
3. Label alone. Do not discuss the items, and do not open the other reviewer's sheet, anything in
   `ml/data/processed/`, or the reports, until both sheets are finished.
4. Do not copy or share the sheet. Keep the file name and the `review_id` column unchanged, and save as CSV (UTF-8).
"""


def draw(pool, n, taken):
    """n rows spread as evenly as possible over the sources in pool, skipping sentences already taken."""
    pool = pool[~pool.key.isin(taken)].sample(frac=1, random_state=SEED)
    queues = [list(g.index) for _, g in pool.groupby("source", sort=True)]
    chosen, keys = [], set()
    while len(chosen) < n and any(queues):
        for q in queues:
            while q and pool.key[q[0]] in keys:
                q.pop(0)
            if q and len(chosen) < n:
                index = q.pop(0)
                chosen.append(index)
                keys.add(pool.key[index])
    if len(chosen) < n:
        sys.exit(f"STOP: only {len(chosen)} of {n} items available.")
    taken |= keys
    return pool.loc[chosen]


def main():
    sheets = {who: REVIEW_AGREEMENT / f"agreement_reviewer_{who}.csv" for who in "ab"}
    if any(p.exists() for p in sheets.values()):
        sys.exit("STOP: agreement sheets already exist. They are not overwritten.")

    sample = pd.read_csv(PROCESSED / "audit_sample.csv", encoding="utf-8-sig", dtype=str, keep_default_na=False)
    sample["key"] = sample.text.map(normalise)
    test = set(pd.read_csv(PROCESSED / "test_holdout.csv", dtype=str, keep_default_na=False).key)
    print("audit sample rows:", len(sample), "| rows whose key is in the test holdout:", int(sample.key.isin(test).sum()))
    sample = sample[~sample.key.isin(test)].copy()
    sample["mapped"] = [MAPPED[(s, l)] for s, l in zip(sample.source, sample.raw_label)]

    marks = pd.read_csv(KEYS / "lexicon_marks_ai.csv")
    slurs = {normalise(t) for t in marks.loc[marks.mark == "H", "term"]} | {normalise(t) for t in (REVIEW_AUDIT / "urdu_slurs.txt").read_text(encoding="utf-8").split()}

    def has_slur(key):
        padded = f" {key} "
        return any(f" {t} " in padded for t in slurs)

    # Slur-as-personal-insult candidates, chosen by words only: a slur plus a second-person word.
    candidates = sample[sample.key.map(has_slur) & (sample.mapped != "threat")]
    direct = candidates[candidates.key.map(lambda k: bool(ADDRESS & set(k.split())))]
    print("slur matches:", candidates.key.nunique(), "| with a second-person word:", direct.key.nunique())

    taken = set()
    n_direct = min(SLURS, direct.key.nunique())
    parts = [draw(direct, n_direct, taken).assign(stratum="slur_candidate_direct")]
    if n_direct < SLURS:
        parts.append(draw(candidates, SLURS - n_direct, taken).assign(stratum="slur_candidate_other"))
    for name in ("antinational", "H"):
        source = "rou_audiotox" if name == "antinational" else "hs_ru_20_sheet1"
        group = sample[(sample.source == source) & (sample.raw_label == name)]
        parts.append(draw(group, PER_PENDING, taken).assign(stratum=f"pending_{source}_{name}"))
    for label in ("threat", "hate", "offensive", "clean"):
        parts.append(draw(sample[sample.mapped == label], PER_CLASS, taken).assign(stratum=f"class_{label}"))

    items = pd.concat(parts).sample(frac=1, random_state=SEED).reset_index(drop=True)
    items.insert(0, "review_id", [f"AG{i:03d}" for i in range(1, len(items) + 1)])
    assert len(items) == 100 and items.key.is_unique
    assert not set(items.key) & test, "test holdout overlap"

    REVIEW_AGREEMENT.mkdir(parents=True, exist_ok=True)
    KEYS.mkdir(parents=True, exist_ok=True)
    for who, path in sheets.items():
        items[["review_id", "text"]].assign(**{f"reviewer_{who}": ""}).to_csv(path, index=False, encoding="utf-8-sig")
        (REVIEW_AGREEMENT / f"agreement_reviewer_{who}_note.md").write_text(
            WARNING.format(who=who.upper(), low=who), encoding="utf-8")
    items[["review_id", "source", "raw_label", "mapped", "stratum"]].rename(columns={"mapped": "mapped_label"}).to_csv(
        KEYS / "agreement_key.csv", index=False, encoding="utf-8-sig")

    print("items:", len(items), "| test overlap:", len(set(items.key) & test))
    print(items.stratum.value_counts().to_string())
    print(items.groupby(["source", "mapped"]).size().unstack(fill_value=0).to_string())


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
