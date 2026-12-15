"""Build a static copy of the web app for hosting without the Python server (e.g. Netlify).

    .venv/bin/python webapp/build_static.py        # -> webapp/dist/ (git-ignored)

Differences from the local app:
* the set is analysed in the browser: Pyodide runs src/rpe (live_core and its numpy/scipy modules)
  and the four condition models exported to JSON by rpe.portable (fitted parameters only, no data);
* the MediaPipe runtime and models load from the public CDNs instead of vendor/ (~65 MB less to host).
The four models must already be trained (data/cache), so the build runs where the project data is.
"""
import json
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "src"))
sys.path.insert(0, str(HERE))

from fetch_assets import CDN, FILES  # noqa: E402
from rpe import portable  # noqa: E402
from rpe.data import JOINTS  # noqa: E402
from rpe.live import train_models  # noqa: E402

STATIC, DIST, SRC = HERE / "static", HERE / "dist", HERE.parent / "src" / "rpe"
PY_MODULES = ["__init__.py", "config.py", "preprocess.py", "features.py", "segmentation.py", "live_core.py", "portable.py"]
HEADERS = """# Netlify headers
/vendor/*
  Cache-Control: public, max-age=31536000, immutable
/py/*
  Cache-Control: public, max-age=3600
/sw.js
  Cache-Control: no-cache
"""


def main():
    if DIST.exists():
        shutil.rmtree(DIST)
    shutil.copytree(STATIC, DIST, ignore=shutil.ignore_patterns("vendor", "_h.html", ".DS_Store"))
    vend = DIST / "vendor"
    vend.mkdir()
    shutil.copy(STATIC / "vendor" / "vision_bundle.mjs", vend)
    shutil.copy(STATIC / "vendor" / "three.module.min.js", vend)
    if (STATIC / "vendor" / "fonts").exists():
        shutil.copytree(STATIC / "vendor" / "fonts", vend / "fonts")

    py = DIST / "py"
    (py / "rpe").mkdir(parents=True)
    for m in PY_MODULES:
        shutil.copy(SRC / m, py / "rpe" / m)
    # rpe.data reads the dataset with pandas; the pipeline only needs the joint order
    (py / "rpe" / "data.py").write_text('"""Joint order of the Azure Kinect skeleton (generated from rpe.data)."""\n'
                                        f"JOINTS = {JOINTS!r}\nJ = {{name: i for i, name in enumerate(JOINTS)}}\n")
    shutil.copy(HERE / "web_py" / "web_entry.py", py)
    (py / "models.json").write_text(json.dumps(portable.export(train_models())))
    files = sorted(str(p.relative_to(py)) for p in py.rglob("*") if p.is_file())
    (py / "manifest.json").write_text(json.dumps(files))

    assets = {"wasm": f"{CDN}/wasm",
              "models": {Path(k).stem: v for k, v in FILES.items() if k.startswith("models/")}}
    inject = (f"<script>window.TAHOE_STATIC = 1; window.TAHOE_ASSETS = {json.dumps(assets)};</script>\n")
    html = (DIST / "index.html").read_text()
    html = html.replace('<script type="module"', inject + '  <script type="module"', 1)
    (DIST / "index.html").write_text(html)
    (DIST / "_headers").write_text(HEADERS)
    size = sum(p.stat().st_size for p in DIST.rglob("*") if p.is_file())
    print(f"static build: {DIST} ({len(list(DIST.rglob('*')))} files, {size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
