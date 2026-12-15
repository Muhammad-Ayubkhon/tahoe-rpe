from __future__ import annotations

import json
import platform
import sys
from datetime import datetime

import pandas as pd

from . import config


def save_table(df: pd.DataFrame, name: str, md: bool = True, floatfmt: str = ".3f") -> None:
    config.TABLE_DIR.mkdir(parents=True, exist_ok=True)
    df.to_csv(config.TABLE_DIR / f"{name}.csv", index=False)
    if md:
        (config.TABLE_DIR / f"{name}.md").write_text(to_markdown(df, floatfmt))


def to_markdown(df: pd.DataFrame, floatfmt: str = ".3f") -> str:
    def fmt(v):
        if isinstance(v, float):
            return format(v, floatfmt)
        return str(v)
    head = "| " + " | ".join(map(str, df.columns)) + " |"
    sep = "|" + "|".join("---" for _ in df.columns) + "|"
    body = ["| " + " | ".join(fmt(v) for v in row) + " |" for row in df.itertuples(index=False)]
    return "\n".join([head, sep, *body]) + "\n"


def write_run_info(stage: str, extra: dict | None = None) -> None:
    import numpy, scipy, sklearn, torch, matplotlib  # noqa: E401
    info = dict(stage=stage, timestamp=datetime.now().isoformat(timespec="seconds"),
                python=sys.version.split()[0], platform=platform.platform(),
                versions=dict(numpy=numpy.__version__, pandas=pd.__version__, scipy=scipy.__version__,
                              sklearn=sklearn.__version__, torch=torch.__version__, matplotlib=matplotlib.__version__),
                seed=config.SEED,
                config={k: (v if isinstance(v, (int, float, str, bool, list, tuple)) else str(v))
                        for k, v in vars(config).items() if k.isupper()})
    if extra:
        info.update(extra)
    config.RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    (config.RESULTS_DIR / f"run_info_{stage}.json").write_text(json.dumps(info, indent=2, default=str))
