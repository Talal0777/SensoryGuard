# v2 data preparation (Phase 4)

Run: 2026-12-15 02:31 (local time). Command: `python ml/src/build_dataset.py`. No model was trained.

## Label quality (D50)
**v2 labels are single-annotator.** The two-reviewer agreement check was skipped by the user's decision, so there is
**no inter-annotator agreement figure** for v2. The labels in this build are the source datasets' own labels, mapped by
the rules in `ml/manifests/v2/label_mapping.md`, with one exception: the user reviewed 33 RUHSOLD threat
candidates alone (D51), and confirmed 3 agreement items as threat (D52). No other sentence was re-annotated under label guideline v2 and no source group was audited.

## Published figures (from the sources, not measured here)
| Source | Published figure | Where recorded |
|---|---|---|
| RUHSOLD (Rizwan et al., EMNLP 2020) | 10,012 tweets: abusive/offensive 2,402, normal 5,349, religious hate 782, sexism 839, profane 640. These cover all splits; this build uses the train file only | project kickoff plan; not re-checked for this run |
| RoU-AudioTox (IEEE DataPort) | about 10,000 clips, four labels | project kickoff plan; not re-checked for this run |
| HS-RU-20 | not recorded | - |

Everything below is **measured** by the run above.

## Splits
Sizes: train 12,516, validation 1,567, test 1,569 (80.0% / 10.0% / 10.0%). One row per normalised sentence.
Test is exactly the holdout sentences that survive the steps below. Validation is stratified by source and by the class
before the D51 override, seed 42, so the override changes labels and moves no sentence between splits.

### Per class
| class | train | validation | test | total |
|---|---|---|---|---|
| clean | 6185 | 774 | 775 | 7734 |
| offensive | 3692 | 462 | 463 | 4617 |
| hate | 882 | 115 | 115 | 1112 |
| threat | 1757 | 216 | 216 | 2189 |
| all | 12516 | 1567 | 1569 | 15652 |

### Per source and class
A sentence found in several sources is counted under the first of: ruhsold_task2_train, hs_ru_20_sheet1, rou_audiotox.

| source | class | train | validation | test | total |
|---|---|---|---|---|---|
| ruhsold_task2_train | clean | 3069 | 384 | 384 | 3837 |
| ruhsold_task2_train | offensive | 1723 | 215 | 216 | 2154 |
| ruhsold_task2_train | hate | 882 | 115 | 115 | 1112 |
| ruhsold_task2_train | threat | 34 | 0 | 0 | 34 |
| hs_ru_20_sheet1 | clean | 1140 | 142 | 143 | 1425 |
| rou_audiotox | clean | 1976 | 248 | 248 | 2472 |
| rou_audiotox | offensive | 1969 | 247 | 247 | 2463 |
| rou_audiotox | threat | 1723 | 216 | 216 | 2155 |

### Threat override (D51)
31 sentences the user marked yes in `ml/data/review/audit/threat_candidates.csv` are threat; 2 marked no stay hate.
A further 3 agreement items the user confirmed as threat are added under D52 (AG043, AG050, AG057).

| split | moved from hate to threat |
|---|---|
| train | 34 |
| validation | 0 |
| test | 0 |

## Known risks
- **Offensive or abusive rows labelled threat.** 20 of the 31 yes rows have notes that name no threat
  (offensive language, harassment, abuse or hate): TC001, TC002, TC003, TC004, TC006, TC007, TC008, TC009, TC011, TC012, TC013, TC017, TC018, TC023, TC024, TC027, TC028, TC031, TC032, TC033.
  The labels are kept as given. They put non-threat sentences in the threat class and are expected to lower threat precision.
- **RUHSOLD threats only in train.** The candidates came from a word screen of RUHSOLD hate train items. Unflagged train
  items, and all validation and test items, were not reviewed: a RUHSOLD threat there is still labelled hate or offensive.
  No RUHSOLD threat is in validation or test, so threat performance is measured on RoU-AudioTox only.
