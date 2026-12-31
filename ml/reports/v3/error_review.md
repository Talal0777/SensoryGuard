# v3 error review: mBERT on validation (no data changed; test split not read)

Run: 2026-12-18 02:53. Command: `python ml/src/error_review_v3.py`.
Model: mBERT v3 (seed 43), thresholded. The v3b retrain (D65) has no results yet, so these errors are from v3.

**Who judged.** Causes for ER001-ER010 were approved by the user. ER011-ER100 and the Urdu hate label check were judged by
the assistant and **not checked by the user** (D66). One annotator, no agreement measure. Read the cause counts as
indications. Counts that need no judgement are marked "exact".

## All validation errors (exact)
680 of 5095 (13%) rows are wrong.

| script | source | rows | clean flagged harmful | harmful passed as clean | wrong harmful class | all errors |
|---|---|---|---|---|---|---|
| Roman Urdu | hs_ru_20_sheet1 | 285 | 18 of 285 (6%) | 0 of 0 | 0 | 18 |
| Roman Urdu | rou_audiotox | 1420 | 27 of 496 (5%) | 67 of 924 (7%) | 50 | 144 |
| Roman Urdu | ruhsold_task2_train | 1428 | 64 of 768 (8%) | 116 of 660 (18%) | 94 | 274 |
| Roman Urdu | urdu_mobandus | 4 | 0 of 1 (0%) | 0 of 3 (0%) | 0 | 0 |
| Urdu | urdu_abusive | 240 | 10 of 212 (5%) | 0 of 28 (0%) | 0 | 10 |
| Urdu | urdu_mobandus | 1718 | 70 of 185 (38%) | 26 of 1533 (2%) | 138 | 234 |

Confusions between harmful classes (not in the review sheet, which covers harmful against clean only):

| script | true | predicted | rows |
|---|---|---|---|
| Roman Urdu | hate | offensive | 40 |
| Roman Urdu | hate | threat | 1 |
| Roman Urdu | offensive | hate | 53 |
| Roman Urdu | offensive | threat | 32 |
| Roman Urdu | threat | hate | 5 |
| Roman Urdu | threat | offensive | 13 |
| Urdu | hate | offensive | 84 |
| Urdu | offensive | hate | 54 |

## Causes: the 100 reviewed rows
| error | script | source | model error | label noise | ambiguous | non-Urdu text | reviewed |
|---|---|---|---|---|---|---|---|
| harmful passed as clean | Roman Urdu | rou_audiotox | 5 | 2 | 1 | 0 | 8 |
| harmful passed as clean | Roman Urdu | ruhsold_task2_train | 20 | 3 | 14 | 0 | 37 |
| harmful passed as clean | Urdu | urdu_mobandus | 1 | 4 | 0 | 0 | 5 |
| clean flagged harmful | Roman Urdu | hs_ru_20_sheet1 | 1 | 0 | 0 | 0 | 1 |
| clean flagged harmful | Roman Urdu | rou_audiotox | 5 | 0 | 0 | 0 | 5 |
| clean flagged harmful | Roman Urdu | ruhsold_task2_train | 7 | 1 | 4 | 0 | 12 |
| clean flagged harmful | Urdu | urdu_abusive | 4 | 0 | 0 | 0 | 4 |
| clean flagged harmful | Urdu | urdu_mobandus | 19 | 0 | 4 | 5 | 28 |
| **all** |  |  | 62 | 10 | 23 | 5 | 100 |

The 100 rows are not a plain random sample: Urdu clean false positives and Roman Urdu hate false negatives were
over-sampled (D36). The table below corrects for that and scales to all harmful-vs-clean errors. It rests on small groups,
so a figure can easily be off by a quarter of its row or more.

| error | script | errors in validation | model error (estimate) | label noise (estimate) | ambiguous (estimate) | non-Urdu text (estimate) |
|---|---|---|---|---|---|---|
| clean flagged harmful | Roman Urdu | 109 | 79 | 6 | 24 | 0 |
| clean flagged harmful | Urdu | 80 | 58 | 0 | 10 | 12 |
| harmful passed as clean | Roman Urdu | 183 | 107 | 31 | 45 | 0 |
| harmful passed as clean | Urdu | 26 | 5 | 21 | 0 | 0 |

## Data gaps

### Clean Urdu (exact)
Training rows per class:

| script | source | clean | offensive | hate | threat |
|---|---|---|---|---|---|
| Roman Urdu | hs_ru_20_sheet1 | 855 | 0 | 0 | 0 |
| Roman Urdu | rou_audiotox | 1477 | 1477 | 0 | 1294 |
| Roman Urdu | ruhsold_task2_train | 2301 | 1289 | 667 | 20 |
| Roman Urdu | urdu_mobandus | 3 | 6 | 1 | 0 |
| Urdu | urdu_abusive | 635 | 83 | 0 | 0 |
| Urdu | urdu_mobandus | 503 | 2656 | 1877 | 0 |

Clean validation rows that the model flags:

| clean rows | flagged harmful | of which flagged hate |
|---|---|---|
| Roman Urdu, all sources | 109 of 1550 (7%) | 22 of 1550 (1%) |
| Urdu, urdu_abusive | 10 of 212 (5%) | 0 of 212 (0%) |
| Urdu, urdu_mobandus | 70 of 185 (38%) | 48 of 185 (26%) |

### Urdu hate: what the source's `h` label contains
60 of the 1,877 Urdu hate training rows (all from final_combined_mobandus), drawn at random
(seed 42) and read against `docs/label_guideline_v2.md`. Judgement by the assistant.

| what the sentence does | rows | share |
|---|---|---|
| attacks a religion, sect, gender or other group: matches the guideline's hate | 13 | 22% |
| attacks or mocks "liberals" or "liberal women": the guideline does not list this as a group | 19 | 32% |
| opinion, reply, or condemning/quoting abuse: reads as clean | 19 | 32% |
| insults a person, with no claim about a group: reads as offensive | 8 | 13% |
| conditional threat: reads as threat | 1 | 2% |

### Hate by script (exact)
| script | train hate rows | from | hate recall | hate precision | hate passed as clean | hate called offensive |
|---|---|---|---|---|---|---|
| Roman Urdu | 668 | ruhsold_task2_train 667, urdu_mobandus 1 | 146 of 223 (65%) | 146 of 226 (65%) | 36 | 40 |
| Urdu | 1877 | urdu_mobandus 1877 | 541 of 641 (84%) | 541 of 643 (84%) | 16 | 84 |

### Non-Urdu text in the Urdu-script rows (exact, lower bound)
Flag: a Pashto or Sindhi letter. Punjabi, Persian and Arabic are not caught.

| split | flagged Urdu-script rows |
|---|---|
| train | 36 of 5754 (1%) |
| validation | 7 of 1958 (0%) |

Validation error rate on flagged rows: 3 of 7 (43%); on the other Urdu-script rows: 241 of 1951 (12%).

### One nickname in final_combined_mobandus (exact)
- 566 of 2662 (21%) of its offensive training rows contain one nickname.
- Of the 653 training rows with it, 566 of 653 (87%) are offensive.
- Validation: 16 of 19 (84%) clean rows with it are flagged; they are
  16 of 80 (20%) of all Urdu clean false positives.
- 200 of 225 (89%) validation rows with it are predicted correctly, so it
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
