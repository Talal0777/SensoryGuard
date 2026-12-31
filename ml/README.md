# ML

Text classification for SensoryGuard: datasets, training and evaluation of the language models. Visual and audio models
and the export to ExecuTorch for Android are planned and not in this folder yet.

**No dataset, split, model weight, review sheet or slur list is in the repository.** They live in `data/`, `models/` and
`results/`, which are git-ignored. [`docs/data.md`](docs/data.md) says where each file comes from and how to get it back.
**No test split has been used by any model.**

## Versions

| Version | Task and data | State |
|---|---|---|
| v1 | Binary (clean / offensive), Urdu and Roman Urdu. Notebooks only. | Validation only. Superseded by v2. |
| v2 | Four classes, almost all Roman Urdu (RUHSOLD, HS-RU-20 sheet 1, RoU-AudioTox). External test corpus. | Scored on validation and externally. |
| v3 | Four classes, v2 sources plus two Urdu-script sources. New split from the raw files, so not like for like with v2. | Scored on validation and externally. No model chosen. |
| v3b | **The v3 data, unchanged.** Transformers retrained with up to 20 epochs and patience 5 (D65). | Scored on validation and externally (`reports/v3b/`). XLM-R v3b chosen (D72). Transformer cross-validation not run. |
| v4 | v3 rows with some labels changed by the D67 rule. | Proposed. Not built; waits for the user's spot check. |

Decisions are recorded as D1, D2, ... in [`docs/decisions.md`](docs/decisions.md).

## Folder layout

```
ml/
  README.md
  requirements.txt            local scripts, pinned
  requirements-colab.txt      versions seen in the Colab run; a record, not for installing
  docs/                       decisions, label guideline, v2 plan and model cards, data sources
  src/                        all scripts, one flat folder (they import each other by name)
  notebooks/v1, v2, v3, v3b/  GPU and data-preparation notebooks that were run, with their outputs
  manifests/v1, v2, v3/       label mappings and row counts, no sentences
  reports/v1, v2, v3, v3b/        generated reports, thresholds, training logs, figures
  logs/v1/                    v1 data preparation log
  data/      (git-ignored)    raw/, external/, processed/v2, processed/v3, review/, bundles/, backup/
  models/    (git-ignored)    tfidf_baseline/ (v2), tfidf_baseline_v3/, transformers/ (v2 mBERT and XLM-R checkpoints)
  results/   (git-ignored)    what Colab returned: v2/results.zip, v3/results_v3/, v3b/
```

## Setup

Run everything from the repository root. Local scripts were written for Python 3.14:

```
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r ml/requirements.txt
```

`python` below means that interpreter. Put the raw files listed in [`docs/data.md`](docs/data.md) in `ml/data/` first.
Transformer training needs a GPU (Colab T4 was used). Scripts overwrite their own reports, so a rerun replaces the files
in `reports/`.

## Reproduce the results

### v1

