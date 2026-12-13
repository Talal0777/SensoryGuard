# Data preparation report

Run: 2026-12-12 19:48 UTC. Seed: 42. Sources: rou_audiotox, hs_ru_20, urdu_abusive. English is not included in this run.

## Rows per source
| source | mapped_rows | empty_dropped | conflict_rows_dropped | duplicates_dropped | unique_rows | final_rows |
|---|---|---|---|---|---|---|
| urdu_abusive | 2171 | 1 | 0 | 2 | 2168 | 2168 |
| hs_ru_20 | 5000 | 0 | 0 | 0 | 5000 | 5000 |
| rou_audiotox | 7500 | 0 | 0 | 392 | 7108 | 7108 |

## Conflicts
All sources: 0 sentences (0.000%). Without Jigsaw: 0.000%. Approved above limit: False.
| dataset A | dataset B | sentences |
|---|---|---|

## Splits
| split | source | label | rows |
|---|---|---|---|
| test | hs_ru_20 | 0 | 143 |
| test | hs_ru_20 | 1 | 357 |
| test | rou_audiotox | 0 | 248 |
| test | rou_audiotox | 1 | 463 |
| test | urdu_abusive | 0 | 106 |
| test | urdu_abusive | 1 | 111 |
| train | hs_ru_20 | 0 | 1140 |
| train | hs_ru_20 | 1 | 2860 |
| train | rou_audiotox | 0 | 1984 |
| train | rou_audiotox | 1 | 3702 |
| train | urdu_abusive | 0 | 849 |
| train | urdu_abusive | 1 | 885 |
| validation | hs_ru_20 | 0 | 142 |
| validation | hs_ru_20 | 1 | 358 |
| validation | rou_audiotox | 0 | 248 |
| validation | rou_audiotox | 1 | 463 |
| validation | urdu_abusive | 0 | 106 |
| validation | urdu_abusive | 1 | 111 |
