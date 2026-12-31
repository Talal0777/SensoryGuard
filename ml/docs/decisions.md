# SensoryGuard ML v2: decision log

**Paths:** entries before D58 use the old `ml/` paths and script names. See D58 for the new ones.

All entries come from the v2 brief of 2026-12-13, unless marked otherwise.
A reason marked *(inferred)* is our reading of the brief, not a stated reason. Correct it if wrong.

## Scope and working rules

| ID | Date | Decision | Reason |
|---|---|---|---|
| D01 | 2026-12-13 | v2 is a four-class text classifier for Urdu and Roman Urdu: clean (0), offensive (1), hate (2), threat (3). | *(inferred)* v1's single "offensive" class mixed hate and threats. |
| D02 | 2026-12-13 | When a sentence fits several classes: threat > hate > offensive > clean. | *(inferred)* One label per sentence; the more serious class wins. |
| D03 | 2026-12-13 | Work only inside `ml/`. No git commands. No datasets copied into the repo. | Stated rule. |
| D04 | 2026-12-13 | Data lives in `data/raw/`, `data/external/`, `data/processed/`, all git-ignored. | Stated: data stays out of the repo. Exact location still open (see O1). |
| D05 | 2026-12-13 | Stop at every STOP point and wait for approval. | Stated rule. |
| D06 | 2026-12-13 | The test split is not used before Phase 8, and no validation or test sentence is relabelled to fit a model. | Stated rule. |
| D07 | 2026-12-13 | Report measured numbers only, with the command and date that produced them. | Stated rule. |

## Sources

| ID | Date | Decision | Reason |
|---|---|---|---|
| D08 | 2026-12-13 | RUHSOLD: use `task_2_train.tsv` only, never `task_2_validation.tsv`. | Stated: validation is a copy of train. To be verified in Phase 1. |
| D09 | 2026-12-13 | Urdu `final_combined_mobandus.xlsx`: use, dropping blank labels. | Stated instruction. |
| D10 | 2026-12-13 | Urdu Abusive: True = offensive, False = clean. | Stated mapping. |
| D11 | 2026-12-13 | HS-RU-20 sheet 1: N = clean, H = pending audit. Count sheet 2 as well. | *(inferred)* "Hostile" may not match one v2 class. |
| D12 | 2026-12-13 | RoU-AudioTox: neutral = clean, abusive = offensive, threatening = threat, antinational = pending audit. | *(inferred)* Antinational has no v2 class. |
| D13 | 2026-12-13 | `community-datasets/roman_urdu_hate_speech`: check overlap with the local RUHSOLD file and do not count it twice. | Stated: same data. |
| D14 | 2026-12-13 | `community-datasets/roman_urdu`: exclude. | Stated: sentiment labels, not toxicity. |
| D15 | 2026-12-13 | `midrees2806/RomanUrdu_Dataset`: use only if the labels are documented, otherwise exclude and record why. | Stated condition. |
| D16 | 2026-12-13 | `syedmuhammadwaqas/roman-urdu-toxic-model`: exclude as a data source. | Stated: a trained model, not a dataset. |
| D17 | 2026-12-13 | If fewer than 300 unique threat sentences survive cleaning, stop and report. | *(inferred)* Too few to train and evaluate the class. |
| D18 | 2026-12-13 | Audit sample: 50 sentences per source per label, from train and validation only. | Stated: never from test. See O2. |
| D19 | 2026-12-13 | Keep a pending source group (antinational, HS-RU-20 H) only if at least 80% of its sampled sentences fit the guideline. | Stated threshold. |

## Labelling and data