Run the notebooks in order; see [the v1 section](#v1-offensive-language-classifier).

### v2

| Step | Command or notebook | Produces |
|---|---|---|
| 1 | `python ml/src/source_audit.py` | `reports/v2/phase1_report.md`, test holdout, audit sample |
| 2 | `python ml/src/lexicon_audit.py` | `data/review/audit/lexicon_check.md` (local only: it lists slurs) |
| 3 | `python ml/src/build_dataset.py` | `data/processed/v2/`, `reports/v2/data_prep_report.md`. Needs the review sheets |
| 4 | `python ml/src/train_baseline.py` | TF-IDF model, `reports/v2/baseline_validation.md` |
| 5 | `python ml/src/make_colab_bundle.py`, then `notebooks/v2/04_train_transformers_v2.ipynb` | `results.zip`; put it in `results/v2/` |
| 6 | `python ml/src/evaluate_validation.py --results` | `reports/v2/eval_<model>.md`, `thresholds.json`, `training_logs/`, error sheets |
| 7 | `python ml/src/compare_v1_v2.py --results` | `reports/v2/v1_vs_v2.md` |
| 8 | Test notebook (05), not kept in the repo | The single test run. **Not run.** Needs `make_colab_bundle.py --test` and the error review (D36) |

### v3

| Step | Command or notebook | Produces |
|---|---|---|
| 1 | `python ml/src/build_dataset_v3.py` | `data/processed/v3/`, `reports/v3/data_prep_report.md` |
| 2 | `python ml/src/make_colab_bundle.py --version v3`, then `notebooks/v3/06_train_transformers_v3.ipynb` | Results; put them in `results/v3/` |
| 3 | `python ml/src/train_baseline.py --version v3` | TF-IDF model, `reports/v3/baseline_validation.md` |
| 4 | `python ml/src/evaluate_validation.py --version v3`, then again with `--results` | `reports/v3/eval_<model>.md`, `thresholds.json`, `training_logs/`, error sheets |
| 5 | `python ml/src/compare_v2_v3.py` | `reports/v3/v2_vs_v3.md` |
| 6 | `python ml/src/evaluation_matrix_v3.py` | `reports/v3/evaluation_matrix.md`, `figures/` |
| 7 | `python ml/src/error_review_v3.py` | `reports/v3/error_review.md`. Needs the filled error sheets |
| 8 | `python ml/src/count_d67.py` | Counts behind `reports/v3/d67_liberal_rule.md`. Needs `data/review/d67/` |

### v3b

| Step | Command or notebook | Produces |
|---|---|---|
| 1 | `python ml/src/make_colab_bundle.py --version v3b` | `data/bundles/sensoryguard_v3b_train.zip` |
| 2 | `notebooks/v3b/08_train_transformers_v3b.ipynb` | `results_v3b.zip`; put it in `results/v3b/` |
| 3 | Cross-validation notebook (09), not kept in the repo | `cv_results_v3b.zip`; put it in `results/v3b/` |
| 4 | `python ml/src/evaluate_validation.py --version v3b`, then again with `--results` | `reports/v3b/eval_<model>.md`, `thresholds.json`, `training_logs/`, error sheets |
| 5 | `python ml/src/v3b_report.py` | `reports/v3b/fit_diagnosis.md`, `evaluation_matrix.md`, `figures/` |

Only notebooks that were run are kept. Cross-validation of the transformers has not been run.

What will not come back exactly: GPU training can differ slightly between runs. `src/v2_train.py` was extended for v3b
after the v3 results; the copy that trained v3 is inside `data/bundles/sensoryguard_v3_train.zip`.
Some report files were also written or annotated by hand (for example `reports/v3/d67_liberal_rule.md`).

## Scripts

| Script in `src/` | Purpose | Versions |
|---|---|---|
| `source_audit.py` | Source counts, test holdout, audit sample; **holds the path constants every script uses** | v2, shared |
| `lexicon_audit.py` | Hate lexicon check | v2 |
| `build_dataset.py`, `build_dataset_v3.py` | Build the splits | v2, v3 |
| `train_baseline.py` | TF-IDF + logistic regression | v2, v3 |
| `v2_train.py`, `v2_eval.py` | Transformer training and shared evaluation code (imported, not run; the name is historical) | v2, v3, v3b |
| `make_colab_bundle.py` | Zip the files a notebook needs | v2, v3, v3b |
| `evaluate_validation.py` | Thresholds, external test, error sheets | v2, v3, v3b |
| `compare_v1_v2.py`, `compare_v2_v3.py` | Comparisons between versions | |
| `evaluation_matrix_v3.py`, `v3b_report.py` | Metrics, curves, fit diagnosis | v3, v3b |
| `error_review_v3.py` | Errors by cause, data gaps | v3 |
| `count_d67.py`, `spot_check_d67.py` | Effect and blind check of the D67 rule; change no label | v4 proposal |
| `build_review_sheets.py`, `agreement_kappa.py` | Two-reviewer agreement check. Unused since D50 (skipped) | v2 |

`build_dataset.py` reads `data/review/agreement/agreement_reviewer_a.csv` for three reviewed rows (D52), so keep that sheet.

## v2 status

Experimental. A four-class text classifier for Roman Urdu is built and scored on validation and on an external corpus:
a TF-IDF baseline, mBERT and XLM-R. **The test split has not been used.** The hand review of validation errors that
must come before the single test run (D36) has not been done yet. The scores below are weak outside the training
sources (see Known limitations).

## v2 results (validation and external test)

All numbers are from `reports/v2/eval_<model>.md`, `reports/v2/thresholds.json` and `reports/v2/training_logs/seeds.csv`.
Macro F1 is the mean F1 over the four classes. Thresholds are one per class, chosen on validation, so the thresholded
validation scores are slightly optimistic. Hate F1 and threat precision and recall use the thresholded rule. Each
transformer was trained with three seeds (42, 43, 44); the kept model is the best seed on validation. The test split was
not read for any model.

Validation (1,567 rows):

| Model | Macro F1, mean of 3 seeds (argmax) | Kept seed | Macro F1, kept seed (argmax) | Macro F1, kept seed (thresholded) | Hate F1 | Threat precision | Threat recall |
|---|---|---|---|---|---|---|---|
| TF-IDF + logistic regression | single fit | - | 0.812 | 0.838 | 0.697 | 0.929 | 0.907 |
| mBERT | 0.830 | seed 42 | 0.836 | 0.848 | 0.707 | 0.912 | 0.958 |
| XLM-R | 0.789 | seed 42 | 0.794 | 0.833 | 0.681 | 0.908 | 0.917 |

External test: Roman-Urdu-Toxic-Corpus, harmful (any non-clean class) against clean, using the validation thresholds.
Its base rate is the share of toxic rows; compare precision with it.

| Model | Rows | Base rate | Precision | Recall | F1 | PR-AUC |
|---|---|---|---|---|---|---|
| TF-IDF + logistic regression | 72,770 | 0.180 | 0.572 | 0.530 | 0.550 | 0.572 |
| mBERT | 72,770 | 0.180 | 0.515 | 0.511 | 0.513 | 0.555 |
| XLM-R | 72,770 | 0.180 | 0.432 | 0.664 | 0.523 | 0.526 |

- mBERT is 0.010 macro F1 above the baseline on validation (thresholded) and XLM-R is 0.004 below it. Both transformers score below
  the baseline on the external F1, so neither clearly beats the baseline.
- For both transformers the best epoch was the sixth, the last one allowed, so training may not have converged. The
  decision to keep these models is D59.
- Scores with and without the 37 external rows whose sentence has conflicting labels differ by under 0.001
  (`reports/v2/eval_*.md`).
- Comparison with the v1 settings on v2 validation: `reports/v2/v1_vs_v2.md` (TF-IDF rows only so far; the mBERT row has not been generated).
- Details, settings and checkpoints: `docs/model_cards_v2.md`.

## v3 results: Roman Urdu and Urdu script (validation)

Experimental. The v3 dataset pools the v2 sources with Urdu Abusive and final_combined_mobandus (licence
risk accepted by the user for private, non-published use, D60) and splits it 60/20/20: train 15,144, validation 5,095,
test 5,096, plus 99 ambiguous sentences. Roman Urdu 15,664 rows, Urdu script 9,671. Every row records its source and its
script. The mapping is in `manifests/v3/label_mapping.md` (D61); the full report is `reports/v3/data_prep_report.md`.
Urdu-script rows are 20% clean against 49% for Roman Urdu, and none is threat, so every v3 evaluation is reported per
script. **The v3 test split has not been read.** v2 files are unchanged. v3 scores are not like for like with v2, because the v3
split is a new draw from the raw files (`reports/v3/v2_vs_v3.md`).

v3 validation (5,095 rows; `reports/v3/eval_<model>.md`, `thresholds.json`, `training_logs/seeds.csv`). Thresholds were chosen
on this validation split and the transformer seed with the best validation score was kept, so the scores are slightly optimistic.

| Model | Macro F1 (argmax) | Macro F1 (thresholded) | Roman Urdu (thresholded) | Urdu (thresholded) | Hate F1 | Threat precision / recall | External F1 | Kept seed (mean of 3, argmax) |
|---|---|---|---|---|---|---|---|---|
| TF-IDF + logistic regression | 0.830 | 0.845 | 0.796 | 0.846 | 0.789 | 0.857 / 0.879 | 0.541 | single fit |
| mBERT | 0.851 | 0.860 | 0.816 | 0.868 | 0.793 | 0.866 / 0.911 | 0.485 | 43 (0.842) |
| XLM-R | 0.841 | 0.851 | 0.799 | 0.850 | 0.780 | 0.889 / 0.893 | 0.559 | 44 (0.836) |

The per-script scores average F1 over the classes each script has (Urdu has no threat). Roman Urdu scores are lower than Urdu
scores for every model. The external corpus is Roman Urdu only and its base rate is 0.180. The seeds of one model differ by up to
about 0.015, so the gaps between models are small. **XLM-R v3b is chosen for the single test run (D72). The run has not been done.**
The v3 error sheets (`data/review/errors/errors_v3_<model>.csv`, 50 false positives and 50 false negatives each, with Urdu clean
and Roman Urdu hate over-sampled): only the mBERT sheet is filled (10 rows approved by the user, 90 judged by the assistant
and not checked, D66).

**Evaluation matrix** (`reports/v3/evaluation_matrix.md`, `python ml/src/evaluation_matrix_v3.py`): accuracy, precision, recall,
F1, confusion matrices, ROC curves and AUC on validation. TF-IDF 5-fold cross-validation over train + validation gives macro F1
0.835 ± 0.011. Nothing has been measured on the test split.

**Error review** (`reports/v3/error_review.md`, `python ml/src/error_review_v3.py`): the largest data gap found is the Urdu
`h` label of final_combined_mobandus. Only 13 of 60 sampled hate training rows match the guideline's hate (assistant
judgement), so Urdu hate scores should not be read as hate detection as the guideline defines it.

