# v3 data preparation

Run: 2026-12-15 22:07 (local time). Command: `python ml/src/build_dataset_v3.py`. No model was trained.
Mapping: `ml/manifests/v3/label_mapping.md` (approved, D61). Everything below is **measured** by this run.
The v2 files were not read or changed. The v3 test split was written and counted only; its rows were not printed or used for any choice.

## Label quality (D50, D61)
Labels are single-annotator: the source datasets' own labels, mapped by the approved rules. No agreement figure exists.
Urdu-script labels were not audited. The mobandus `h` label is treated as hate under D61 (option A); no definition of `h` is
published, so some `h` rows may be opinions rather than attacks on a group. The 34 threat overrides come from the
user's review (D51, D52). **No Urdu-script sentence is labelled threat.**

## Splits
Sizes: train 15,144, validation 5,095, test 5,096 (59.8% / 20.1% / 20.1%); 141 train rows were removed as
near-copies of test rows (D27) before these sizes. One row per normalised sentence, seed 42, stratified by script, source and class.
Script is read from the text (Arabic-script letters outnumber Latin letters = Urdu); 17 kept rows have a script different from their source's usual one.

### Per class
| class | train | validation | test | total |
|---|---|---|---|---|
| clean | 5774 | 1947 | 1946 | 9667 |
| offensive | 5511 | 1846 | 1848 | 9205 |
| hate | 2545 | 864 | 864 | 4273 |
| threat | 1314 | 438 | 438 | 2190 |
| all | 15144 | 5095 | 5096 | 25335 |

### Per script
| script | train | validation | test | total |
|---|---|---|---|---|
| Roman Urdu | 9390 | 3137 | 3137 | 15664 |
| Urdu | 5754 | 1958 | 1959 | 9671 |
| all | 15144 | 5095 | 5096 | 25335 |

### Per source
A sentence found in several sources is counted under the first of: ruhsold_task2_train, hs_ru_20_sheet1, rou_audiotox, urdu_mobandus, urdu_abusive.

| source | train | validation | test | total |
|---|---|---|---|---|
| ruhsold_task2_train | 4277 | 1428 | 1428 | 7133 |
| hs_ru_20_sheet1 | 855 | 285 | 285 | 1425 |
| rou_audiotox | 4248 | 1420 | 1421 | 7089 |
| urdu_mobandus | 5046 | 1722 | 1722 | 8490 |
| urdu_abusive | 718 | 240 | 240 | 1198 |

### Per script and class
| script | class | train | validation | test | total |
|---|---|---|---|---|---|
| Roman Urdu | clean | 4636 | 1550 | 1549 | 7735 |
| Roman Urdu | offensive | 2772 | 926 | 927 | 4625 |
| Roman Urdu | hate | 668 | 223 | 223 | 1114 |
| Roman Urdu | threat | 1314 | 438 | 438 | 2190 |
| Urdu | clean | 1138 | 397 | 397 | 1932 |
| Urdu | offensive | 2739 | 920 | 921 | 4580 |
| Urdu | hate | 1877 | 641 | 641 | 3159 |

Class shares within each script (all splits together):

| script | clean | offensive | hate | threat |
|---|---|---|---|---|
| Roman Urdu | 49.4% | 29.5% | 7.1% | 14.0% |
| Urdu | 20.0% | 47.4% | 32.7% | 0.0% |

### Per source and class
| source | class | train | validation | test | total |
|---|---|---|---|---|---|
| ruhsold_task2_train | clean | 2301 | 768 | 768 | 3837 |
| ruhsold_task2_train | offensive | 1289 | 431 | 431 | 2151 |
| ruhsold_task2_train | hate | 667 | 222 | 222 | 1111 |
| ruhsold_task2_train | threat | 20 | 7 | 7 | 34 |
| hs_ru_20_sheet1 | clean | 855 | 285 | 285 | 1425 |
| rou_audiotox | clean | 1477 | 496 | 496 | 2469 |
| rou_audiotox | offensive | 1477 | 493 | 494 | 2464 |
| rou_audiotox | threat | 1294 | 431 | 431 | 2156 |
| urdu_mobandus | clean | 506 | 186 | 185 | 877 |
| urdu_mobandus | offensive | 2662 | 894 | 895 | 4451 |
| urdu_mobandus | hate | 1878 | 642 | 642 | 3162 |
| urdu_abusive | clean | 635 | 212 | 212 | 1059 |
| urdu_abusive | offensive | 83 | 28 | 28 | 139 |

