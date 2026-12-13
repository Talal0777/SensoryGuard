# ML

Datasets, training and evaluation for the visual, audio and language models, and export to ExecuTorch for Android.

Raw datasets are not committed to Git.

## Language model: offensive-language classifier (v1)

A binary classifier (0 = clean, 1 = offensive) for Urdu and Roman Urdu. English is not included in v1.

### Notebooks, in run order

0. `notebooks/00_env_check.ipynb`: checks the GPU, PyTorch and dataset download. Run first on a new session.
1. `notebooks/01_data_preparation.ipynb`: maps labels, normalizes text, removes duplicates and makes the 80/10/10 split.
2. `notebooks/02_baseline_tfidf.ipynb`: character n-gram TF-IDF with logistic regression, evaluated on validation.
3. `notebooks/03_mbert_validation.ipynb`: fine-tunes `bert-base-multilingual-cased` and compares it with the baseline on validation.

### Running

Training runs in Colab (T4) or the university hub. Local checks need `requirements.txt`.

### Status (v1)

Validation only. The test split has not been used. Datasets, splits and model weights are not stored in this folder.