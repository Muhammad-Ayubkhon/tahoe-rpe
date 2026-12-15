"""The four fitted condition models as plain JSON, and a numpy-only predictor for them.

Used by the static web build: the browser runs the pipeline under Pyodide, where sklearn pickles are
not portable across versions. The export holds fitted parameters only (imputation medians, scaling,
Ridge coefficients, random-forest split thresholds and leaf means), never a participant's data.
Supported pipeline: SimpleImputer(median) -> VarianceThreshold -> StandardScaler -> Ridge | RandomForest.
"""
from __future__ import annotations

import numpy as np


def export(models: dict) -> dict:
    """{(segment, representation): (Pipeline, cols, desc), "train_mean": float} -> JSON-able dict."""
    out = {"train_mean": float(models["train_mean"]), "models": []}
    for key, val in models.items():
        if key == "train_mean":
            continue
        pipe, cols, desc = val
        st = pipe.named_steps
        imp, var, sc, mdl = st["impute"], st["var"], st["scale"], st["model"]
        m = dict(segment=key[0], representation=key[1], cols=list(cols), desc=desc,
                 median=[None if np.isnan(v) else float(v) for v in imp.statistics_],
                 var_keep=[bool(b) for b in var.get_support()],
                 mean=sc.mean_.tolist(), scale=sc.scale_.tolist())
        name = type(mdl).__name__
        if name == "Ridge":
            m.update(kind="ridge", coef=np.ravel(mdl.coef_).tolist(), intercept=float(np.ravel([mdl.intercept_])[0]))
        elif name == "RandomForestRegressor":
            m.update(kind="forest", trees=[dict(left=t.tree_.children_left.tolist(), right=t.tree_.children_right.tolist(),
                                                feature=t.tree_.feature.tolist(), threshold=t.tree_.threshold.tolist(),
                                                value=t.tree_.value[:, 0, 0].tolist()) for t in mdl.estimators_])
        else:
            raise TypeError(f"cannot export {name}")
        out["models"].append(m)
    return out


class PortableModel:
    def __init__(self, m: dict):
        self.m = m
        med = np.array([np.nan if v is None else v for v in m["median"]], float)
        self.imp_keep = ~np.isnan(med)          # SimpleImputer drops features that were empty in training
        self.median = med[self.imp_keep]
        self.var_keep = np.array(m["var_keep"], bool)
        self.mean, self.scale = np.array(m["mean"]), np.array(m["scale"])
        if m["kind"] == "ridge":
            self.coef, self.intercept = np.array(m["coef"]), m["intercept"]

    def predict(self, X: np.ndarray) -> np.ndarray:
        X = np.asarray(X, float)[:, self.imp_keep]
        X = np.where(np.isnan(X), self.median, X)
        X = (X[:, self.var_keep] - self.mean) / self.scale
        if self.m["kind"] == "ridge":
            return X @ self.coef + self.intercept
        X32 = X.astype(np.float32)               # sklearn trees compare float32 features
        out = np.zeros(len(X))
        for t in self.m["trees"]:
            for i, x in enumerate(X32):
                n = 0
                while t["left"][n] != -1:
                    n = t["left"][n] if x[t["feature"][n]] <= t["threshold"][n] else t["right"][n]
                out[i] += t["value"][n]
        return out / len(self.m["trees"])


def load(data: dict) -> dict:
    """JSON export -> {(segment, representation): (PortableModel, cols, desc), "train_mean": float}."""
    models = {(m["segment"], m["representation"]): (PortableModel(m), m["cols"], m["desc"]) for m in data["models"]}
    models["train_mean"] = data["train_mean"]
    return models
