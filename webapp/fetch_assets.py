"""Download the MediaPipe pose and hand models and runtime, and three.js, used by the web app (run once, needs internet).

Files go to webapp/static/vendor/ (git-ignored). MediaPipe is Apache-2.0 licensed.
"""
import re
import urllib.request
from pathlib import Path

VERSION = "0.10.21"
CDN = f"https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@{VERSION}"
MODELS = "https://storage.googleapis.com/mediapipe-models/pose_landmarker"
OUT = Path(__file__).resolve().parent / "static" / "vendor"
FILES = {
    "vision_bundle.mjs": f"{CDN}/vision_bundle.mjs",
    "wasm/vision_wasm_internal.js": f"{CDN}/wasm/vision_wasm_internal.js",
    "wasm/vision_wasm_internal.wasm": f"{CDN}/wasm/vision_wasm_internal.wasm",
    "wasm/vision_wasm_nosimd_internal.js": f"{CDN}/wasm/vision_wasm_nosimd_internal.js",
    "wasm/vision_wasm_nosimd_internal.wasm": f"{CDN}/wasm/vision_wasm_nosimd_internal.wasm",
    "models/pose_landmarker_full.task": f"{MODELS}/pose_landmarker_full/float16/1/pose_landmarker_full.task",
    "models/pose_landmarker_heavy.task": f"{MODELS}/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task",
    "models/hand_landmarker.task":
        "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    # three.js (MIT) for the 3D muscle picker
    "three.module.min.js": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js",
}

FONT_CSS = "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"


def fetch_fonts():
    """Montserrat (SIL OFL) as local woff2, Cyrillic and Latin subsets, so the app works offline."""
    css_path = OUT / "fonts" / "montserrat.css"
    if css_path.exists():
        print("have fonts/montserrat.css")
        return
    req = urllib.request.Request(FONT_CSS, headers={"User-Agent": UA})
    css = urllib.request.urlopen(req, timeout=30).read().decode()
    blocks = re.findall(r"/\* ([\w-]+) \*/\s*(@font-face \{.*?\})", css, re.S)
    out = []
    for subset, block in blocks:
        if subset not in ("cyrillic", "cyrillic-ext", "latin", "latin-ext"):
            continue
        url = re.search(r"url\((https://[^)]+\.woff2)\)", block).group(1)
        name = "montserrat-" + subset + "-" + url.rsplit("/", 1)[1]
        dst = OUT / "fonts" / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        if not dst.exists():
            print("get  fonts/" + name)
            urllib.request.urlretrieve(url, dst)
        out.append(block.replace(url, name))
    css_path.write_text("\n".join(out) + "\n")
    print(f"fonts ready ({len(out)} faces)")


if __name__ == "__main__":
    for rel, url in FILES.items():
        dst = OUT / rel
        if dst.exists() and dst.stat().st_size > 0:
            print("have", rel)
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        print("get ", rel)
        urllib.request.urlretrieve(url, dst)
    try:
        fetch_fonts()
    except Exception as e:  # noqa: BLE001 - fonts are optional: the app falls back to system fonts
        print("fonts skipped:", e)
    print("assets ready in", OUT)
