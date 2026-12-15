"""Tests for the Tahoe Gym server (webapp/server.py) and the live helpers it uses.

Validation tests need no data. The end-to-end analysis needs the PERSIST data (to train the
models) and is skipped without it."""
import json
import sys
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "webapp"))
sys.path.insert(0, str(ROOT / "src"))

import server  # noqa: E402  (models load lazily, so importing is cheap)
from rpe.live import fatigue_summary  # noqa: E402

HAVE_DATA = (ROOT / "data" / "PERSIST").exists()


def browser_squats(n_reps=10, rep_s=2.6, fps=30):
    """What the browser sends: 33 MediaPipe landmarks of a side-on person squatting, normalised 0..1."""
    T = int(n_reps * rep_s * fps)
    t = np.arange(T) / fps
    depth = (1 - np.cos(2 * np.pi * t / rep_s)) / 2          # 0 standing .. 1 bottom
    lm = np.zeros((T, 33, 3))
    ankle = np.array([0.50, 0.90])
    for i in range(T):
        d = depth[i]
        knee = ankle + [0.06 * d, -0.22 + 0.04 * d]
        hip = knee + [-0.20 * d, -0.22 + 0.16 * d]
        shoulder = hip + [0.10 * d, -0.28]
        pts = {0: shoulder + [0.02, -0.10], 11: shoulder, 12: shoulder + [0.01, 0], 13: shoulder + [0.03, 0.12],
               14: shoulder + [0.04, 0.12], 15: shoulder + [0.08, 0.10], 16: shoulder + [0.09, 0.10],
               23: hip, 24: hip + [0.01, 0], 25: knee, 26: knee + [0.01, 0], 27: ankle, 28: ankle + [0.01, 0],
               29: ankle + [-0.02, 0.02], 30: ankle + [-0.01, 0.02], 31: ankle + [0.05, 0.03], 32: ankle + [0.06, 0.03]}
        for j in range(33):
            p = pts.get(j, shoulder + [0.02, -0.08])
            lm[i, j, :2] = p
    vis = np.full((T, 33), 0.95)
    return dict(times=t.tolist(), lm=np.round(lm, 4).tolist(), vis=vis.tolist(), width=1280, height=720)


def test_short_recording_is_rejected():
    p = browser_squats()
    for k in ("times", "lm", "vis"):
        p[k] = p[k][:30]
    with pytest.raises(ValueError, match="короткая"):
        server.analyse(p)


@pytest.mark.parametrize("bad", [
    {},
    {"times": [0, 1], "lm": [[[0, 0]] * 33] * 2, "vis": [[1] * 33] * 2},      # 2 coordinates, not 3
    {"times": [0], "lm": [[[0, 0, 0]] * 33] * 2, "vis": [[1] * 33] * 2},      # length mismatch
])
def test_malformed_payload_is_rejected(bad):
    with pytest.raises(ValueError):
        server.analyse(bad)


@pytest.fixture(scope="module")
def http():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_address[1]}"
    srv.shutdown()


def reject_nan(c):
    raise AssertionError(f"{c} in JSON response: browsers cannot parse it")


def post(url, body):
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.status, json.loads(r.read(), parse_constant=reject_nan)   # strict, like a browser
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def test_http_errors(http):
    assert post(f"{http}/api/analyse", b"not json")[0] == 422
    assert post(f"{http}/api/analyse", json.dumps({"times": []}).encode())[0] == 422
    assert post(f"{http}/api/other", b"{}")[0] == 404


def test_static_files_are_served(http):
    with urllib.request.urlopen(f"{http}/index.html", timeout=10) as r:
        assert r.status == 200 and b"app.js" in r.read()


def test_finite_replaces_nan():
    out = server.finite({"a": [1.0, float("nan"), np.float64("inf")], "b": {"c": np.int64(3)}})
    assert out == {"a": [1.0, None, None], "b": {"c": 3}}
    json.dumps(out, allow_nan=False)


def test_fatigue_summary_compares_late_to_early():
    reps = [dict(segment=s, t_ascent=a, peak_asc_vel=v, depth=0.4)
            for s, a, v in [("early", 1.0, 2.0), ("early", 1.0, 2.0), ("middle", 1.1, 1.9), ("late", 1.3, 1.5), ("late", 1.3, 1.5)]]
    f = fatigue_summary(reps)
    assert f["ascent_time_change_pct"] == pytest.approx(30.0)
    assert f["peak_speed_change_pct"] == pytest.approx(-25.0)
    assert f["depth_change_pct"] == pytest.approx(0.0)
    assert fatigue_summary([r for r in reps if r["segment"] != "late"]) == {}


@pytest.mark.skipif(not HAVE_DATA, reason="PERSIST data not available")
def test_full_analysis_of_browser_recording(http):
    code, out = post(f"{http}/api/analyse", json.dumps(browser_squats()).encode())
    assert code == 200, out
    assert 8 <= out["n_reps"] <= 11
    assert len(out["predictions"]) == 4
    assert all(6 <= p["rpe"] <= 20 for p in out["predictions"])
    assert 6 <= out["model_mean"] <= 20


def test_calibration_experiment_uses_only_past_sets():
    import importlib.util
    spec = importlib.util.spec_from_file_location("s07", ROOT / "scripts" / "s07_calibration_experiment.py")
    s07 = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(s07)
    df = s07.synthetic(n_people=2, n_sets=8)
    err = s07.online_errors(df)
    assert len(err) == 2 * (8 - s07.MIN_PAST)            # first MIN_PAST sets per person have no past
    # changing a person's LAST rating must not change the errors of their earlier sets
    df2 = df.copy()
    last = df2[df2.person == "synthetic_1"].index[-1]
    df2.loc[last, "own_rpe"] = 20
    e1, e2 = err[err.person == "synthetic_1"], s07.online_errors(df2)
    e2 = e2[e2.person == "synthetic_1"]
    assert np.allclose(e1.calibrated.values[:-1], e2.calibrated.values[:-1])


@pytest.mark.skipif(not HAVE_DATA, reason="needs the PERSIST data to train the models")
def test_static_build_models_match_sklearn():
    """The JSON export used by the Netlify build predicts exactly what the sklearn models predict,
    and the browser analysis path gives the same result as the server."""
    from rpe import portable
    from rpe.live_core import analyse_payload, row
    models = server.get_models()
    pm = portable.load(json.loads(json.dumps(portable.export(models))))
    rng = np.random.default_rng(0)
    for key in [k for k in models if k != "train_mean"]:
        model, cols, _ = models[key]
        X = rng.normal(size=(100, len(cols))) * 2
        X[rng.random(X.shape) < 0.1] = np.nan
        assert np.allclose(model.predict(X), pm[key][0].predict(X), atol=1e-9)
    payload = browser_squats()
    web = analyse_payload(payload, lambda s, r, f: pm[(s, r)][0].predict(row(f, pm[(s, r)][1]))[0], pm["train_mean"])
    assert server.finite(web) == server.finite(server.analyse(payload))


def test_live_core_has_no_heavy_imports():
    """The browser (Pyodide) build ships live_core with numpy and scipy only."""
    import ast
    tree = ast.parse((ROOT / "src" / "rpe" / "live_core.py").read_text())
    names = {a.name.split(".")[0] for n in ast.walk(tree) if isinstance(n, ast.Import) for a in n.names}
    names |= {n.module.split(".")[0] for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and n.module and n.level == 0}
    assert not names & {"pandas", "sklearn", "torch"}
