"""Browser entry point (Pyodide) for the static build: the same analysis as webapp/server.py,
with the four condition models loaded from their JSON export (rpe.portable)."""
import json

import numpy as np

from rpe import portable
from rpe.live_core import analyse_payload, row

with open("/home/pyodide/web/models.json") as f:
    MODELS = portable.load(json.load(f))


def finite(obj):
    if isinstance(obj, dict):
        return {k: finite(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [finite(v) for v in obj]
    if isinstance(obj, (float, np.floating)):
        return float(obj) if np.isfinite(obj) else None
    if isinstance(obj, np.integer):
        return int(obj)
    return obj


def predict(seg, rep, feats):
    model, cols, _ = MODELS[(seg, rep)]
    return model.predict(row(feats, cols))[0]


def run(payload_json: str) -> str:
    try:
        out = analyse_payload(json.loads(payload_json), predict, MODELS["train_mean"])
        return json.dumps(finite(out), allow_nan=False)
    except ValueError as e:
        return json.dumps({"error": str(e)})
