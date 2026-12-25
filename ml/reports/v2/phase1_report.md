# Phase 1: counts and source audit

Run: 2026-12-13 22:02 (local time). Command: `python ml/src/phase1_counts.py`. All numbers are measured by that run.

## Raw counts (also in `ml/manifests/v2/raw_counts.csv`)
| source | raw_label | rows | unique_sentences |
|---|---|---|---|
| ruhsold_task2_train | 3 | 604 | 602 |
| ruhsold_task2_train | 1 | 3851 | 3850 |
| ruhsold_task2_train | 0 | 1729 | 1726 |
| ruhsold_task2_train | 2 | 563 | 563 |
| ruhsold_task2_train | 4 | 462 | 461 |
| urdu_mobandus | o | 4566 | 4494 |
| urdu_mobandus | h | 3304 | 3220 |
| urdu_mobandus | n | 991 | 934 |
| urdu_mobandus | (blank) | 144 | 144 |
| urdu_abusive | True | 1109 | 1107 |
| urdu_abusive | False | 1062 | 1061 |
| hs_ru_20_sheet1 | H | 3575 | 3575 |
| hs_ru_20_sheet1 | N | 1425 | 1425 |
| hs_ru_20_sheet2 | O | 2690 | 2690 |
| hs_ru_20_sheet2 | H | 880 | 880 |
| rou_audiotox | threatening | 2500 | 2156 |
| rou_audiotox | neutral | 2500 | 2480 |
| rou_audiotox | antinational | 2500 | 2484 |
| rou_audiotox | abusive | 2500 | 2472 |
| rou_audiotox | (blank) | 1 | 1 |

## Hugging Face sources
| Source | Decision | Why |
|---|---|---|
| community-datasets/roman_urdu_hate_speech | Not counted again | RUHSOLD; overlap below |
| community-datasets/roman_urdu | Excluded, not downloaded | Card: sentiment labels (Positive, Negative, Neutral); licence unknown |
| midrees2806/RomanUrdu_Dataset | Excluded | No card; one `text` column, 3,380 rows of university question-and-answer prompts, no labels (checked 2026-12-13) |
| syedmuhammadwaqas/roman-urdu-toxic-model | Excluded as data | A model repository; no data files |

RUHSOLD on Hugging Face (fine-grained) against local `task_2_train.tsv`:

| hf_split | rows | unique | also_in_local_task_2_train | not_in_local |
|---|---|---|---|---|
| train | 7208 | 7200 | 7200 | 0 |
| validation | 7208 | 7200 | 7200 | 0 |
| test | 2002 | 1999 | 9 | 1990 |

## Overlap between local sources (unique normalised sentences)
| source_a | source_b | shared |
|---|---|---|
| ruhsold_task2_train | hs_ru_20_sheet1 | 34 |
| ruhsold_task2_train | hs_ru_20_sheet2 | 35 |
| ruhsold_task2_train | rou_audiotox | 2 |
| urdu_mobandus | urdu_abusive | 1107 |
| hs_ru_20_sheet1 | hs_ru_20_sheet2 | 3561 |
| hs_ru_20_sheet1 | rou_audiotox | 2 |
| hs_ru_20_sheet2 | rou_audiotox | 2 |

## Threat sentences
| step | count |
|---|---|
| threatening rows | 2500 |
| unique normalised sentences | 2156 |
| minus: same sentence under another label | 0 |
|   of which another RoU-AudioTox label | 0 |
| minus: fewer than 3 words | 0 |
| surviving unique threat sentences | 2156 |

The total is **at or above the minimum of 300**.
Distinct after grouping near-identical sentences (character 3-5-gram cosine): 2152 at 0.9, 2124 at 0.8.

## Test holdout
3,161 of 31,606 unique labelled sentences (10%, seed 42, by first source and raw label) are reserved for test in
`ml/data/processed/v2/test_holdout.csv`. Phase 5 must keep them in test. No sampled sentence comes from it.