**Liberal rule (D67) and proposed v4** (`reports/v3/d67_liberal_rule.md`, `python ml/src/count_d67.py`): insults aimed at
liberals as a political camp are offensive, not hate. Applying it would change 824 train and 282 validation labels
(assistant judgement, not checked). No label has been changed and v4 is not built.

## v3b results (validation, same data as v3)

| Model | Macro F1 (argmax) | Macro F1 (thresholded) | Roman Urdu (thresholded) | Urdu (thresholded) | Hate F1 | Threat precision / recall | External F1 | Kept seed (mean of 3, argmax) |
|---|---|---|---|---|---|---|---|---|
| mBERT v3b | 0.860 | 0.863 | 0.827 | 0.854 | 0.803 | 0.880 / 0.904 | 0.529 | 44 (0.858) |
| XLM-R v3b | 0.865 | 0.867 | 0.826 | 0.858 | 0.794 | 0.898 / 0.925 | 0.588 | 44 (0.863) |

Both transformers improve on v3 and both overfit by the D65 rule. The comparison, what is missing and the sources are in
`reports/v3b/v3_vs_v3b.md`. Nothing has been measured on the test split.

## Label categories

Each sentence gets one class. Training data counts are rows in train / validation / test, after removing duplicates,
label conflicts and sentences under three words. The classes follow the approved label guideline
(`docs/label_guideline_v2.md`).