| ID | Date | Decision | Reason |
|---|---|---|---|
| D20 | 2026-12-13 | Guideline `ml/docs/label_guideline_v2.md`: one test per class, the precedence rule, 3 to 5 examples per class. Toxic reference: "any one of abuse, obscenity, threat, insult, identity hate" (Saeed et al., 2021). | Stated. |
| D21 | 2026-12-13 | Ambiguous = two reviewers disagree after applying the guideline, or two classes fit with no rule, or fewer than 3 words or unreadable. **Revised 2026-12-14:** ambiguous sentences are removed from training and kept in the test set as a separate slice (`ml/data/processed/v2/test_ambiguous.csv`, reported on its own). Label conflicts have no single label and are not scored. At inference, ambiguous or low-confidence input should abstain rather than trigger a blackout. | user decision in chat |
| D22 | 2026-12-13 | 100 audit sentences labelled blind by each reviewer; Cohen's kappa at least 0.7 before any full labelling. Below that, revise the guideline and repeat. | Stated target. |
| D23 | 2026-12-13 | Normalise: NFKC, lowercase, strip punctuation, collapse spaces. Keep the original text. | Stated. |
| D24 | 2026-12-13 | Any whole-word match against `Hate_Words_RomanUrdu_Lower.txt` (line 541 onward) or `lexicon.csv` becomes hate; matches saved to `ml/manifests/v2/hate_flagged.csv`. **Superseded by P4.** | Stated. See O3. |
| D25 | 2026-12-13 | Remove empty rows, exact duplicates and cross-source conflicts (all copies); log each count. | Stated. |
| D26 | 2026-12-13 | Pool approved sources, group by normalised sentence, stratified 80/10/10 by class and source, seed 42, saved to `data/processed/v2/`. Zero exact overlap asserted. | Stated. |
| D27 | 2026-12-13 | Character n-gram cosine similarity above 0.9 between train and test: report and remove from train. | *(inferred)* Prevent leakage. |
| D28 | 2026-12-13 | Roman-Urdu-Toxic-Corpus is an external test only (clean vs non-clean), never used for training. Sentences also in it are removed from training. Saved to `data/external/rut/`, credited under CC-BY-4.0. | Stated. It has no hate or threat labels. |

## Training and evaluation

| ID | Date | Decision | Reason |
|---|---|---|---|
| D29 | 2026-12-13 | Baseline: TF-IDF (char_wb 2–5, min_df 2, sublinear_tf) with logistic regression, balanced class weights. | Stated. |
| D30 | 2026-12-13 | Transformers: `bert-base-multilingual-cased` and `xlm-roberta-base`; max_length 128, batch 32, weight decay 0.01, fp16. mBERT lr 2e-5; XLM-R lr 1e-5 with 10% warm-up. | Stated. |
| D31 | 2026-12-13 | Early stopping on validation macro F1: at most 6 epochs, patience 2, keep the best checkpoint. | Stated. |
| D32 | 2026-12-13 | Weighted cross-entropy for both transformers; the same imbalance choice for all models. | Stated. |
| D33 | 2026-12-13 | Seeds 42, 43, 44. Every seed is reported, including a collapsed one. Curves saved to `ml/reports/v2/training_logs/`. | Stated. |
| D34 | 2026-12-13 | Per-class thresholds chosen on validation only. Threat precision and recall reported together. | Stated. |
| D35 | 2026-12-13 | External test: PR-AUC and precision at the validation threshold, with the base rate beside every precision value. | Stated: base rates differ (about 18% in RUT, about 65% in the v1 pool). |
| D36 | 2026-12-13 | Error analysis of 50 false positives and 50 false negatives by hand; then one test run, saved to `ml/reports/v2/test_final.md`, with no changes afterwards. | Stated. |
| D37 | 2026-12-13 | Compare with v1 (TF-IDF and mBERT, binary, v1 settings) on the v2 validation split; state where the comparison is not like for like. | Stated: identical data for both versions. |
| D38 | 2026-12-13 | `docs/progress.md` stays "experimental" until the test run is complete; "validated" only if it is. | Stated. Outside `ml/`, so it is an exception to D03 in Phase 10. |

## Open points from Phase 0: proposals in use, no approval recorded

- **O1.** `data/` is `ml/data/`, excluded by `ml/.gitignore`.
- **O2.** The test portion (10%, seed 42) is set aside before sampling and stays in test in Phase 5.
- **O3.** A lexicon match never overrides threat, and matches are reviewed before they change a label.

## Phase 1 record

- 2026-12-13: raw inputs were copied into `ml/data/raw/` from the `roman_urdu_hate_speech-main` and `Urdu-Hate-Speech-Detection-main` folders in Downloads and from `D:\Datasets\SensoryGuard`.
- 2026-12-13: D08 verified: `task_2_train.tsv` and `task_2_validation.tsv` are byte-identical.
- 2026-12-13: D15 applied: `midrees2806/RomanUrdu_Dataset` excluded (no card, no labels).
- 2026-12-13: D17 checked: 2,156 unique threat sentences survive, above 300. All come from RoU-AudioTox.
- Measured counts: `ml/reports/v2/phase1_report.md`.

