# v2 label mapping (Phase 4)

Instructed by the user on 2026-12-13. Applied by `ml/src/phase4_build.py`.

Classes: clean 0, offensive 1, hate 2, threat 3. Precedence: threat > hate > offensive > clean.
Precedence is the rule for a sentence that fits several classes. The same sentence carrying different classes
in the data is a label conflict, and all copies are removed (D25).

| Source | Raw label | v2 class |
|---|---|---|
| RUHSOLD `task_2_train.tsv` | 1 Normal | clean (0) |
| RUHSOLD `task_2_train.tsv` | 0 Abusive/Offensive | offensive (1) |
| RUHSOLD `task_2_train.tsv` | 4 Profane/Untargeted | offensive (1) |
| RUHSOLD `task_2_train.tsv` | 2 Religious Hate | hate (2) |
| RUHSOLD `task_2_train.tsv` | 3 Sexism | hate (2) |
| HS-RU-20 sheet 1 | N | clean (0) |
| RoU-AudioTox | neutral | clean (0) |
| RoU-AudioTox | abusive | offensive (1) |
| RoU-AudioTox | threatening | threat (3) |

## Threat override (D51)

- **Rule:** a row the user marked yes becomes threat (3), with source `ruhsold_task2_train`; `raw_label` is unchanged.
  Rows marked no keep the class from the table above.
- **Number of overrides:** 34, all hate to threat, all in train: 31 from the D51 review sheet and 3 from D52 (AG043, AG050, AG057, confirmed by the user). 2 D51 candidates were marked no.
- **D52 source:** the three rows are matched by their text in `ml/data/review/agreement_reviewer_a.csv`, not from a review sheet answer.
- **Review file:** `ml/data/review/threat_candidates.csv` (column `threat_under_guideline (yes/no)`), matched to
  sentences through `ml/data/processed/v2/keys/threat_candidates_key.csv`.
- Applied after mapping and before duplicate removal and splitting.

## Excluded

| Source | Raw labels | Why |
|---|---|---|
| RUHSOLD `task_2_validation.tsv` | all | copy of train (D08) |
| RUHSOLD `task_2_test.tsv` | all | train only (D08, P5) |
| HS-RU-20 sheet 1 | H | unaudited (P3) |
| HS-RU-20 sheet 2 | O, H | not used |
| RoU-AudioTox | antinational, blank | pending audit / no label |
| Urdu Abusive | True, False | licence not decided |
| `final_combined_mobandus.xlsx` | o, h, n, blank | no licence (D39) |
| Roman-Urdu-Toxic-Corpus | all | external test only, not in this build (D28) |