| Class | What belongs in it | Training data (rows: train / validation / test) | Intended app action |
|---|---|---|---|
| 0 clean | No abuse, obscenity, insult, hate or threat. A group name alone, an opinion with no attack, and quoting or condemning abuse without joining in are clean. | Source label "normal", "N" or "neutral" mapped to clean.<br>RUHSOLD 3,069 / 384 / 384<br>HS-RU-20 1,140 / 142 / 143<br>RoU-AudioTox 1,976 / 248 / 248<br>**all 6,185 / 774 / 775** | Product decision, not yet made |
| 1 offensive | Abuse, obscenity or an insult. Includes an insult aimed at a government, a profession or fans (not groups under the guideline), and an identity slur thrown at one person with no claim about their group. | Source labels "abusive/offensive", "profane/untargeted" (RUHSOLD) and "abusive" (RoU-AudioTox).<br>RUHSOLD 1,723 / 215 / 216<br>RoU-AudioTox 1,969 / 247 / 247<br>**all 3,692 / 462 / 463** | Product decision, not yet made |
| 2 hate | Demeans or dehumanises a group (religion, sect, ethnicity, region, language, caste, nationality, gender, gender identity, sexual orientation or disability), calls for its exclusion, or attacks a person through such a claim about their group. | RUHSOLD labels "religious hate" and "sexism" only.<br>RUHSOLD 882 / 115 / 115<br>**all 882 / 115 / 115** | Product decision, not yet made |
| 3 threat | The writer says, wishes or urges that a person or group be physically harmed or killed, or their property damaged. Reporting that violence happened, and figures of speech, are not threats. | RoU-AudioTox label "threatening", plus 34 RUHSOLD rows the project owner marked as threat after review (D51, D52).<br>RUHSOLD (reviewed) 34 / 0 / 0<br>RoU-AudioTox 1,723 / 216 / 216<br>**all 1,757 / 216 / 216** | Blackout of the current Short (stated as the kickoff decision; see the note below) |

**Precedence.** When a sentence fits more than one class the label is threat, then hate, then offensive, then clean.

**Ambiguous sentences.** A sentence is ambiguous when two reviewers would disagree, it fits two classes with no rule
to decide, it has fewer than three words or is unreadable, or it is a self-harm statement. Ambiguous sentences are
kept out of training and kept as a separate test slice, `data/processed/v2/test_ambiguous.csv` (64 sentences),
which is reported on its own and not scored (D21). Sentences carrying different labels in the sources are removed, not
scored. At inference, ambiguous or low-confidence input should abstain rather than trigger a blackout.