## Added 2026-12-13, requested in the Phase 1 review

| ID | Date | Decision | Reason |
|---|---|---|---|
| D39 | 2026-12-13 | The mobandus data (`final_combined_mobandus.xlsx`) has no licence and is **blocked for training** until this is resolved. It is still counted, sampled for audit and included in the test holdout. | No licence file in its repository. |
| D40 | 2026-12-13 | Guideline answer 1: a threat against a group is **threat** (precedence applies). | user approval in chat |
| D41 | 2026-12-13 | Guideline answer 2: a slur used as a personal insult is **offensive**. Rule check by user (`ml/data/review/slur_rule_check.csv`): all 20 candidates marked yes. Note: AG043, AG050 and AG057 are threats under precedence (D40), and AG019 targets a party or view (D42); they stay in the count as recorded by the user and are flagged for the report. | user review in chat |
| D42 | 2026-12-13 | Guideline answer 3: a group excludes political parties, governments, professions and fans. | user approval in chat |
| D43 | 2026-12-13 | Guideline answer 4: self-harm statements are **ambiguous** and removed from the dataset (adds a case to D21). The app has no self-harm class; that needs a separate decision before release. | user approval in chat |
| D44 | 2026-12-13 | HS-RU-20 audit item: 100 sheet 2 sentences (O and H) reviewed under the guideline, with the agreement rate reported. Sheet `ml/data/review/hs_sheet2_review.csv`. | Check sheet 2's labels before relying on them (P3). |
| D45 | 2026-12-13 | Phase 2 started, drafting only: `ml/docs/label_guideline_v2.md`. No sentence is labelled and no agreement check starts until the guideline is approved. | Stated in chat. |
| D46 | 2026-12-13 | Group-name rule: a group name alone is clean; with a demeaning, dehumanising or threatening claim it is hate; a religious or political opinion with no attack is clean. Threats against a group: see D40. | Stated in chat. |
| D47 | 2026-12-13 | Blind sheets are kept in `ml/data/review/`; their keys, and the AI screening labels, in `ml/data/processed/v2/keys/`. | Stated: reviewers must not see the keys. |
| D49 | 2026-12-13 | Reviewer B for the agreement check is the supervisor (name to be added). Before sheets are sent: confirm they read Roman Urdu and Urdu script, and have not seen source labels, keys or Phase 1 reports. | User statement in chat. |
| D48 | 2026-12-13 | Phase 3 sheets built: 100 non-test items (20 slur candidates picked by a slur word plus a second-person word, not verified; 17 per provisional class; 6 antinational and 6 HS-RU-20 sheet 1 H). The mapping used to stratify is provisional. Sheets in `ml/data/review/`, key in `ml/data/processed/v2/keys/agreement_key.csv`. Not sent to anyone. | Setup requested in chat. |
| D50 | 2026-12-13 | The agreement check is skipped. **v2 labels are single-annotator** and the report must say so; no agreement figure exists for v2. Supersedes D22 and the distribution step of D49. | User decision in chat. |
| D51 | 2026-12-14 | Threat precedence applies to RUHSOLD hate and sexism items: a sentence with a threat is threat, decided by human review under the guideline, not by source label. Candidates from a word screen (33 of 916 RUHSOLD hate train items) are in `ml/data/review/threat_candidates.csv`. User labels as recorded: 31 yes, 2 no, kept as given. Known risk: 20 of the yes rows have notes describing offensive or harassment with no threat (TC001, TC002, TC003, TC004, TC006, TC007, TC008, TC009, TC011, TC012, TC013, TC017, TC018, TC023, TC024, TC027, TC028, TC031, TC032, TC033). These will train the threat class on non-threat sentences and lower threat precision. The screen is not exhaustive: unflagged items were not reviewed. | user review in chat |
| D52 | 2026-12-14 | Three agreement-sheet items are threat, confirmed by the user: AG043, AG050, AG057 (D41 notes them as threats under precedence). They were not in the D51 candidate set. They move from hate to threat in train; no other sentence changes. | User confirmation in chat. |
| D53 | 2026-12-14 | The Roman-Urdu-Toxic-Corpus (`hafiz-hassaan-saeed/Roman-Urdu-Toxic-Corpus`, CC BY 4.0, 72,771 rows, binary Toxic) stays the external test only. It is not used for training or for choosing thresholds (D28). Downloaded to `ml/data/external/rut/`. Overlap with v2 train: 1 sentence; validation 0; test 0. The overlapping row is removed in `RUT_external_test.parquet` (72,770 rows); `RUT.parquet` is kept unchanged. | User decision in chat; removal recorded 2026-12-14.  Reporting rule (user choice, 2026-12-14): labels are not changed. Every external score is reported twice: on all 72,770 rows, and without the 37 rows whose normalised key carries conflicting labels (16 keys: 15 exact ties, 1 at 4 non-toxic to 1 toxic). The difference between the two is stated. **Correction 2026-12-14** (measured with `load_external` in `ml/src/phase8_validation.py`): the 16 keys are 14 one-to-one ties (28 rows), one 2-to-2 key and one key at 4 non-toxic to 1 toxic. The 37-row total is unchanged. 27 rows of the external test have no text left after normalising; they are kept and scored. |
| D54 | 2026-12-14 | External datasets in `ml/data/external/hf/`: `Coarse_Grained` and `Fine_Grained` (Parquet) have no source, licence or decision entry. They are not used by any script and must not be used until their origin and licence are logged. `midrees2806__RomanUrd_Dataset.csv` was excluded by D15 (no card, no labels) and stays on disk unread. | Recorded by assistant; origin to be confirmed by user. **Correction 2026-12-14:** `Fine_Grained` is read by `ml/src/phase1_counts.py` (`fetch_hf_ruhsold`, `community-datasets/roman_urdu_hate_speech`, D13). Only `Coarse_Grained` is unused. |
| D55 | 2026-12-14 | Thresholds (D34): one per class; prediction = class with the largest probability / threshold; chosen on validation by coordinate search on macro F1. The external test counts a sentence as harmful when that rule gives any non-clean class; PR-AUC uses 1 - p(clean). | Implementation choice by the assistant, not yet approved (`ml/src/v2_eval.py`). |
| D56 | 2026-12-14 | The model for the single test run is the transformer with the higher validation macro F1 (argmax); within a model, the best seed's checkpoint. All seeds are reported (D33). | Implementation choice by the assistant, not yet approved. |
| D57 | 2026-12-14 | Test files are packed separately (`make_colab_bundle.py --test`), only after transformer results exist and every row of the chosen model's error sheet has an `error_cause` (D36). The test notebook refuses a second run where its earlier report is still in the saved folder. | Implementation choice by the assistant. |
| D58 | 2026-12-15 | ml/ reorganised on 2026-12-15: folders grouped by purpose, scripts renamed, listed duplicates deleted. No logic changes. Full map under "D58: path map" at the end of this file. | User instruction in chat. |
| D59 | 2026-12-15 | The current mBERT and XLM-R models are kept. No longer training run before the test run; the six-epoch limit of D31 stands, although the best epoch was the sixth for both kept seeds. | User decision in chat. |
| D60 | 2026-12-15 | v3 starts: a pooled four-class dataset with Roman Urdu and Urdu script, split 60/20/20. The user accepts the licence risk of Urdu Abusive and final_combined_mobandus for private, non-published use in this project; this replaces the blocks in D39 and the open licence note for Urdu Abusive. The Roman-Urdu-Toxic-Corpus stays an external test only. The label mappings of the new sources are proposed in `ml/manifests/v3/label_mapping_proposed.md` and are **not approved yet**; nothing is built until they are. | User statement in chat. |
| D61 | 2026-12-15 | The v3 label mapping in ml/manifests/v3/label_mapping_proposed.md is approved as proposed. mobandus h = hate (option A, with the noise caveat that some h rows are opinions, not attacks); mobandus n = clean, o = offensive; the 139 blank mobandus rows that Urdu Abusive labels True = offensive; Urdu Abusive True = offensive, False = clean (D10); a sentence in both sources keeps one row; mobandus h with Urdu Abusive True = hate; any other disagreement and any within-source conflict is removed (D25). Urdu_Comments_Dataset.xlsx is a sentiment dataset and is NOT used. The 34 threat overrides (D51, D52) are split like any other row, not forced into train. No Urdu-script threat is guessed. The violence-word review sheet was not requested and was not made. | User approval in chat ("Approve as proposed"); items not in the approval box were taken as proposed, as stated in my message. |
| D62 | 2026-12-15 | v3 validation evaluation (ml/reports/v3/): a v3 TF-IDF + logistic regression baseline with the D29 settings, and the mBERT and XLM-R results in ml/results/v3 (read from the extracted folder), scored on v3 validation per class and per script, with per-class thresholds chosen on v3 validation only (D34) and the external corpus (D53). Error sheets (D36) hold 50 false positives and 50 false negatives per model; 25 of each are reserved for Urdu clean false positives and Roman Urdu hate false negatives. v2 against v3 is in reports/v3/v2_vs_v3.md and is not like for like. No model is chosen for the test run: that choice is the user's. The v3 test split was not read. | User request in chat. |
| D63 | 2026-12-17 | v3 evaluation matrix (reports/v3/evaluation_matrix.md): accuracy, precision, recall, F1, confusion matrices, ROC curves and AUC, and 5-fold cross-validation over train + validation for TF-IDF, mBERT and XLM-R. matplotlib installed in .venv and pinned. The user also asked for the metrics on the test split: that is the single test run and it has NOT been done; no model is named and the D36 error review is incomplete (10 of 100 mBERT rows). | User answers in chat. |
| D64 | 2026-12-17 | The user named mBERT (seed 43 checkpoint) as the v3 model for the single test run, and chose to finish the error review (D36) first. Causes for ER011-ER100 are suggested by the assistant in a separate `suggested_cause` column; they count only once the user has checked them and they are in `error_cause`. The test split has not been read. |
| D65 | 2026-12-17 | v3b, at the user's request: mBERT and XLM-R retrained on the unchanged v3 data with up to 20 epochs, patience 5 on validation macro F1, best epoch kept, seeds 42/43/44; other settings as v3. The warm-up stays a fraction (XLM-R 0.1), so with a 20-epoch schedule it lasts longer and decays more slowly than in v3; mBERT has no scheduler. Training scores are recorded every epoch. Fit rule fixed before any v3b result: underfits if training macro F1 < 0.90 or the kept epoch is 20; overfits if train minus validation macro F1 > 0.05 at the kept epoch of the best seed. 5-fold CV with the TF-IDF folds, one seed (42) per fold, 10% of each training part for early stopping. The model is chosen after these results, which withdraws the naming of mBERT in D64; D36 then applies to the chosen v3b model on its own error sheet. |
| D66 | 2026-12-18 | The user asked for the v3 error review to be finished and the data gaps measured. The assistant recorded causes for ER011-ER100 of `errors_v3_mbert.csv` (noted in the sheet as not checked by the user) and judged 60 random Urdu hate training rows against the guideline. No data or label was changed. Report: `reports/v3/error_review.md`. Data fixes are not decided. |
| D67 | 2026-12-18 | Rule decided by the user, recorded before any row is changed: insults or mockery aimed at "liberal women" or "liberals" as a political camp are offensive, not hate; plain criticism of their views or actions with no insult is clean; hate is kept for claims about women as women, or about protected groups such as sects, religions and ethnicities. Precedence (threat > hate > offensive > clean) is unchanged. No label has been changed yet. |
| D68 | 2026-12-18 | The assistant judged the 1,357 train and validation rows that mention "liberal" against D67 (unchecked by the user): 824 train and 282 validation labels would change. A v4 with train and validation relabelled is proposed in `reports/v3/d67_liberal_rule.md` and is not approved or built. v3 is unchanged and the test split was not read. |
| D69 | 2026-12-18 | The user decided to spot check first: v4 is not built until the check passes. 65 proposed changes were drawn (`ml/src/spot_check_d67.py`, seed 67, 39 from validation, every group of changes) into a sheet that shows no current or proposed label; the answers are in a separate key file. What counts as passing is not set yet. No label was changed. |
| D70 | 2026-12-25 | `ml/` prepared for publishing at the user's request. The lexicon report and the AI lexicon marks (both list slurs) moved to `data/`, the slur list in `build_review_sheets.py` moved to `data/review/audit/urdu_slurs.txt`, two result downloads were renamed to names without spaces, and the README was rewritten with `docs/data.md`. All scripts were rerun on a copy: existing reported numbers were unchanged. Nothing was deleted. The user then chose to keep everything, including the four low-risk items proposed for removal. |
| D71 | 2026-12-25 | The v3b reports were generated at the user's request from the downloaded Colab results (`reports/v3b/`: per-model evaluation, thresholds, fit diagnosis, evaluation matrix, comparison with v3). No existing report or data file changed. No model is chosen and the test split was not read. |
| D72 | 2026-12-25 | The user chose XLM-R v3b (seed 44, thresholds clean 0.775, offensive 0.5, hate 0.5, threat 0.7) as the model for the error review (D36) and the single test run. The test run has not been done. |

