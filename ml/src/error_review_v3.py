"""Status: active.
v3 error review (D36, D66): validation errors of mBERT v3 by cause, script and source, and the data gaps behind them.
Reads train, validation, the filled error sheet and the Urdu hate label check. Changes no data. Never reads test.csv.

Run from the repo root:  python ml/src/error_review_v3.py
Writes ml/reports/v3/error_review.md (counts only, no sentence from any dataset).
"""
import io
import json
import re
import sys
from datetime import datetime

import pandas as pd

import v2_eval as ev
from evaluate_validation import RESERVE, Results
from source_audit import PROCESSED_V3, REPORTS_V3, RESULTS_V3, REVIEW_ERRORS

CAUSES = {"model_error": "model error", "label_noise": "label noise", "ambiguous": "ambiguous", "other_language": "non-Urdu text"}
# Letters used by Pashto and Sindhi and not by Urdu. Punjabi, Persian and Arabic are not caught, so counts are lower bounds.
NON_URDU = re.compile("[ټډړږښڼۍېځڅڄڃڊڏڍٺٽٿڦڪڳڱڻ۾۽]")
FREQUENT_NAME = "کالیا"      # a nickname seen in many clean rows that were flagged
VERDICTS = {"matches_hate": "attacks a religion, sect, gender or other group: matches the guideline's hate",
            "ideological_target": "attacks or mocks \"liberals\" or \"liberal women\": the guideline does not list this as a group",
            "no_attack": "opinion, reply, or condemning/quoting abuse: reads as clean",
            "insult_to_person": "insults a person, with no claim about a group: reads as offensive",
            "threat": "conditional threat: reads as threat"}


def load(name):
    return pd.read_csv(PROCESSED_V3 / f"{name}.csv", encoding="utf-8", dtype=str, keep_default_na=False)


def share(part, whole):
    return f"{part} of {whole} ({part / whole:.0%})" if whole else "0 of 0"


