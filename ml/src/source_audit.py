"""Status: audit only (its path constants and helpers are imported by the active scripts).
Phase 1: raw label counts, source checks, threat count, test holdout and audit sample.

Run from the repo root:  python ml/src/source_audit.py
Needs: ml/requirements.txt. Reads ml/data/ (git-ignored). Trains nothing.
"""
import csv
import sys
import unicodedata
import urllib.request
from datetime import datetime
from pathlib import Path

import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.model_selection import train_test_split

SEED = 42
SAMPLE_PER_LABEL = 50
THREAT_MINIMUM = 300

ML = Path(__file__).resolve().parents[1]
RAW = ML / "data" / "raw"
HF = ML / "data" / "external" / "hf"
RUT = ML / "data" / "external" / "rut"
PROCESSED = ML / "data" / "processed" / "v2"
REVIEW = ML / "data" / "review"      # blind sheets only: safe to hand to reviewers
REVIEW_AGREEMENT = REVIEW / "agreement"
REVIEW_AUDIT = REVIEW / "audit"
REVIEW_ERRORS = REVIEW / "errors"
KEYS = PROCESSED / "keys"             # answers for those sheets: reviewers must not see them
BUNDLES = ML / "data" / "bundles"
MANIFESTS = ML / "manifests" / "v2"
REPORTS = ML / "reports" / "v2"
SRC = ML / "src"
MODELS = ML / "models"
TFIDF_MODEL = MODELS / "tfidf_baseline" / "baseline_tfidf_lr.joblib"
TFIDF_MODEL_V3 = MODELS / "tfidf_baseline_v3" / "baseline_tfidf_lr.joblib"
TRANSFORMER_MODELS = MODELS / "transformers"
RESULTS = ML / "results" / "v2"
RESULTS_ZIP = RESULTS / "results.zip"
PROCESSED_V3 = ML / "data" / "processed" / "v3"
MANIFESTS_V3 = ML / "manifests" / "v3"
REPORTS_V3 = ML / "reports" / "v3"
RESULTS_V3 = ML / "results" / "v3"
RESULTS_ZIP_V3 = RESULTS_V3 / "results.zip"
# v3b (D65): the v3 data retrained with a larger epoch budget. New folders, v3 is left as it is.
REPORTS_V3B, RESULTS_V3B = REPORTS_V3.parent / "v3b", RESULTS_V3.parent / "v3b"
HS_FILE = RAW / "Hate Speech Roman Urdu (HS-RU-20).xlsx"


def normalise(text):
    """D23: NFKC, lowercase, strip punctuation, collapse spaces."""
    text = unicodedata.normalize("NFKC", str(text)).lower()
    text = "".join(" " if unicodedata.category(c).startswith("P") else c for c in text)
    return " ".join(text.split())


def frame(source, text, label):
    df = pd.DataFrame({"source": source, "text": list(text), "raw_label": list(label)})
    df["raw_label"] = df["raw_label"].map(lambda v: "" if pd.isna(v) else str(v).strip())
    df["key"] = df["text"].map(lambda t: "" if pd.isna(t) else normalise(t))
    return df


def load_local():
    ruhsold = pd.read_csv(RAW / "ruhsold" / "task_2_train.tsv", sep="\t", header=None,
                          quoting=csv.QUOTE_NONE, encoding="utf-8")
    mobandus = pd.read_excel(RAW / "urdu" / "final_combined_mobandus.xlsx")
    urdu = pd.read_excel(RAW / "urdu" / "Urdu Abusive Dataset.xlsx")
    s1 = pd.read_excel(HS_FILE, sheet_name=0)
    s2 = pd.read_excel(HS_FILE, sheet_name=1)
    rou = pd.read_csv(RAW / "RoU_Text.csv")
    return pd.concat([
        frame("ruhsold_task2_train", ruhsold[0], ruhsold[1]),
        frame("urdu_mobandus", mobandus["Text"], mobandus["Label"]),
        frame("urdu_abusive", urdu["comment_text"], urdu["comment_class"]),
        frame("hs_ru_20_sheet1", s1.iloc[:, 0], s1.iloc[:, 1]),
        frame("hs_ru_20_sheet2", s2.iloc[:, 0], s2.iloc[:, 1]),
        frame("rou_audiotox", rou["text"], rou["label"].str.lower()),
    ], ignore_index=True)