Label guideline v2 approved on 2026-12-13. Reviewers: **reviewer A (user)** and **reviewer B (supervisor; name to be added)**.
Reviewer B: supervisor (D49). Phase 3 sheets are built (D48) and not sent. Distribution waits for reviewer B's Urdu and Roman Urdu check and independence check (D49).

## Phase 4 record

Instructed in chat on 2026-12-13. Command: `python ml/src/phase4_build.py`. Report: `ml/reports/v2/data_prep_report.md`.
Mapping: `ml/manifests/v2/label_mapping.md` (the RUHSOLD mapping in P1 was given in this instruction).

Built: train 12,516, validation 1,567, test 1,569.

Excluded, measured:

| Source | Excluded | Rows | Unique sentences | Why |
|---|---|---|---|---|
| Urdu mobandus | all (o 4,566; h 3,304; n 991; blank 144) | 9,005 | o 4,494; h 3,220; n 934; blank 144 | D39 |
| Urdu Abusive | all (True 1,109; False 1,062) | 2,171 | 2,168 | licence not decided |
| HS-RU-20 sheet 1 | H | 3,575 | 3,575 | unaudited (P3) |
| HS-RU-20 sheet 2 | all (O 2,690; H 880) | 3,570 | 3,570 | not used |
| RoU-AudioTox | antinational; blank | 2,500; 1 | 2,484; 1 | pending audit; no label |

