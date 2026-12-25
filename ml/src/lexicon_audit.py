"""Status: audit only.
P4: hate lexicon check, lines 541-730 of Hate_Words_RomanUrdu_Lower.txt only.

Run from the repo root:  python ml/src/lexicon_audit.py
Draws 50 matching non-test sentences for review and counts matches per term. Changes no labels.
"""
import sys
from collections import Counter
from datetime import datetime

import pandas as pd

from source_audit import KEYS, PROCESSED, RAW, REVIEW_AUDIT, SEED, load_local, md_table, normalise

FIRST, LAST = 541, 730
SAMPLE = 50
HATE_RAW = {("ruhsold_task2_train", "2"), ("ruhsold_task2_train", "3"), ("hs_ru_20_sheet2", "H")}


def sections():
    lines = (RAW / "ruhsold" / "Hate_Words_RomanUrdu_Lower.txt").read_text(encoding="utf-8-sig").splitlines()
    out, current = {}, None
    for number, line in enumerate(lines[FIRST - 1:LAST], FIRST):
        if line.startswith("_"):
            current = line.strip("_ ")
            out[current] = []
        elif line.strip():
            out[current].append((number, line.strip()))
    return out


def main():
    terms = {normalise(t): t for entries in sections().values() for _, t in entries if normalise(t)}
    longest = max(len(t.split()) for t in terms)

    def hits(key):
        words = key.split()
        grams = {" ".join(words[i:i + n]) for n in range(1, longest + 1) for i in range(len(words) - n + 1)}
        return sorted(grams & set(terms))

    data = load_local()
    test = set(pd.read_csv(PROCESSED / "test_holdout.csv", keep_default_na=False).key.astype(str))
    data = data[(data.key != "") & (data.raw_label != "") & ~data.key.isin(test)]
    # A match never overrides threat, and mobandus is blocked (D39).
    data = data[~((data.source == "rou_audiotox") & (data.raw_label == "threatening")) & (data.source != "urdu_mobandus")]

    hate_keys = {k for s, l, k in zip(data.source, data.raw_label, data.key) if (s, l) in HATE_RAW}
    pool = data.drop_duplicates("key")[["source", "raw_label", "text", "key"]].copy()
    pool["terms"] = pool.key.map(hits)
    matched = pool[pool.terms.map(bool)]
    sample = matched.sample(min(SAMPLE, len(matched)), random_state=SEED).reset_index(drop=True)
    assert not set(sample.key) & test
    sample.insert(0, "review_id", range(1, len(sample) + 1))

    for d in (REVIEW_AUDIT, KEYS):
        d.mkdir(parents=True, exist_ok=True)
    review = REVIEW_AUDIT / "lexicon_review.csv"
    if not review.exists():               # never overwrite reviewers' entries
        sample[["review_id", "text"]].assign(reviewer_a="", reviewer_b="").to_csv(
            review, index=False, encoding="utf-8-sig")
    key_table = sample[["review_id", "source", "raw_label"]].assign(terms=sample.terms.map("; ".join))
    key_table.to_csv(KEYS / "lexicon_review_key.csv", index=False, encoding="utf-8-sig")

    already = int(matched.key.isin(hate_keys).sum())
    by_term = Counter(t for found in matched.terms for t in found)
    hate_by_term = Counter(t for found in matched[matched.key.isin(hate_keys)].terms for t in found)
    term_table = pd.DataFrame(
        [(terms[t], n, hate_by_term[t], f"{hate_by_term[t] / n:.0%}") for t, n in by_term.most_common()],
        columns=["term", "matching_sentences", "labelled_hate_by_source", "share"])
    report = f"""# P4: hate lexicon, lines {FIRST}-{LAST}

Run: {datetime.now():%Y-%m-%d %H:%M}. Command: `python ml/src/lexicon_audit.py`.

Terms: {len(terms)} distinct. Pool: {len(pool):,} unique non-test sentences (mobandus blocked, threat excluded).
Matching sentences: {len(matched):,} ({len(matched) / len(pool):.1%}). Already labelled hate by their source
(RUHSOLD religious hate or sexism, HS-RU-20 sheet 2 H): {already:,} ({already / len(matched):.1%}).
The source labels are shown for context only; they are not the review result.

Review sheet: `ml/data/review/audit/lexicon_review.csv` ({len(sample)} matches, random, seed {SEED}, no labels shown).

## Matches per term
{md_table(term_table)}
"""
    screen_path = KEYS / "lexicon_screen_ai.csv"
    if screen_path.exists():
        screen = pd.read_csv(screen_path).merge(sample[["review_id"]], on="review_id")
        assert len(screen) == len(sample)
        counts = screen.ai_label.value_counts()
        readings = [("Attack on a group or on someone for their identity", ["identity_attack"]),
                    ("... plus identity slurs used as personal insults", ["identity_attack", "slur_as_insult"]),
                    ("... plus threats (most generous; the rule may not override threat)",
                     ["identity_attack", "slur_as_insult", "threat"])]
        lines = [(name, int(sum(counts.get(x, 0) for x in labels))) for name, labels in readings]
        report += f"""
## AI screening of the {len(screen)} matches (not hand labels)
**Do not cite these figures as evidence about the lexicon until the human review is complete.** They do not count toward
any 80% threshold. Reviewers: do not read this section before labelling.

Done by the AI assistant on 2026-12-13, with no approved guideline. Working definition: hate attacks or demeans a group,
or a person for their identity (religion, sect, ethnicity, gender, sexual identity). Labels: `ml/data/processed/v2/keys/lexicon_screen_ai.csv`.
Human review of `ml/data/review/audit/lexicon_review.csv` has not been done.

{md_table(counts.rename_axis("ai_label").rename("sentences").reset_index())}

{md_table(pd.DataFrame([(n, f"{k}/{len(screen)}", f"{k / len(screen):.0%}") for n, k in lines], columns=["Counted as hate", "matches", "share"]))}

Provisional rule in force: **matches are review flags only; no label changes.**
Entry marks for lines 541-730 (also AI judgement): `ml/data/processed/v2/keys/lexicon_marks_ai.csv`.
"""
    (REVIEW_AUDIT / "lexicon_check.md").write_text(report, encoding="utf-8")
    print(report)
    print("## sample for screening")
    for r in sample.itertuples():
        print(f"{r.review_id:2d} [{'; '.join(r.terms)}] {r.text}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