def fetch_hf_ruhsold():
    base = "https://huggingface.co/datasets/community-datasets/roman_urdu_hate_speech/resolve/main/"
    out = {}
    for split in ("train", "validation", "test"):
        name = f"Fine_Grained/{split}-00000-of-00001.parquet"
        path = HF / name.replace("/", "__")
        if not path.exists():
            HF.mkdir(parents=True, exist_ok=True)
            urllib.request.urlretrieve(base + name, path)
        out[split] = pd.read_parquet(path)
    return out


def md_table(df):
    head = "| " + " | ".join(map(str, df.columns)) + " |"
    rule = "|" + "---|" * len(df.columns)
    body = ["| " + " | ".join(map(str, r)) + " |" for r in df.itertuples(index=False)]
    return "\n".join([head, rule, *body])


def lexicon_terms(last_line=None):
    """Terms from line 541 to last_line (None = end of file), plus lexicon.csv."""
    lines = (RAW / "ruhsold" / "Hate_Words_RomanUrdu_Lower.txt").read_text(encoding="utf-8-sig").splitlines()
    roman = [l for l in lines[540:last_line] if not l.startswith("_")]          # line 541 onward
    urdu = (RAW / "urdu" / "lexicon.csv").read_text(encoding="utf-8-sig").splitlines()
    return {t for t in (normalise(x) for x in roman + urdu) if t}


