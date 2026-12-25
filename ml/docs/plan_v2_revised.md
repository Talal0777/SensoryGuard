# SensoryGuard ML v2: revised plan

Written 2026-12-14. This supersedes the phase list in the v2 brief for planning purposes. The brief's rules still apply, and the decision log (`ml/docs/decisions.md`) is authoritative where they differ.

## Goal

A four-class text classifier for Urdu and Roman Urdu comments and transcripts in YouTube Shorts:
**clean (0), offensive (1), hate (2), threat (3)**, with precedence threat > hate > offensive > clean.

The app will skip or mute a Short when the text is flagged. Which classes trigger an action is a product decision, made in Phase 8. It is not part of training.

## Scope in force

- Four classes only (D01). Violence, abusive/insult split, personal and identity attack, and antinational are deferred. Violence belongs to the visual track, not this model.
- Text only, English is out of scope for v2 (the brief's scope rule: English, Urdu and Roman Urdu are in the project, but v2 trains on Urdu and Roman Urdu).
- No training on data without a clear licence. Mobandus (D39) and Urdu Abusive are excluded until their licences are decided.
- Labels are single-annotator (D50). No agreement figure exists and none may be written.

## Status

| Phase | What | Status | Output |
|---|---|---|---|
| 0 | Setup, rules, decision log | Done | `ml/`, `decisions.md` |
| 1 | Counts and source audit | Done | `reports/v2/phase1_report.md` |
| 2 | Labelling guideline | Done, approved 2026-12-13 | `docs/label_guideline_v2.md` |
| 3 | Agreement check | Skipped (D50); AI labels saved as screening only | `keys/ai_labels_*.csv` |
| 4 | Build data, threat override (D51, D52) | Built; **waiting for your approval** | `processed/v2/{train,validation,test}.csv`, `reports/v2/data_prep_report.md` |
| 5 | Splits, leakage checks | Done inside Phase 4: zero key overlap, near-duplicate check, test holdout kept | same as Phase 4 |
| 6 | External test: Roman-Urdu-Toxic-Corpus | Not started | `data/external/rut/` |
| 7a | TF-IDF + logistic regression baseline | Not started | `reports/v2/training_logs/`, saved model |
| 7b | mBERT and XLM-R fine-tuning | Not started | logs and checkpoints from the hub or Colab |
| 8 | Evaluation and test run | Not started | `reports/v2/test_final.md` |
| 9 | Compare with v1 | Not started | `reports/v2/v1_vs_v2.md` |
| 10 | Documentation and progress record | Not started | `docs/progress.md` (status stays "experimental" until Phase 8 is complete, D38) |

## Phase details

### Phase 4 (approval)
- Confirm the built data is accepted: 12,516 / 1,567 / 1,569, 34 threat overrides (D51 and D52).
- Known limits are in the report: threat comes almost only from RoU-AudioTox, hate only from RUHSOLD, 20 D51 rows are threat with non-threat notes.
- No model is trained until this is approved.

### Phase 6: external test
- Download Roman-Urdu-Toxic-Corpus from Hugging Face (CC BY 4.0, credit Saeed et al., 2021). **Ask before downloading**, since file size and a download are your call.
- Save under `ml/data/external/rut/`. Its labels are toxic vs non-toxic only (D28), so it tests the clean vs non-clean boundary, not hate or threat.
- Remove any sentence that is also in our training data, and report how many.
- Never use it for training or for choosing thresholds.

### Phase 7a: baseline (runs locally on CPU)
- TF-IDF (char_wb 2–5, min_df 2, sublinear_tf) with logistic regression, balanced class weights (D29).
- Train on train, read metrics on validation. Keep the test split untouched.
- This is the reference every transformer must beat.

### Phase 7b: transformers (runs on the university hub or Colab, not locally)
- `bert-base-multilingual-cased` (lr 2e-5) and `xlm-roberta-base` (lr 1e-5, 10% warm-up). Max length 128, batch 32, weight decay 0.01, fp16 (D30).
- Early stopping on validation macro F1, at most 6 epochs, patience 2 (D31). Weighted cross-entropy (D32).
- Seeds 42, 43, 44. Report every seed, including any that collapse (D33).
- One notebook per model, runnable on both the hub and Colab (CLAUDE.md). I write the code and you run it; the logs come back to `ml/reports/v2/training_logs/`.

### Phase 8: evaluation
- Per-class thresholds chosen on validation only (D34).
- External test: PR-AUC, and precision at the validation threshold, with the base rate beside each precision (D35).
- Error analysis: 50 false positives and 50 false negatives, read by hand, with the findings recorded.
- Per-source breakdown on test, because threat and hate come from different sources (see risk R1).
- **One** test run, saved to `test_final.md`, with no changes afterwards (D36). Approve the test run before it happens.
- Choose the action classes for the app here, with your sign-off.

### Phase 9: v1 comparison
- Compare with v1 on the v2 validation split. v1 was binary, so the comparison is not like for like and must say so (D37).

### Phase 10: documentation
- Update `docs/progress.md` at the end of each milestone, using the status words proposed, experimental, implemented, tested, validated, finalized. Do not claim a status that was not run.

## Risks

- **R1 Source confound.** Threat comes only from RoU-AudioTox and hate only from RUHSOLD. A model may learn the source, not the harm. Mitigation: per-source test breakdown in Phase 8, and report the result as weak evidence for threat.
- **R2 Threat labels.** 20 D51 rows are threat with notes that describe offensive language. They will lower threat precision. Mitigation: report precision with and without them, or relabel if you decide to.
- **R3 Unreviewed threats.** The word screen missed at least 3 threats (D52). Other threats may sit in RUHSOLD hate or sexism. Mitigation: a review of the RUHSOLD hate and sexism train items before final training, if you want it.
- **R4 Licences.** Mobandus and Urdu Abusive are excluded, so Urdu-script coverage is thin. Mitigation: decide the licences; otherwise report the limit.
- **R5 Self-harm.** The app has no self-harm class, and such statements are removed (D43). Mitigation: a separate decision before release.

## Start order

1. **You:** approve Phase 4 (the data as built).
2. **Me:** run Phase 7a (the TF-IDF baseline) on the v2 split and report validation metrics. No test use.
3. **You:** decide on the Roman-Urdu-Toxic-Corpus download (Phase 6).
4. **Me:** write the transformer notebooks for Phase 7b, after the baseline is reviewed.

## Rules that apply throughout
- Work only inside `ml/`. No git commands. No datasets copied into the repo.
- Stop at every STOP point and wait for approval.
- The test split is not used before Phase 8. No validation or test sentence is relabelled to fit a model.
- Report measured numbers only, with the command and date that produced them.
