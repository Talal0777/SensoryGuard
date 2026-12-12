# Label mapping (0 = clean, 1 = offensive)

| Source | Source label | Mapped to |
|---|---|---|
| Urdu Abusive Dataset | False | 0 |
| Urdu Abusive Dataset | True | 1 |
| HS-RU-20, sheet 1 | N (neutral) | 0 |
| HS-RU-20, sheet 1 | H (hostile) | 1 |
| RoU-AudioTox | neutral | 0 |
| RoU-AudioTox | abusive | 1 |
| RoU-AudioTox | threatening | 1 |
| RoU-AudioTox | antinational, blank | dropped |

Notes:
- Counting hostile/hate speech (HS-RU-20) and threats (RoU-AudioTox) as offensive is a project decision.
  Hate speech and offensive language are not the same thing; state this in the report.

This run used Urdu Abusive, HS-RU-20 and RoU-AudioTox text only. English is not included in this run.