Choices made while building, from earlier decisions (the instruction did not restate them):

- D25: one sentence with two classes was removed (all copies), not resolved by precedence.
- D21: 63 sentences under 3 words were removed.
- D27: 16 train rows with a near-duplicate in test were removed.
- Test holdout: 1,569 of 3,161 sentences are in test. 1,587 occur only in excluded sources or labels and 5 are under
  3 words; those are in no split. No excluded sentence is used to fill test.

Phase 4 update, 2026-12-14 (D51 applied, same command):

- 31 train sentences moved from hate to threat. Split sizes and the sentences in each split are unchanged.
- To keep them in train, validation is stratified on the class before the override.
- D52 (2026-12-14): AG043, AG050 and AG057 are confirmed threat by the user and moved from hate to threat in train. Total threat overrides: 34 (31 from D51, 3 from D52).

## Test holdout stratification (check Phase 5 against this)

- Unit: unique normalised sentences with a non-blank raw label.
- Each sentence is counted once, under the first source that has it, in the order: `ruhsold_task2_train`, `urdu_mobandus`, `urdu_abusive`, `hs_ru_20_sheet1`, `hs_ru_20_sheet2`, `rou_audiotox`.
- Stratum: that first source and its raw label. Strata with fewer than 10 sentences are pooled as `rare`.
- 10% test, seed 42 (`sklearn.model_selection.train_test_split`): 3,161 of 31,606 sentences.
- The saved list `ml/data/processed/v2/test_holdout.csv` is authoritative. Phase 5 must keep exactly those sentences in test; `ml/src/phase1_counts.py` stops if a rerun gives a different list.
- Per-stratum counts: `ml/reports/v2/phase1_report.md`, section "Test holdout".

