"""Regressors and validation-only model selection.

Responsible (proposal §08): Temurbek Maksudov — model implementation and validation-only
model selection.

Every preprocessing step (imputation, scaling, variance filter) sits inside the sklearn
Pipeline, so it is fitted on training participants only. Hyper-parameters and the model
family are chosen with GroupKFold over the *training* participants of each outer fold.
"""
from __future__ import annotations

import numpy as np
import torch
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.feature_selection import VarianceThreshold
from sklearn.impute import SimpleImputer
from sklearn.linear_model import Ridge
from sklearn.model_selection import GridSearchCV, GroupKFold, GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from torch import nn

from . import config


def make_pipeline() -> Pipeline:
    return Pipeline([
        ("impute", SimpleImputer(strategy="median")),
        ("var", VarianceThreshold(1e-12)),
        ("scale", StandardScaler()),
        ("model", Ridge()),
    ])


def param_grid(fast: bool = False) -> list[dict]:
    ridge = {"model": [Ridge()], "model__alpha": list(np.logspace(-1, 4, 11))}
    if fast:
        return [ridge]
    rf = {"model": [RandomForestRegressor(n_estimators=300, random_state=config.SEED, n_jobs=1)],
          "model__max_depth": [4, None], "model__min_samples_leaf": [3, 8], "model__max_features": [0.33]}
    gb = {"model": [GradientBoostingRegressor(random_state=config.SEED, subsample=0.8, n_estimators=200)],
          "model__max_depth": [2, 3], "model__learning_rate": [0.03, 0.1]}
    return [ridge, rf, gb]


def fit_selected(X: np.ndarray, y: np.ndarray, groups: np.ndarray, fast: bool = False):
    """Validation-only model selection on training participants, then refit on all of them."""
    n_groups = len(np.unique(groups))
    search = GridSearchCV(make_pipeline(), param_grid(fast), scoring="neg_mean_absolute_error",
                          cv=GroupKFold(n_splits=min(config.INNER_SPLITS, n_groups)), n_jobs=-1, refit=True)
    search.fit(X, y, groups=groups)
    best = search.best_params_
    name = type(best["model"]).__name__
    params = {k.replace("model__", ""): v for k, v in best.items() if k != "model"}
    return search.best_estimator_, f"{name}({', '.join(f'{k}={v:.3g}' if isinstance(v, float) else f'{k}={v}' for k, v in params.items())})"


def fit_dummy(X, y, groups=None, fast=False):
    return DummyRegressor(strategy="mean").fit(X, y), "Dummy(mean)"


# --------------------------------------------------------------------- temporal CNN
class RepCNN(nn.Module):
    """Shared 1D-CNN over each time-normalised repetition, mean-pooled across the
    repetitions of a segment, followed by a small regression head."""

    def __init__(self, channels: int, width: int = 16):
        super().__init__()
        self.encoder = nn.Sequential(
            nn.Conv1d(channels, width, 5, padding=2), nn.BatchNorm1d(width), nn.ReLU(),
            nn.Conv1d(width, width * 2, 5, padding=2), nn.BatchNorm1d(width * 2), nn.ReLU(),
            nn.MaxPool1d(2),
            nn.Conv1d(width * 2, width * 2, 3, padding=1), nn.ReLU(),
            nn.AdaptiveAvgPool1d(1),
        )
        self.head = nn.Sequential(nn.Dropout(0.3), nn.Linear(width * 2, 16), nn.ReLU(), nn.Linear(16, 1))

    def forward(self, reps: torch.Tensor, owner: torch.Tensor, n: int) -> torch.Tensor:
        z = self.encoder(reps).squeeze(-1)                       # (total_reps, d)
        pooled = torch.zeros(n, z.shape[1]).index_add_(0, owner, z)
        counts = torch.zeros(n).index_add_(0, owner, torch.ones_like(owner, dtype=torch.float32))
        return self.head(pooled / counts[:, None]).squeeze(-1)


class TemporalCNNRegressor:
    """Fit/predict wrapper. The number of epochs is chosen on validation participants held
    out from the training participants; the final model is then trained on all training
    participants. Predictions average a small seed ensemble."""

    def __init__(self, max_epochs: int = 150, lr: float = 2e-3, weight_decay: float = 1e-2,
                 n_seeds: int = 3, seed: int = config.SEED):
        self.max_epochs, self.lr, self.wd, self.n_seeds, self.seed = max_epochs, lr, weight_decay, n_seeds, seed

    # -- helpers
    def _pack(self, seqs):
        reps = torch.from_numpy(np.concatenate(seqs))
        owner = torch.cat([torch.full((len(s),), i, dtype=torch.long) for i, s in enumerate(seqs)])
        reps = (reps - self.mu_) / self.sd_
        return reps, owner

    def _train(self, seqs, y, epochs, seed, val=None):
        torch.manual_seed(seed)
        model = RepCNN(seqs[0].shape[1])
        opt = torch.optim.AdamW(model.parameters(), lr=self.lr, weight_decay=self.wd)
        reps, owner = self._pack(seqs)
        yt = torch.tensor((y - self.ymu_) / self.ysd_, dtype=torch.float32)
        rng = np.random.default_rng(seed)
        curve = []
        for _ in range(epochs):
            model.train()
            for batch in np.array_split(rng.permutation(len(seqs)), max(1, len(seqs) // 16)):
                b_seqs = [seqs[i] for i in batch]
                r, o = self._pack(b_seqs)
                loss = nn.functional.smooth_l1_loss(model(r, o, len(batch)), yt[batch])
                opt.zero_grad()
                loss.backward()
                opt.step()
            if val is not None:
                curve.append((np.mean(np.abs(self._predict_model(model, seqs) - y)),
                              np.mean(np.abs(self._predict_model(model, val[0]) - val[1]))))
        return model, curve

    def _predict_model(self, model, seqs):
        model.eval()
        with torch.no_grad():
            r, o = self._pack(seqs)
            return model(r, o, len(seqs)).numpy() * self.ysd_ + self.ymu_

    # -- API
    def fit(self, seqs: list[np.ndarray], y: np.ndarray, groups: np.ndarray):
        y = np.asarray(y, float)
        allreps = np.concatenate(seqs)
        self.mu_ = torch.from_numpy(allreps.mean((0, 2), keepdims=True))       # (1, C, 1)
        self.sd_ = torch.from_numpy(allreps.std((0, 2), keepdims=True) + 1e-6)
        self.ymu_, self.ysd_ = y.mean(), y.std() + 1e-6
        # epoch selection on held-out training participants
        tr, va = next(GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=self.seed).split(y, y, groups))
        curves = [self._train([seqs[i] for i in tr], y[tr], self.max_epochs, self.seed + s,
                              val=([seqs[i] for i in va], y[va]))[1] for s in range(self.n_seeds)]
        curves = np.asarray(curves)                               # (seeds, epochs, [train, val])
        self.train_curve_, self.val_curve_ = curves[:, :, 0].mean(0), curves[:, :, 1].mean(0)
        mean_curve = np.convolve(self.val_curve_, np.ones(5) / 5, mode="valid")
        self.epochs_ = int(np.argmin(mean_curve) + 5)
        self.models_ = [self._train(seqs, y, self.epochs_, self.seed + s)[0] for s in range(self.n_seeds)]
        return self

    def predict(self, seqs: list[np.ndarray]) -> np.ndarray:
        return np.mean([self._predict_model(m, seqs) for m in self.models_], 0)
