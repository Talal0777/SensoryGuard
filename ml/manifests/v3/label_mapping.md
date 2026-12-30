# v3 label mapping (approved, D61)

Approved by the user in chat on 2026-12-15 ("Approve as proposed"), as written in `label_mapping_proposed.md`.
Used by `ml/src/build_dataset_v3.py`. Classes: clean 0, offensive 1, hate 2, threat 3. Precedence: threat > hate > offensive > clean.

| Source | Script | Raw label | v3 class |
|---|---|---|---|
| RUHSOLD `task_2_train.tsv` | Roman Urdu | 1 | clean |
| RUHSOLD | Roman Urdu | 0, 4 | offensive |
| RUHSOLD | Roman Urdu | 2, 3 | hate |
| HS-RU-20 sheet 1 | Roman Urdu | N | clean |
| RoU-AudioTox | Roman Urdu | neutral / abusive / threatening | clean / offensive / threat |
| Urdu Abusive Dataset | Urdu | False / True | clean / offensive (D10) |
| final_combined_mobandus | Urdu | n / o / h | clean / offensive / hate (D61, option A) |
| 34 RUHSOLD rows reviewed by the user (D51, D52) | Roman Urdu | (hate) | threat |

Not used: HS-RU-20 hostile (H) rows and sheet 2, RoU-AudioTox antinational and blank rows, mobandus blank rows
(except those below), `Urdu_Comments_Dataset.xlsx` (sentiment labels, cannot map). Roman-Urdu-Toxic-Corpus is an external test only.

Cross-source rules (Urdu Abusive and mobandus share about 1,100 sentences):
- Same class in both: one row is kept.
- mobandus blank and Urdu Abusive True: offensive.
- mobandus `h` and Urdu Abusive True: hate (the Urdu Abusive row is dropped).
- Any other disagreement, and any sentence with two labels inside one source: removed (D25) and kept in the ambiguous slice.

Row `script` is read from the text: Arabic-script letters outnumber Latin letters = Urdu, otherwise Roman Urdu.
No Urdu-script sentence is labelled threat, and no hate or threat label was guessed.
Risk (D61): `h` has no published definition; some `h` rows may be opinions, not attacks on a group.