## Open points from Phase 1, proposals awaiting approval

- **P1. RUHSOLD task 2 mapping** (not given in the brief): 1 Normal = clean; 0 Abusive/Offensive = offensive; 2 Religious Hate = hate; 3 Sexism = hate; 4 Profane/Untargeted = offensive.
- **P2. Mobandus labels:** n = clean, o = offensive, h = hate. No definition found. The repo's notebooks use `h`, `o`, `n`, and the `o` and `h` rows shared with Urdu Abusive are all True there. Confirm in the audit.
- **P3. HS-RU-20:** sheet 2 splits sheet 1's hostile rows (3,560 of its 3,570 rows are `H` in sheet 1). Use sheet 2 for them (O = offensive, H = hate), drop hostile rows missing from sheet 2, keep N = clean.
- **P4 (provisional default).** Approved as provisional in chat on 2026-12-13. This supersedes D24.
  - **Rule: lexicon matches are review flags only. No label changes.**
  - Scope: lines 541 to 730 of `Hate_Words_RomanUrdu_Lower.txt` (187 terms); not lines 1 to 540 or 731 onward. `lexicon.csv` is not used (our reading of "lines 541 to 730 only").
  - A sample of 50 matches was screened by the AI assistant. This is **AI screening, not hand labels**, and it **does not count toward the 80% threshold in D19**.
  - Its figures **must not be cited as evidence about the lexicon until the human review is complete**. The entry marks and false-match words are also AI judgement.
  - Human review pending: `ml/data/review/lexicon_review.csv`.
