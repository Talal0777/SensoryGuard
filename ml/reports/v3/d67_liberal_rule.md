# D67 liberal rule: rows that would change, and the proposed v4

Date: 2026-12-18. **No label has been changed.** Script: `python ml/src/count_d67.py`.

## The rule (D67)

Insults or mockery aimed at "liberal women" or "liberals" as a political camp are offensive, not hate. Plain criticism of
their views or actions with no insult is clean. Hate is kept for claims about women as women, or about protected groups
such as sects, religions and ethnicities. Precedence stays threat > hate > offensive > clean.

## How the count was made

- Scope: the 1,357 rows of v3 train (1,010) and validation (347) that mention "liberal" (Urdu spellings or a Latin-letter
  pattern). The test split was not opened.
- The assistant read every row and judged it against the rule with the current label hidden. **The user has not checked
  any of these judgements.** There was one reader and one pass, so there is no agreement measure.
- **This is a lower bound for the camp as a whole.** Attacks on liberals or the women's march that do not use the word are
  not in scope.

## Counts by script, source and current label

| Split | Script | Source | Current label | In scope | To clean | To offensive | To hate | To threat | Changed |
|---|---|---|---|---|---|---|---|---|---|
| train | Roman Urdu | rou_audiotox | clean | 6 | - | 0 | 0 | 0 | 0 |
| train | Roman Urdu | rou_audiotox | offensive | 4 | 0 | - | 0 | 0 | 0 |
| train | Roman Urdu | ruhsold | clean | 4 | - | 1 | 0 | 0 | 1 |
| train | Roman Urdu | ruhsold | hate | 2 | 0 | 2 | - | 0 | 2 |
| train | Roman Urdu | ruhsold | offensive | 3 | 0 | - | 0 | 0 | 0 |
| train | Urdu | mobandus | clean | 60 | - | 7 | 0 | 0 | 7 |
| train | Urdu | mobandus | hate | 809 | 291 | 493 | - | 12 | 796 |
| train | Urdu | mobandus | offensive | 122 | 8 | - | 6 | 4 | 18 |
| validation | Roman Urdu | rou_audiotox | clean | 1 | - | 0 | 0 | 0 | 0 |
| validation | Roman Urdu | ruhsold | clean | 2 | - | 2 | 0 | 0 | 2 |
| validation | Roman Urdu | ruhsold | hate | 2 | 0 | 2 | - | 0 | 2 |
| validation | Roman Urdu | ruhsold | offensive | 2 | 0 | - | 0 | 1 | 1 |
| validation | Urdu | mobandus | clean | 22 | - | 3 | 0 | 0 | 3 |
| validation | Urdu | mobandus | hate | 280 | 94 | 168 | - | 7 | 269 |
| validation | Urdu | mobandus | offensive | 38 | 1 | - | 3 | 1 | 5 |

Total changes: **824 train and 282 validation** (1,106 of 1,357). `urdu_abusive` and `hs_ru_20` have no rows in scope.

## Class totals before and after

| Script | Label | train v3 | train after | validation v3 | validation after |
|---|---|---|---|---|---|
| Roman Urdu | clean | 4636 | 4635 | 1550 | 1548 |
| Roman Urdu | offensive | 2772 | 2775 | 926 | 929 |
| Roman Urdu | hate | 668 | 666 | 223 | 221 |
| Roman Urdu | threat | 1314 | 1314 | 438 | 439 |
| Urdu | clean | 1138 | 1430 | 397 | 489 |
| Urdu | offensive | 2739 | 3221 | 920 | 1086 |
| Urdu | hate | 1877 | 1087 | 641 | 375 |
| Urdu | threat | 0 | 16 | 0 | 8 |

## What to know before approving

- **42% of Urdu hate rows leave hate** in both train (796 of 1,877) and validation (269 of 641).
- The remaining 1,087 Urdu hate training rows were not all judged. The D66 sample suggests many of them still do not match
  the guideline's hate (for example, other political targets and rows with no attack).
- **Urdu threat appears for the first time** (16 train, 8 validation). The rule does not mention threats; these follow from
  precedence. Eight validation rows are too few to measure Urdu threat recall or to set an Urdu threat threshold.
- Judgement calls that were decided one way and may be decided otherwise: "liberal aunties", "so-called liberals",
  "candle mafia" or "liberal brigade" alone were counted as offensive; calls to jail, punish or ban them were not handled
  uniformly (mostly offensive, one hate); gloating idioms such as a "slap in the face" were mostly counted as offensive.

## Proposed v4 (not built)

1. **Spot check first.** `data/review/d67/spot_check.csv` (git-ignored) has 65 changed rows, seed 42, over-sampling the
   rarer change types. Fill `your_label`. If agreement is poor for a change type, the rule or that type is re-judged.
2. **Overrides without text.** `manifests/v4/label_overrides.csv`: SHA-256 of the row key, split, old label, new label. It
   can be committed to the public repository because it holds no sentence.
3. **Builder.** `ml/src/build_dataset_v4.py` reads only v3 `train.csv` and `validation.csv`, applies the overrides and
   writes `data/processed/v4/`. Same rows, same split membership, only labels differ. It checks the change counts above.
4. **v3 is not modified.** v3 data, results and reports stay as they are.
5. **Retrain on v4.** TF-IDF first, then the transformers. v4 validation scores are not comparable with v3 scores, because
   the labels changed; v3 and v4 models can only be compared by scoring both on v4 validation.
6. **Hold v3b.** Notebooks 08 and 09 have not been run. Running them on v3 would spend GPU time on labels that are about to
   change; a v4 bundle would replace the v3b one.

## Decisions for the user

1. **Validation relabelling.** D06 and the error-review request said validation rows are never relabelled. Applying this
   rule to validation changes that for v4 only. It needs an explicit yes, which will be logged.
2. **Threats:** keep the 16 + 8 rows as threat (precedence), or leave them as offensive in v4.
3. **Test split (can wait until the test run).** v4 has no test file and the v3 test split keeps the old definition, so
   Urdu hate scores on it would not match a v4 model. Options: leave it and report the mismatch; drop rows that mention
   liberals by a script that prints counts only; or have the user judge those rows once after the model is frozen. The last
   two touch the test split, which is currently forbidden.
