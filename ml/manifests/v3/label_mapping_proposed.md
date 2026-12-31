# v3 label mapping: PROPOSED, not approved

Status: **approved as proposed by the user in chat on 2026-12-15 (D61).** The final mapping is `label_mapping.md`. The text below is the proposal as shown for approval.
The v2 files, reports and manifests are untouched. Counts below were measured by reading the raw source files
(unique normalised sentences, D23; rows under 3 words and sentences with conflicting labels inside one source removed,
as in v2). No sentence from any v2 split file was read.

Classes: clean 0, offensive 1, hate 2, threat 3. Precedence: threat > hate > offensive > clean.

## 1. What carries over from v2 (already approved)

| Source | Script | Raw label | v3 class |
|---|---|---|---|
| RUHSOLD `task_2_train.tsv` | Roman Urdu | 1 Normal | clean |
| RUHSOLD | Roman Urdu | 0 Abusive/Offensive, 4 Profane/Untargeted | offensive |
| RUHSOLD | Roman Urdu | 2 Religious Hate, 3 Sexism | hate |
| HS-RU-20 sheet 1 | Roman Urdu | N | clean |
| RoU-AudioTox (`RoU_Text.csv`) | Roman Urdu | neutral / abusive / threatening | clean / offensive / threat |
| Threat overrides (D51, D52) | Roman Urdu | 34 RUHSOLD rows the owner marked threat | threat |

Still left out, as in v2: HS-RU-20 hostile (H) rows and sheet 2, RoU-AudioTox "antinational" and blank rows.
The Roman-Urdu-Toxic-Corpus stays an external test only.

## 2. New sources: proposed mapping (needs your approval)

### 2a. Urdu Abusive Dataset (Urdu script; 2,170 rows with text, 2,168 unique)

| Raw label | v3 class | Basis |
|---|---|---|
| True | offensive | D10 (your earlier mapping): True = offensive |
| False | clean | D10: False = clean |

No hate or threat label comes from this source. It does not say what kind of abuse a True row contains.

### 2b. final_combined_mobandus (Urdu script; 9,005 rows, 8,786 unique)

| Raw label | Unique sentences | Proposed class | Basis |
|---|---|---|---|
| n | 934 | clean | D09 and P2: n = neutral |
| o | 4,494 | offensive | P2; every `o` sentence shared with Urdu Abusive is True there |
| h | 3,220 | **hate (needs your decision)** | see the evidence below |
| blank | 144 | excluded, except 139 that Urdu Abusive labels True, which become offensive | D09 drops blanks; the 139 use the other source's label |

The file has no label definitions or licence text. The meaning of `h` is the one open question.

**Evidence for `h` = hate, and its limits.** I read 10 random `h` sentences (and 10 each of `o`, `n`, blank). The `h`
sentences were mostly about religious sects and about women or "liberals", the same themes as the RUHSOLD
"religious hate" and "sexism" labels that v2 already maps to hate. `o` sentences were mostly personal abuse and
profanity; `n` sentences were neutral or condemned abuse. But several of the 10 `h` sentences were opinions or
questions rather than attacks on a group, so under the guideline some `h` rows would be clean or offensive. Ten rows
support the mapping but do not prove it, and a label noisy in this way is the same kind of noise as RUHSOLD hate in v2.

**Options for `h`:**
- **A (my recommendation, with the noise caveat):** `h` = hate. 3,210 hate sentences added.
- **B:** leave `h` rows out of training. Hate stays RUHSOLD-only, with no Urdu-script hate.
- **C:** `h` = offensive (every `h` sentence that Urdu Abusive covers is True there). Weakens the hate class.

### 2c. Cross-source rules (mobandus and Urdu Abusive share 1,107 sentences)

| Pair | Count | Proposed class |
|---|---|---|
| same class in both | 930 | that class |
| mobandus blank, Urdu Abusive True | 139 | offensive |
| mobandus `h`, Urdu Abusive True | 33 | hate under option A (True only says "abusive") |
| disagree otherwise | 4 | removed as a label conflict (D25) |

