"""Status: active.
Transformer fine-tuning for v2 (D30-D33). Runs inside the Colab / hub notebook.

Also runs the v1-settings binary model for Phase 9 when binary=True, weighted=False, patience=None.
"""
import copy
import time

import numpy as np
import torch
from torch.utils.data import DataLoader
from transformers import (AutoModelForSequenceClassification, AutoTokenizer, DataCollatorWithPadding,
                          get_linear_schedule_with_warmup, set_seed)

from v2_eval import CLASSES, macro_f1

MAX_LENGTH, BATCH_SIZE, WEIGHT_DECAY = 128, 32, 0.01


def loader(tokenizer, texts, labels=None, shuffle=False, seed=0):
    enc = tokenizer(list(texts), truncation=True, max_length=MAX_LENGTH)
    items = [{k: enc[k][i] for k in enc} for i in range(len(enc["input_ids"]))]
    if labels is not None:
        for item, label in zip(items, labels):
            item["labels"] = int(label)
    return DataLoader(items, batch_size=BATCH_SIZE, shuffle=shuffle, collate_fn=DataCollatorWithPadding(tokenizer),
                      generator=torch.Generator().manual_seed(seed))


def predict(model, batches, device):
    model.eval()
    out = []
    with torch.no_grad(), torch.autocast(device, dtype=torch.float16, enabled=device == "cuda"):
        for batch in batches:
            batch = {k: v.to(device) for k, v in batch.items() if k != "labels"}
            out.append(model(**batch).logits.float().softmax(-1).cpu().numpy())
    return np.concatenate(out)


def weighted_loss(probs, y, weights):
    """Class-weighted cross-entropy from probabilities, the same weighting as the training loss."""
    y = np.asarray(y)
    w = weights[y]
    return float(-(w * np.log(np.clip(probs[np.arange(len(y)), y], 1e-7, 1.0))).sum() / w.sum())


def train_model(model_name, train, validation, *, lr, seed, warmup=0.0, max_epochs=6, patience=2,
                weighted=True, binary=False, device="cuda", log=print, curves=False):
    """Returns (best model, tokenizer, validation probabilities of the best epoch, history).

    curves (v3b): after each epoch also score the training rows with dropout off, and record training macro F1 and
    the class-weighted loss on both splits, so the two learning curves are comparable.
    """
    set_seed(seed)
    n = 2 if binary else len(CLASSES)
    y_train = (train.label_id.astype(int) > 0).astype(int) if binary else train.label_id.astype(int)
    y_val = (validation.label_id.astype(int) > 0).astype(int) if binary else validation.label_id.astype(int)

    tokenizer = AutoTokenizer.from_pretrained(model_name)
    model = AutoModelForSequenceClassification.from_pretrained(model_name, num_labels=n).to(device)
    train_batches = loader(tokenizer, train.text, y_train, shuffle=True, seed=seed)
    val_batches = loader(tokenizer, validation.text)
    train_eval_batches = loader(tokenizer, train.text) if curves else None

    counts = np.bincount(y_train, minlength=n)
    weights = torch.tensor(len(y_train) / (n * np.maximum(counts, 1)), dtype=torch.float32) if weighted else torch.ones(n)
    loss_fn = torch.nn.CrossEntropyLoss(weight=weights.to(device))
    decay = [p for p in model.parameters() if p.ndim > 1]
    no_decay = [p for p in model.parameters() if p.ndim <= 1]
    optimizer = torch.optim.AdamW([{"params": decay, "weight_decay": WEIGHT_DECAY},
                                   {"params": no_decay, "weight_decay": 0.0}], lr=lr)
    steps = len(train_batches) * max_epochs
    scheduler = get_linear_schedule_with_warmup(optimizer, int(warmup * steps), steps) if warmup else None
    scaler = torch.amp.GradScaler(device, enabled=device == "cuda")

    history, best, best_state, best_probs, waited = [], -1.0, None, None, 0
    for epoch in range(1, max_epochs + 1):
        model.train()
        total, started = 0.0, time.time()
        for batch in train_batches:
            labels = batch.pop("labels").to(device)
            batch = {k: v.to(device) for k, v in batch.items()}
            with torch.autocast(device, dtype=torch.float16, enabled=device == "cuda"):
                logits = model(**batch).logits
            loss = loss_fn(logits.float(), labels)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            optimizer.zero_grad()
            if scheduler:
                scheduler.step()
            total += loss.item()
        probs = predict(model, val_batches, device)
        if binary:
            from sklearn.metrics import f1_score
            score = float(f1_score(y_val, probs.argmax(1), average="macro", zero_division=0))
        else:
            score = macro_f1(y_val, probs.argmax(1))
        history.append({"epoch": epoch, "train_loss": round(total / len(train_batches), 4),
                        "val_macro_f1": round(score, 4), "seconds": round(time.time() - started)})
        if curves:
            class_weights = weights.numpy()
            train_probs = predict(model, train_eval_batches, device)
            history[-1] |= {"train_macro_f1": round(macro_f1(y_train, train_probs.argmax(1)), 4),
                            "train_eval_loss": round(weighted_loss(train_probs, y_train, class_weights), 4),
                            "val_loss": round(weighted_loss(probs, y_val, class_weights), 4),
                            "seconds": round(time.time() - started)}
        log(history[-1])
        if score > best:
            best, best_probs, waited = score, probs, 0
            best_state = copy.deepcopy({k: v.cpu() for k, v in model.state_dict().items()})
        else:
            waited += 1
            if patience is not None and waited >= patience:
                break
    model.load_state_dict(best_state)
    return model, tokenizer, best_probs, history