Strata are `first source / raw label`: each sentence is counted once, under the first source that has it, in the order
RUHSOLD, mobandus, Urdu Abusive, HS-RU-20 sheet 1, HS-RU-20 sheet 2, RoU-AudioTox. So most sheet 2 sentences are
counted under sheet 1, and many Urdu Abusive sentences under mobandus. Strata with fewer than 10 sentences are pooled as `rare`.

| stratum | sentences | in_test |
|---|---|---|
| hs_ru_20_sheet1 / H | 3541 | 354 |
| hs_ru_20_sheet1 / N | 1425 | 143 |
| rare | 8 | 1 |
| rou_audiotox / abusive | 2470 | 247 |
| rou_audiotox / antinational | 2482 | 248 |
| rou_audiotox / neutral | 2480 | 248 |
| rou_audiotox / threatening | 2156 | 216 |
| ruhsold_task2_train / 0 | 1726 | 173 |
| ruhsold_task2_train / 1 | 3850 | 385 |
| ruhsold_task2_train / 2 | 563 | 56 |
| ruhsold_task2_train / 3 | 602 | 60 |
| ruhsold_task2_train / 4 | 460 | 46 |
| urdu_abusive / False | 1061 | 106 |
| urdu_abusive / True | 140 | 14 |
| urdu_mobandus / h | 3215 | 322 |
| urdu_mobandus / n | 933 | 93 |
| urdu_mobandus / o | 4494 | 449 |

## Audit sample
The sample is drawn from **all non-test rows**, because the train and validation split is not defined until Phase 5.

`ml/data/processed/v2/audit_sample.csv` (git-ignored, 900 rows, up to 50 per source and raw label).

| source | raw_label | sampled |
|---|---|---|
| ruhsold_task2_train | 1 | 50 |
| ruhsold_task2_train | 0 | 50 |
| ruhsold_task2_train | 4 | 50 |
| ruhsold_task2_train | 3 | 50 |
| ruhsold_task2_train | 2 | 50 |
| urdu_mobandus | o | 50 |
| urdu_mobandus | h | 50 |
| urdu_mobandus | n | 50 |
| urdu_abusive | True | 50 |
| urdu_abusive | False | 50 |
| hs_ru_20_sheet1 | H | 50 |
| hs_ru_20_sheet1 | N | 50 |
| hs_ru_20_sheet2 | O | 50 |
| hs_ru_20_sheet2 | H | 50 |
| rou_audiotox | threatening | 50 |
| rou_audiotox | neutral | 50 |
| rou_audiotox | antinational | 50 |
| rou_audiotox | abusive | 50 |

## HS-RU-20 sheet 2 audit item (P3)
`ml/data/review/hs_sheet2_review.csv` (key in `ml/data/processed/v2/keys/`): 100 sentences from the sample above (sheet 2 labels: {'H': 50, 'O': 50}),
shuffled and without labels. After the guideline is approved, two reviewers label them; the agreement rate with sheet 2
is reported per reviewer and per label, with the agreement between reviewers. Reviewers should not open the key file
or the labelled audit sample first. No review has been done yet.

## Lexicon preview (for the Phase 2 decision)
Terms from `Hate_Words_RomanUrdu_Lower.txt` line 541 onward and `lexicon.csv`: 276 as written, 226 without lines 731 to the end,
which are everyday words such as `ki`, `hai`, `ko`, `nahi`. Share of **clean-labelled** sentences with a whole-word match, which the rule would relabel as hate:

| source | clean_label | sentences | match_as_written | match_without_lines_731_on |
|---|---|---|---|---|
| ruhsold_task2_train | 1 | 3465 | 95.8% | 14.9% |
| urdu_mobandus | n | 841 | 62.7% | 62.4% |
| urdu_abusive | False | 955 | 0.8% | 0.8% |
| hs_ru_20_sheet1 | N | 1282 | 90.0% | 6.0% |
| rou_audiotox | neutral | 2232 | 83.3% | 2.1% |