Sentences with two different labels inside one source (mobandus: 6) are removed (D25).

### 2d. Urdu_Comments_Dataset.xlsx: cannot map to the four categories

- Location: `Datasets/Urdu_Comments_Dataset.xlsx` (repo-level `Datasets/` folder, not in `ml/data/raw`).
- 11,244 rows, 2 columns. The headers mean "comments" and "sentiments". Labels are 0 (6,114) and 1 (5,130).
- Content: Urdu script. Rows I read were reviews and everyday comments; label 1 read as positive sentiment and
  label 0 as negative sentiment. It is a **sentiment** dataset, not a toxicity dataset.
- No sentence is shared with any other source (checked against RUHSOLD, RoU-AudioTox, HS-RU-20, Urdu Abusive and mobandus).
- Negative sentiment is not abuse, so label 0 cannot become offensive, hate or threat without guessing. Label 1 could
  be called clean, but it would add about 5,100 clean sentences from a different domain (reviews), and the model could
  learn "reviews are clean".
- **Proposal: do not use it.** Option D, if you want Urdu clean data: use only label 1 as clean. I would not.

## 3. Size and balance that follow (option A, before the 60/20/20 split and near-duplicate removal)

| | Roman Urdu (v2 counts, pre-split) | Urdu script (new) | Pooled |
|---|---|---|---|
| clean | 7,734 | 1,986 | 9,720 |
| offensive | 4,617 | 4,615 | 9,232 |
| hate | 1,112 | 3,210 | 4,322 |
| threat | 2,189 | 0 | 2,189 |

Roman Urdu figures are the v2 per-class totals from `reports/v2/data_prep_report.md`; the pooled set will be a little
smaller after the new split's near-duplicate removal.

## 4. Risks you should know before approving

1. **Script and class are tangled.** Only 20% of Urdu-script rows are clean, against 49% of Roman Urdu rows, and Urdu
   script has no threat at all. A model can learn "Urdu script means abusive". The evaluation will report every score
   per script to show this.
2. **No Urdu-script threat.** Neither Urdu source has a threat label, and I will not guess one. Some `o` and `h`
   rows do describe violence (I saw one in the sample); they stay labelled as the source says, as RUHSOLD hate did in v2.
   If you want, I can screen the Urdu rows for violence words and give you a sheet to review, as in D51.
3. **Licences.** Neither source has a licence file. You have accepted this for private, non-published use; I will log that.
4. **Single-annotator, source-given labels** (D50), as in v2.
5. **The v2 test split is not read.** v3 is built from the raw files, so sentences that were in the v2 test split
   will be spread across v3 train, validation and test. Do not compare v3 scores with v2 scores as like for like.

## 5. Proposed split (also needs your approval)

- 60% train / 20% validation / 20% test, seed 42, one row per normalised sentence.
- Stratified by script, source and class, so every class and source is in every split where it exists.
- Same cleaning as v2: duplicates removed, label conflicts removed, sentences under 3 words kept out of training and
  kept as a separate ambiguous test slice (D21).
- Near-duplicate rule as v2 (D27): train rows that are near-copies of test rows are removed. I would also report the
  near-duplicate rate between train and validation, as you asked.
- The 34 threat overrides: v2 forced them into train. For v3 I propose they are split like any other row (stratified
  by final class), so threat from RUHSOLD appears in validation and test too. That puts some non-threat sentences
  (D51 risk) into test. **Your choice:** spread them (my proposal), or keep them in train only as in v2.
- Output: new `data/processed/v3/` with `train.csv`, `validation.csv`, `test.csv`, `test_ambiguous.csv`; columns as in
  v2 plus `script` (Roman Urdu or Urdu). v2 files are not changed.

## 6. What I need from you

1. `h` in mobandus: option A, B or C.
2. Approve the Urdu Abusive and mobandus mappings and the cross-source rules in 2a to 2c.
3. Urdu_Comments_Dataset: do not use (my proposal), or option D.
4. Threat overrides: spread across splits (my proposal), or train only.
5. Whether you want a violence-word review sheet for the Urdu rows.