- **Threats the word screen missed.** AG043, AG050 and AG057 were not in the D51 candidate set. You confirmed them as threat (D52), so they are labelled threat. The word screen therefore missed threats; others may be in RUHSOLD hate or sexism that was not reviewed.
- **Source and class are confounded.** Threat is RoU-AudioTox apart from the 34 override rows; hate is RUHSOLD only.

## Removals, by source
| step | ruhsold_task2_train | hs_ru_20_sheet1 | rou_audiotox | total |
|---|---|---|---|---|
| mapped rows | 7209 | 1425 | 7500 | 16134 |
| removed: empty after normalisation | 0 | 0 | 0 | 0 |
| removed: exact duplicate | 7 | 0 | 393 | 400 |
| removed: normalised duplicate | 1 | 0 | 0 | 1 |
| removed: label conflict (all copies) | 1 | 0 | 1 | 2 |
| removed: fewer than 3 words | 61 | 0 | 2 | 63 |
| sentences kept | 7139 | 1425 | 7104 | 15668 |

- Label conflicts are removed, not resolved by precedence (D25). Sentences affected: 1. Under precedence they would have been: hate 1.
- Sentences under 3 words are ambiguous (D21). Self-harm statements (D43) are **not** filtered: no rule or labels identify them.
- Unique threat sentences kept before near-duplicate removal: 2,190 (minimum 300).
- 0 sentences kept as clean are also marked hostile (H) in the excluded HS-RU-20 rows.

## Excluded sources and labels (not in any split)
| source | raw_label | rows | unique_sentences | reason |
|---|---|---|---|---|
| urdu_mobandus | o | 4566 | 4494 | blocked for training, no licence (D39) |
| urdu_mobandus | h | 3304 | 3220 | blocked for training, no licence (D39) |
| urdu_mobandus | n | 991 | 934 | blocked for training, no licence (D39) |
| urdu_mobandus | (blank) | 144 | 144 | blocked for training, no licence (D39) |
| urdu_abusive | True | 1109 | 1107 | licence not decided |
| urdu_abusive | False | 1062 | 1061 | licence not decided |
| hs_ru_20_sheet1 | H | 3575 | 3575 | hostile (H) rows unaudited (P3) |
| hs_ru_20_sheet2 | O | 2690 | 2690 | not used |
| hs_ru_20_sheet2 | H | 880 | 880 | not used |
| rou_audiotox | antinational | 2500 | 2484 | antinational pending audit; blank label |
| rou_audiotox | (blank) | 1 | 1 | antinational pending audit; blank label |

## Urdu Abusive, reported separately (excluded until the licence is decided)
| Urdu Abusive | count |
|---|---|
| rows | 2171 |
|   labelled True (offensive) | 1109 |
|   labelled False (clean) | 1062 |
| unique normalised sentences | 2168 |
| of which also in the build through another source | 0 |

## Test holdout
| holdout | sentences |
|---|---|
| sentences in test_holdout.csv | 3161 |
| in the test split | 1569 |
| not used: only in excluded sources or labels | 1587 |
| not used: label conflict | 0 |
| not used: fewer than 3 words | 5 |
| ambiguous test slice (test_ambiguous.csv, D21) | 64 |

`test_holdout.csv` was drawn from all labelled sources, so its excluded-source sentences have no usable label and are in no split.

## Leakage checks
Exact key overlap: train / validation: 0, train / test: 0, validation / test: 0 (asserted zero).

Near-duplicates (character 3-5-gram TF-IDF cosine):

| comparison | count (cosine > 0.9) | action |
|---|---|---|
| train rows near a test row | 16 | removed from train (D27) |
| train rows still near a test row | 0 | check |
| train rows near a validation row | 15 | kept, reported |
| validation rows near a test row | 2 | kept, reported |

The 16 removed train rows are already excluded from the counts above.
Override rows with a near-duplicate in validation: 0.

## Not done yet
- Overlap with Roman-Urdu-Toxic-Corpus is not removed from training (D28): the corpus is not in this build.
- Lexicon matches are review flags only (P4) and are not part of this build.