def main():
    train, val = load("train"), load("validation")
    probs = pd.read_csv(io.BytesIO(Results(RESULTS_V3).read("mbert_validation_probs.csv")), dtype={"key": str}, keep_default_na=False)
    if list(probs.key) != list(val.key):
        sys.exit("STOP: mBERT was scored on a different validation file.")
    thresholds = json.loads((REPORTS_V3 / "thresholds.json").read_text(encoding="utf-8"))["mbert"]["thresholds"]
    val["pred"] = [ev.CLASSES[i] for i in ev.decide(probs[ev.PROB_COLUMNS].to_numpy(), thresholds)]
    sheet = pd.read_csv(REVIEW_ERRORS / "errors_v3_mbert.csv", encoding="utf-8-sig", dtype=str, keep_default_na=False)
    if not sheet.error_cause.isin(CAUSES).all():
        sys.exit("STOP: every row of errors_v3_mbert.csv needs an error_cause from: " + ", ".join(CAUSES))

    # ---- every validation error (no judgement involved)
    wrong = val[val.pred != val.label]
    rows = []
    for (script, source), part in val.groupby(["script", "source"]):
        clean, harmful = part[part.label == "clean"], part[part.label != "clean"]
        fp, fn = int((clean.pred != "clean").sum()), int((harmful.pred == "clean").sum())
        swapped = int(((harmful.pred != "clean") & (harmful.pred != harmful.label)).sum())
        rows.append((script, source, len(part), share(fp, len(clean)), share(fn, len(harmful)), swapped, fp + fn + swapped))
    all_errors = ev.table(["script", "source", "rows", "clean flagged harmful", "harmful passed as clean", "wrong harmful class",
                           "all errors"], rows)
    swaps = wrong[(wrong.label != "clean") & (wrong.pred != "clean")]
    swap_table = ev.table(["script", "true", "predicted", "rows"],
                          [(*k, len(v)) for k, v in swaps.groupby(["script", "label", "pred"])])

    # ---- the reviewed sample
    sheet["cause"] = sheet.error_cause.map(CAUSES)
    kinds = {"false_positive": "clean flagged harmful", "false_negative": "harmful passed as clean"}
    reviewed = []
    for (kind, script, source), part in sheet.groupby(["error", "script", "source"]):
        reviewed.append((kinds[kind], script, source, *(int((part.cause == c).sum()) for c in CAUSES.values()), len(part)))
    totals = ("**all**", "", "", *(int((sheet.cause == c).sum()) for c in CAUSES.values()), len(sheet))
    reviewed_table = ev.table(["error", "script", "source", *CAUSES.values(), "reviewed"], reviewed + [totals])

    # Estimate over all harmful-vs-clean errors. Each kind has two groups: the reserved one (Urdu clean, Roman Urdu hate)
    # and the rest. Sampled rows stand for their own group's errors.
    pools = {"false_positive": val[(val.label == "clean") & (val.pred != "clean")],
             "false_negative": val[(val.label != "clean") & (val.pred == "clean")]}
    estimates = []
    for kind, pool in pools.items():
        rule = RESERVE[kind][0]
        part = sheet[sheet.error == kind]
        in_pool, in_sample = rule(pool), rule(part)
        for script in ("Roman Urdu", "Urdu"):
            total = dict.fromkeys(CAUSES.values(), 0.0)
            for flag in (True, False):          # the sample is random within (reserved or not, script)
                size = int(((in_pool == flag) & (pool.script == script)).sum())
                own = part[(in_sample == flag) & (part.script == script)]
                if size and own.empty:
                    sys.exit(f"STOP: no reviewed row stands for {size} {script} errors.")
                for c in total:
                    total[c] += size * (own.cause == c).mean() if size else 0.0
            estimates.append((kinds[kind], script, int((pool.script == script).sum()), *(round(v) for v in total.values())))
    estimate_table = ev.table(["error", "script", "errors in validation", *(f"{c} (estimate)" for c in CAUSES.values())], estimates)

    # ---- data gaps
    def class_counts(frame):
        t = pd.crosstab([frame.script, frame.source], frame.label).reindex(columns=ev.CLASSES, fill_value=0)
        return ev.table(["script", "source", *ev.CLASSES], [(*k, *map(int, v)) for k, v in zip(t.index, t.to_numpy())])

    urdu, roman = val[val.script == "Urdu"], val[val.script == "Roman Urdu"]
    u_clean, r_clean = urdu[urdu.label == "clean"], roman[roman.label == "clean"]
    clean_rows = [(name, share(int((p.pred != "clean").sum()), len(p)), share(int((p.pred == "hate").sum()), len(p)))
                  for name, p in (("Roman Urdu, all sources", r_clean),
                                  ("Urdu, urdu_abusive", u_clean[u_clean.source == "urdu_abusive"]),
                                  ("Urdu, urdu_mobandus", u_clean[u_clean.source == "urdu_mobandus"]))]

    hate_rows = []
    for script, part in (("Roman Urdu", roman), ("Urdu", urdu)):
        real, said = part[part.label == "hate"], part[part.pred == "hate"]
        source = train[(train.script == script) & (train.label == "hate")].source.value_counts()
        hate_rows.append((script, int(source.sum()), ", ".join(f"{k} {v}" for k, v in source.items()),
                          share(int((real.pred == "hate").sum()), len(real)), share(int((said.label == "hate").sum()), len(said)),
                          int((real.pred == "clean").sum()), int((real.pred == "offensive").sum())))

    check = pd.read_csv(REVIEW_ERRORS / "urdu_hate_label_check.csv", encoding="utf-8-sig", dtype=str, keep_default_na=False)
    check_rows = [(VERDICTS[v], int((check.verdict == v).sum()), f"{(check.verdict == v).mean():.0%}") for v in VERDICTS]

    language_rows = []
    for name, frame in (("train", train), ("validation", val)):
        u = frame[frame.script == "Urdu"]
        flag = u.text.str.contains(NON_URDU)
        language_rows.append((name, share(int(flag.sum()), len(u))))
    flagged = urdu.text.str.contains(NON_URDU)
    flagged_errors = share(int((urdu[flagged].pred != urdu[flagged].label).sum()), int(flagged.sum()))
    other_errors = share(int((urdu[~flagged].pred != urdu[~flagged].label).sum()), int((~flagged).sum()))

    named_train = train[train.text.str.contains(FREQUENT_NAME)]
    named_val = val[val.text.str.contains(FREQUENT_NAME)]
    named_clean = named_val[named_val.label == "clean"]
    offensive = train[(train.source == "urdu_mobandus") & (train.label == "offensive")]
    u_fp = u_clean[u_clean.pred != "clean"]

    text = f"""# v3 error review: mBERT on validation (no data changed; test split not read)

Run: {datetime.now():%Y-%m-%d %H:%M}. Command: `python ml/src/error_review_v3.py`.
Model: mBERT v3 (seed 43), thresholded. The v3b retrain (D65) has no results yet, so these errors are from v3.

**Who judged.** Causes for ER001-ER010 were approved by the user. ER011-ER100 and the Urdu hate label check were judged by
the assistant and **not checked by the user** (D66). One annotator, no agreement measure. Read the cause counts as
indications. Counts that need no judgement are marked "exact".

## All validation errors (exact)
{share(len(wrong), len(val))} rows are wrong.

{all_errors}

Confusions between harmful classes (not in the review sheet, which covers harmful against clean only):

{swap_table}

## Causes: the 100 reviewed rows
{reviewed_table}

The 100 rows are not a plain random sample: Urdu clean false positives and Roman Urdu hate false negatives were
over-sampled (D36). The table below corrects for that and scales to all harmful-vs-clean errors. It rests on small groups,
so a figure can easily be off by a quarter of its row or more.

{estimate_table}

## Data gaps

### Clean Urdu (exact)
Training rows per class:

{class_counts(train)}

Clean validation rows that the model flags:

{ev.table(['clean rows', 'flagged harmful', 'of which flagged hate'], clean_rows)}

### Urdu hate: what the source's `h` label contains
60 of the {int(((train.script == "Urdu") & (train.label == "hate")).sum()):,} Urdu hate training rows (all from final_combined_mobandus), drawn at random
(seed 42) and read against `docs/label_guideline_v2.md`. Judgement by the assistant.

{ev.table(['what the sentence does', 'rows', 'share'], check_rows)}

### Hate by script (exact)
{ev.table(['script', 'train hate rows', 'from', 'hate recall', 'hate precision', 'hate passed as clean', 'hate called offensive'], hate_rows)}

### Non-Urdu text in the Urdu-script rows (exact, lower bound)
Flag: a Pashto or Sindhi letter. Punjabi, Persian and Arabic are not caught.

{ev.table(['split', 'flagged Urdu-script rows'], language_rows)}

Validation error rate on flagged rows: {flagged_errors}; on the other Urdu-script rows: {other_errors}.

### One nickname in final_combined_mobandus (exact)
- {share(int((offensive.text.str.contains(FREQUENT_NAME)).sum()), len(offensive))} of its offensive training rows contain one nickname.
- Of the {len(named_train)} training rows with it, {share(int((named_train.label == "offensive").sum()), len(named_train))} are offensive.
- Validation: {share(int((named_clean.pred != "clean").sum()), len(named_clean))} clean rows with it are flagged; they are
  {share(int(u_fp.text.str.contains(FREQUENT_NAME).sum()), len(u_fp))} of all Urdu clean false positives.
- {share(int((named_val.pred == named_val.label).sum()), len(named_val))} validation rows with it are predicted correctly, so it
  probably raises the Urdu offensive scores.

## Data fixes the counts support

| Fix | Supported? | What the count shows | What it does not show |
|---|---|---|---|
| **Urdu hate definition** | **Yes, strongest** | Only a minority of sampled `h` rows match the guideline's hate; many target "liberals" or contain no attack. Urdu clean rows from the same source are often flagged hate. | The share in the whole set (60 rows, one unchecked judge). A decision is needed first: is "liberal women" a gender group or an ideology? |
| **Clean Urdu** | **Yes** | Urdu clean rows from final_combined_mobandus are flagged far more often than Roman Urdu clean rows. Urdu Abusive clean rows are not, so the gap follows the source and its topics, not the script. | That more rows alone would fix it. The likely need is clean sentences on the same topics and names (religion, women's march, the nickname). |
| **Second Roman Urdu hate source** | **Partly** | Roman Urdu hate has one source (RUHSOLD) and much lower recall than Urdu hate. | That a second source would raise it: the errors also include ambiguous and doubtful labels. Urdu recall is measured against labels that look unreliable. |
| **Non-Urdu removal** | **Small overall** | A visible part of the Urdu clean false positives in the review is non-Urdu text, and flagged rows err more often. | How much there is: the letter check is a lower bound and misses Punjabi. The effect on total scores is small. |

Not on the list, but counted: the nickname above is a source artefact. Removing or balancing those rows is a fifth fix to
consider.

Validation and test rows stay as they are. Any fix would apply to training rows only, in a new dataset version.
"""
    (REPORTS_V3 / "error_review.md").write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