- **P5. RUHSOLD `task_2_test.tsv`** (about 2,000 sentences, nearly all absent from train) is left out, as D08 says to use train only. Add it only if you say so.
- **Licences:** mobandus is blocked (D39). No licence is recorded for Urdu Abusive or HS-RU-20 either; not yet decided.

## D58: path map (ml/ reorganised on 2026-12-15)

All paths are relative to `ml/`.

| Old | New |
|---|---|
| notebooks/00_env_check, 01_data_preparation, 02_baseline_tfidf, 03_mbert_validation (.ipynb) | notebooks/v1/ |
| notebooks/04_train_transformers_v2, 04_train_transformers_v2_executed, 05_test_run_v2 (.ipynb) | notebooks/v2/ |
| src/phase1_counts.py | src/source_audit.py |
| src/phase1_lexicon.py | src/lexicon_audit.py |
| src/phase3_build_sheets.py | src/build_review_sheets.py |
| src/phase3_agreement.py | src/agreement_kappa.py |
| src/phase4_build.py | src/build_dataset.py |
| src/phase7_baseline.py | src/train_baseline.py |
| src/phase8_validation.py | src/evaluate_validation.py |
| src/phase9_compare.py | src/compare_v1_v2.py |
| data/review/agreement_reviewer_a, b (.csv, _note.md) | data/review/agreement/ |
| data/review/hs_sheet2_review.csv, lexicon_review.csv, slur_rule_check.csv, slur_rule_check.md, threat_candidates.csv | data/review/audit/ |
| data/review/errors_*.csv | data/review/errors/ |
| data/colab/sensoryguard_v2_train.zip | data/bundles/sensoryguard_v2_train.zip |
| data/results/results.zip | results/v2/results.zip |
| models/baseline_tfidf_lr.joblib | models/tfidf_baseline/baseline_tfidf_lr.joblib |
| models/incoming/mbert/mbert/ | models/transformers/mbert/ |
| models/incoming/xlmr/xlmr/ | models/transformers/xlmr/ |
| manifests/conflicts.csv, source_counts.csv, split_counts.csv | manifests/v1/ |

Deleted:

- src/__pycache__/ (3 files)
- data/colab/sensoryguard_v2_train/ (extracted copy of the zip, checked identical)
- data/external/hf/Coarse_Grained__*.parquet (3 files)
- data/external/hf/midrees2806__RomanUrd_Dataset.csv
- src/.gitkeep, manifests/v2/.gitkeep, reports/v2/.gitkeep
- manifests/label_mapping.md (checked byte-identical to reports/v1/label_mapping.md)

Backup made before the change: data/backup/ml_before_reorg_20261215.zip.

## Notebook tidy-up (2026-12-25)

Only notebooks that were run are kept in `ml/notebooks/`. 06 and 08 were replaced by the executed copies (same code).
04 executed was renamed to `04_train_transformers_v2.ipynb`. 08 moved to `notebooks/v3b/`. The unexecuted 04, 05, 06, 07,
08 and 09 are in `ml/data/backup/notebooks_unexecuted/` (git-ignored).