### Threat override (D51, D52, D61)
31 sentences marked yes in the D51 review and 3 agreement items confirmed under D52 are threat (2 D51 answers of no stay hate).
Under D61 they are split like any other row.

| split | override sentences (hate to threat) |
|---|---|
| train | 20 |
| validation | 7 |
| test | 7 |

## Known risks
- **Script and class are tangled.** Urdu-script rows are mostly offensive or hate and have no threat; Roman Urdu has most of the clean and all of the threat rows. A model can learn "Urdu script means abusive". Every evaluation reports per script.
- **Offensive or abusive rows labelled threat.** 20 of the 31 D51 yes rows have notes that name no threat (D51 risk). With D61 some of them can now be in validation and test.
- **Threats the word screen missed**, in RUHSOLD and in both Urdu sources, are still labelled as the source says.
- **Source and class are confounded**, as in v2: threat is RoU-AudioTox apart from the 34 override rows; hate is RUHSOLD and mobandus.
- **Licences:** accepted by the user for private, non-published use (D60).

## Removals, by source
| step | ruhsold_task2_train | hs_ru_20_sheet1 | rou_audiotox | urdu_mobandus | urdu_abusive | total |
|---|---|---|---|---|---|---|
| mapped rows | 7209 | 1425 | 7500 | 8861 | 2137 | 27132 |
| removed: empty after normalisation | 0 | 0 | 0 | 0 | 1 | 1 |
| removed: exact duplicate | 7 | 0 | 393 | 5 | 935 | 1340 |
| removed: normalised duplicate (same class) | 1 | 0 | 0 | 208 | 0 | 209 |
| removed: label conflict (all copies) | 1 | 0 | 1 | 12 | 0 | 14 |
| removed: fewer than 3 words | 61 | 0 | 2 | 26 | 3 | 92 |
| sentences kept | 7139 | 1425 | 7104 | 8610 | 1198 | 25476 |

- Label conflicts are removed, not resolved by precedence (D25). Sentences under 3 words are ambiguous (D21).
- Unique threat sentences kept before near-duplicate removal: 2,190 (minimum 300).

### Cross-source rules between the Urdu sources
| cross-source rule (D61) | count |
|---|---|
| Urdu Abusive True rows dropped because mobandus has the same sentence as h (kept as hate) | 34 |
| mobandus blank rows whose sentence Urdu Abusive labels True (kept as offensive from the Urdu Abusive row) | 140 |
| sentences removed as label conflicts (all sources) | 7 |
|   of which in both Urdu sources | 0 |

## Excluded sources and labels (not in any split)
| source | raw_label | rows | unique_sentences | reason |
|---|---|---|---|---|
| urdu_mobandus | (blank) | 144 | 144 | blank label (D09), unless Urdu Abusive labels it True (D61) |
| hs_ru_20_sheet1 | H | 3575 | 3575 | hostile (H) rows unaudited (P3) |
| rou_audiotox | antinational | 2500 | 2484 | antinational pending audit; blank label |
| rou_audiotox | (blank) | 1 | 1 | antinational pending audit; blank label |

`Urdu_Comments_Dataset.xlsx` is a sentiment dataset and is not used (D61). Roman-Urdu-Toxic-Corpus stays an external test only (D28, D35).

## Ambiguous test slice
`test_ambiguous.csv`: 99 sentences (7 label conflicts, 92 under 3 words). In no split.

## Leakage and near-duplicates
Exact key overlap: train / validation: 0, train / test: 0, validation / test: 0 (asserted zero). Every class, source and script is in every split (asserted).

Near-duplicates (character 3-5-gram TF-IDF cosine > 0.9). The removed train rows are already excluded from the counts above.

| comparison | count (cosine > 0.9) | action |
|---|---|---|
| train rows near a test row | 141 | removed from train (D27) |
| train rows still near a test row | 0 | check |
| validation rows near a train row | 81 | kept, reported (1.6% of validation) |
| train rows near a validation row | 93 | kept, reported (0.6% of train) |
| validation rows near a test row | 50 | kept, reported |

Validation rows near a train row, by script:

| script | validation_rows | near_a_train_row | rate |
|---|---|---|---|
| Roman Urdu | 3137 | 18 | 0.6% |
| Urdu | 1958 | 63 | 3.2% |

## Not done yet
- Overlap with Roman-Urdu-Toxic-Corpus is not removed from training (D28).
- Lexicon matches are review flags only (P4) and are not part of this build.
- No model was trained on v3 and no v3 score exists.
