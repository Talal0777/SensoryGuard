# SensoryGuard: ML

This folder holds the machine-learning part of SensoryGuard. The current work is a binary offensive-language text classifier (0 = clean, 1 = offensive) for Urdu and Roman Urdu; English is not included in version 1.

## Notebooks, in run order

1. `notebooks/01_data_preparation.ipynb`: maps labels, normalizes text, removes duplicates and makes the 80/10/10 split.
2. `notebooks/02_baseline_tfidf.ipynb`: character n-gram TF-IDF with logistic regression, evaluated on validation.
3. `notebooks/03_mbert_validation.ipynb`: fine-tunes `bert-base-multilingual-cased` and compares it with the baseline on validation.

## Running

Training runs in Colab (T4), local checks need `requirements.txt`.

## Status (v1)

Validation only, test split not used.

Datasets, splits and model weights are not stored in this folder.