def main():
    for d in (PROCESSED, REVIEW_AUDIT, KEYS, MANIFESTS, REPORTS):
        d.mkdir(parents=True, exist_ok=True)
    data = load_local()

    # 1. Raw counts
    counts = (data.assign(label=data.raw_label.replace("", "(blank)"), ukey=data.key.where(data.key != ""))
              .groupby(["source", "label"], sort=False)
              .agg(rows=("key", "size"), unique_sentences=("ukey", "nunique"))
              .reset_index().rename(columns={"label": "raw_label"}))
    counts.to_csv(MANIFESTS / "raw_counts.csv", index=False)

    # 2. RUHSOLD on Hugging Face against the local file
    local = set(data.loc[data.source == "ruhsold_task2_train", "key"]) - {""}
    hf_rows = []
    for split, df in fetch_hf_ruhsold().items():
        keys = set(df["tweet"].map(normalise)) - {""}
        hf_rows.append({"hf_split": split, "rows": len(df), "unique": len(keys),
                        "also_in_local_task_2_train": len(keys & local),
                        "not_in_local": len(keys - local)})
    hf_table = pd.DataFrame(hf_rows)

    # 3. Cross-source overlap (unique normalised sentences)
    groups = {s: set(g.key) - {""} for s, g in data.groupby("source", sort=False)}
    names = list(groups)
    overlap = pd.DataFrame([{"source_a": a, "source_b": b, "shared": len(groups[a] & groups[b])}
                            for i, a in enumerate(names) for b in names[i + 1:]
                            if groups[a] & groups[b]])

    # 4. Threat sentences that survive cleaning
    threat = data[(data.source == "rou_audiotox") & (data.raw_label == "threatening")]
    unique_threat = set(threat.key) - {""}
    other = data[~data.index.isin(threat.index)]
    other_rou = set(other.loc[(other.source == "rou_audiotox") & (other.raw_label != ""), "key"])
    other_all = set(other.loc[other.raw_label != "", "key"])
    conflicted = unique_threat & other_all
    short = {k for k in unique_threat - conflicted if len(k.split()) < 3}
    survivors = sorted(unique_threat - conflicted - short)
    threat_steps = pd.DataFrame([
        ("threatening rows", len(threat)),
        ("unique normalised sentences", len(unique_threat)),
        ("minus: same sentence under another label", len(conflicted)),
        ("  of which another RoU-AudioTox label", len(unique_threat & other_rou)),
        ("minus: fewer than 3 words", len(short)),
        ("surviving unique threat sentences", len(survivors)),
    ], columns=["step", "count"])
    similarity = {}
    if survivors:
        matrix = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5)).fit_transform(survivors)
        sim = (matrix @ matrix.T).toarray()
        for level in (0.9, 0.8):
            kept = []
            for i in range(len(survivors)):
                if not kept or sim[i, kept].max() < level:
                    kept.append(i)
            similarity[level] = len(kept)

    # 5. Set aside the test portion before any sampling (decisions.md, O2)
    labelled = data[(data.key != "") & (data.raw_label != "")]
    firsts = labelled.drop_duplicates("key")           # one row per sentence, first source wins
    strata = firsts.source + "|" + firsts.raw_label
    rare = strata.map(strata.value_counts()) < 10
    strata = strata.mask(rare, "rare")
    _, test = train_test_split(firsts, test_size=0.1, random_state=SEED, stratify=strata)
    test_keys = set(test.key)
    holdout_path = PROCESSED / "test_holdout.csv"
    if holdout_path.exists():
        previous = set(pd.read_csv(holdout_path, keep_default_na=False).key.astype(str))
        if previous != test_keys:
            sys.exit("STOP: the test holdout differs from the saved one. Do not overwrite it.")
    pd.DataFrame({"key": sorted(test_keys)}).to_csv(holdout_path, index=False)
    strata_table = pd.DataFrame({"stratum": strata, "test": firsts.key.isin(test_keys)})
    strata_table = (strata_table.groupby("stratum").agg(sentences=("test", "size"), in_test=("test", "sum"))
                    .reset_index())
    strata_table["stratum"] = strata_table.stratum.str.replace("|", " / ", regex=False)

    # 6. Audit sample from the non-test sentences
    pool = labelled[~labelled.key.isin(test_keys)].drop_duplicates(["source", "raw_label", "key"])
    sample = pd.concat([g.sample(min(SAMPLE_PER_LABEL, len(g)), random_state=SEED)
                        for _, g in pool.groupby(["source", "raw_label"], sort=False)])
    assert not set(sample.key) & test_keys
    sample = sample[["source", "raw_label", "text"]].reset_index(drop=True)
    sample.insert(0, "sample_id", range(1, len(sample) + 1))
    sample.to_csv(PROCESSED / "audit_sample.csv", index=False, encoding="utf-8-sig")
    # 6b. HS-RU-20 sheet 2 audit item: the 100 sampled rows, shuffled, without their labels.
    # An existing review sheet is never overwritten, so reviewers' entries are kept.
    sheet2 = sample[sample.source == "hs_ru_20_sheet2"].sample(frac=1, random_state=SEED).reset_index(drop=True)
    sheet2.insert(0, "review_id", range(1, len(sheet2) + 1))
    review_path = REVIEW_AUDIT / "hs_sheet2_review.csv"
    if not review_path.exists():
        sheet2[["review_id", "text"]].assign(reviewer_a="", reviewer_b="").to_csv(
            review_path, index=False, encoding="utf-8-sig")
    sheet2[["review_id", "sample_id", "raw_label"]].to_csv(KEYS / "hs_sheet2_review_key.csv", index=False)
    sheet2_counts = sheet2.raw_label.value_counts().to_dict()
    sample_counts = sample.groupby(["source", "raw_label"], sort=False).size().rename("sampled").reset_index()

    # 7. Lexicon preview on clean-labelled, non-test rows (decision due in Phase 2)
    clean_labels = {"ruhsold_task2_train": "1", "urdu_mobandus": "n", "urdu_abusive": "False",
                    "hs_ru_20_sheet1": "N", "rou_audiotox": "neutral"}
    terms, trimmed = lexicon_terms(), lexicon_terms(730)
    longest = max(len(t.split()) for t in terms)

    def matches(key, terms):
        words = key.split()
        grams = {" ".join(words[i:i + n]) for n in range(1, longest + 1) for i in range(len(words) - n + 1)}
        return bool(grams & terms)

    lex_rows = []
    for source, label in clean_labels.items():
        rows = pool[(pool.source == source) & (pool.raw_label == label)]
        row = {"source": source, "clean_label": label, "sentences": len(rows)}
        for name, chosen in (("match_as_written", terms), ("match_without_lines_731_on", trimmed)):
            row[name] = f"{rows.key.map(lambda k: matches(k, chosen)).mean():.1%}"
        lex_rows.append(row)
    lex_table = pd.DataFrame(lex_rows)

    run = datetime.now().strftime("%Y-%m-%d %H:%M")
    verdict = "below" if len(survivors) < THREAT_MINIMUM else "at or above"
    report = f"""# Phase 1: counts and source audit

Run: {run} (local time). Command: `python ml/src/source_audit.py`. All numbers are measured by that run.

## Raw counts (also in `ml/manifests/v2/raw_counts.csv`)
{md_table(counts)}

## Hugging Face sources
| Source | Decision | Why |
|---|---|---|
| community-datasets/roman_urdu_hate_speech | Not counted again | RUHSOLD; overlap below |
| community-datasets/roman_urdu | Excluded, not downloaded | Card: sentiment labels (Positive, Negative, Neutral); licence unknown |
| midrees2806/RomanUrdu_Dataset | Excluded | No card; one `text` column, 3,380 rows of university question-and-answer prompts, no labels (checked 2026-12-13) |
| syedmuhammadwaqas/roman-urdu-toxic-model | Excluded as data | A model repository; no data files |

RUHSOLD on Hugging Face (fine-grained) against local `task_2_train.tsv`:

{md_table(hf_table)}

## Overlap between local sources (unique normalised sentences)
{md_table(overlap)}

## Threat sentences
{md_table(threat_steps)}

The total is **{verdict} the minimum of {THREAT_MINIMUM}**.
Distinct after grouping near-identical sentences (character 3-5-gram cosine): {similarity.get(0.9)} at 0.9, {similarity.get(0.8)} at 0.8.

## Test holdout
{len(test_keys):,} of {len(firsts):,} unique labelled sentences (10%, seed {SEED}, by first source and raw label) are reserved for test in
`ml/data/processed/v2/test_holdout.csv`. Phase 5 must keep them in test. No sampled sentence comes from it.

Strata are `first source / raw label`: each sentence is counted once, under the first source that has it, in the order
RUHSOLD, mobandus, Urdu Abusive, HS-RU-20 sheet 1, HS-RU-20 sheet 2, RoU-AudioTox. So most sheet 2 sentences are
counted under sheet 1, and many Urdu Abusive sentences under mobandus. Strata with fewer than 10 sentences are pooled as `rare`.

{md_table(strata_table)}

## Audit sample
The sample is drawn from **all non-test rows**, because the train and validation split is not defined until Phase 5.

`ml/data/processed/v2/audit_sample.csv` (git-ignored, {len(sample)} rows, up to {SAMPLE_PER_LABEL} per source and raw label).

{md_table(sample_counts)}

## HS-RU-20 sheet 2 audit item (P3)
`ml/data/review/audit/hs_sheet2_review.csv` (key in `ml/data/processed/v2/keys/`): {len(sheet2)} sentences from the sample above (sheet 2 labels: {sheet2_counts}),
shuffled and without labels. After the guideline is approved, two reviewers label them; the agreement rate with sheet 2
is reported per reviewer and per label, with the agreement between reviewers. Reviewers should not open the key file
or the labelled audit sample first. No review has been done yet.

## Lexicon preview (for the Phase 2 decision)
Terms from `Hate_Words_RomanUrdu_Lower.txt` line 541 onward and `lexicon.csv`: {len(terms)} as written, {len(trimmed)} without lines 731 to the end,
which are everyday words such as `ki`, `hai`, `ko`, `nahi`. Share of **clean-labelled** sentences with a whole-word match, which the rule would relabel as hate:

{md_table(lex_table)}
"""
    (REPORTS / "phase1_report.md").write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