**Self-harm: no class.** The app has no self-harm class. The guideline says self-harm statements are ambiguous, but
the dataset build does not filter them: no rule or label identifies them. The model is therefore not trained to detect
self-harm, and some may be in the data under another class. This needs a separate decision before release.

**Intended action.** The written kickoff plan records only that the app will overlay the current Short, and
`docs/plan_v2_revised.md` says the action per class is a product decision. The blackout for threat comes from the
project owner's statement of the kickoff decision. D21 mentions a blackout only as the action to avoid on ambiguous
input; no document in this folder assigns it to a class.

**Where the labels come from.** Labels are the source datasets' own labels mapped to the four classes
(`manifests/v2/label_mapping.md`). Only 36 rows were reviewed by the project owner: 33 threat candidates (31 became threat, 2 stayed hate) and 3
agreement items confirmed as threat (D51, D52).
Left out of training: Urdu mobandus (no licence, D39), Urdu Abusive (licence not decided), the unaudited "hostile"
rows of HS-RU-20, HS-RU-20 sheet 2, and RoU-AudioTox "antinational" rows. The Roman-Urdu-Toxic-Corpus
(CC BY 4.0, toxic / non-toxic labels) is used only as an external test (D53).

## Known limitations

- **Single-annotator labels.** The agreement check was skipped (D50), so no agreement figure exists. The labels are the
  sources' own labels mapped to four classes; only 36 rows were reviewed against the guideline (see Label categories).
- **The training text is almost all Roman Urdu.** Measured on `data/processed/v2/train.csv`: 12,513 of 12,516 rows (99.98%) contain
  Latin letters only; 3 rows contain any Urdu (Arabic-script) letter, and none contains more Urdu-script than Latin
  letters. The stated scope, "Urdu and Roman Urdu", is therefore only met for Roman Urdu. The Urdu-script sources were
  excluded for licence reasons, and the models have not been shown to work on Urdu script.
- **Hate and threat each come from one place.** All hate rows are RUHSOLD. Threat is RoU-AudioTox except 34 reviewed
  RUHSOLD rows, which are in train only, so validation and test threat scores describe RoU-AudioTox only. Source and
  class are confounded: a model can partly learn the source instead of the class.
- **Some threat rows are not threats.** 20 of the 31 RUHSOLD rows marked threat in D51 have reviewer notes that name no threat (abuse, harassment or
  hate). They were kept as given and are expected to lower threat precision. The word screen that found these
  candidates missed three more, so other threats may be labelled hate or offensive.
- **Weak external score.** On the external corpus the best F1 is 0.550 against a base rate of 0.180, well below
  validation. That corpus only says toxic or not, so it cannot score hate or threat. The high threat precision on validation is measured on
  RoU-AudioTox only.
- **v3 only:** Urdu-script rows come from two sources with the sources' own labels and no audit.
  Hate in Urdu script is the mobandus `h` label, which has no published definition (D61). Urdu script has no threat
  rows, and its clean share is 20% against 49% for Roman Urdu, so a model may learn the script instead of the class.
  The external test corpus is Roman Urdu, so it cannot score Urdu script. Licences of the two Urdu sources are
  unknown; use is private and non-published (D60). The Urdu-script labels are not audited, so a high Urdu score
  measures agreement with the sources' labels, not correctness.
- **AI screening files are provenance, not labels.** `data/processed/v2/keys/ai_labels_*.csv`,
  `data/processed/v2/keys/lexicon_screen_ai.csv` and `data/processed/v2/keys/lexicon_marks_ai.csv` were produced by an AI assistant
  as review flags for the lexicon check (P4). They must not be cited or used as labels.

## v1: offensive-language classifier

A binary classifier (0 = clean, 1 = offensive) for Urdu and Roman Urdu. English is not included in v1.

Notebooks, in run order:

0. `notebooks/v1/00_env_check.ipynb`: checks the GPU, PyTorch and dataset download. Run first on a new session.
1. `notebooks/v1/01_data_preparation.ipynb`: maps labels, normalizes text, removes duplicates and makes the 80/10/10 split.
2. `notebooks/v1/02_baseline_tfidf.ipynb`: character n-gram TF-IDF with logistic regression, evaluated on validation.
3. `notebooks/v1/03_mbert_validation.ipynb`: fine-tunes `bert-base-multilingual-cased` and compares it with the baseline on validation.

Running: Training runs in Colab (T4) or the university hub. Local checks need `requirements.txt`.

Status: Validation only. The test split has not been used. Datasets, splits and model weights are not stored in this folder.
