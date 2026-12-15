"""Stage 0 — extract only the skeleton streams and set/RPE metadata from PERSIST.zip.

PERSIST is a restricted-access dataset (Zenodo 10.5281/zenodo.7437230). Place the archive
obtained through the team's approved access at data/raw/PERSIST.zip. It is never
redistributed with this repository.
"""
import _bootstrap  # noqa: F401

from rpe import config
from rpe.data import extract_from_zip, subjects

if __name__ == "__main__":
    if not config.DATA_ZIP.exists():
        if config.DATA_DIR.exists() and subjects():
            print(f"{config.DATA_ZIP} not found, but extracted data already present in {config.DATA_DIR}.")
            raise SystemExit(0)
        raise SystemExit(f"Missing {config.DATA_ZIP}. See README → 'Data access'.")
    n = extract_from_zip()
    print(f"Extracted/verified {n} files into {config.DATA_DIR} ({len(subjects())} participants).")
