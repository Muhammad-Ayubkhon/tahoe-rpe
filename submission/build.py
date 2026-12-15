"""Builds the submission PDFs (paper, A1 poster) with headless Chrome.

    .venv/bin/python submission/build.py --repo https://github.com/<user>/<repo>

Writes submission/Tahoe_P29_Paper.pdf and submission/Tahoe_P29_Poster_A1.pdf.
Needs Google Chrome and the `markdown` package (pip install markdown).
"""
from __future__ import annotations

import argparse
import re
import subprocess
from pathlib import Path

import markdown

HERE = Path(__file__).resolve().parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

PAPER_CSS = """
@page { size: A4; margin: 19mm 14mm 20mm 14mm; }
body { font-family: "Times New Roman", Times, serif; font-size: 10pt; line-height: 1.22; color: #000; }
h1 { font-size: 22pt; font-weight: normal; line-height: 1.15; text-align: center; margin: 0 6mm 12pt; }
.authors { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; text-align: center;
           font-size: 10pt; line-height: 1.25; margin-bottom: 14pt; }
.authors b { font-weight: normal; font-size: 11pt; }
.cols { column-count: 2; column-gap: 6mm; text-align: justify; hyphens: auto; }
.abstract p { font-size: 9pt; line-height: 1.2; margin: 0 0 6pt; }
.index { font-size: 9pt; margin: 0 0 8pt; }
h2 { font-size: 10pt; font-weight: normal; font-variant: small-caps; text-align: center; letter-spacing: .02em;
     margin: 10pt 0 4pt; break-after: avoid; }
h3 { font-size: 10pt; font-weight: normal; font-style: italic; margin: 6pt 0 3pt; break-after: avoid; }
p { margin: 0 0 4pt; text-indent: 0; }
ul, ol { margin: 2pt 0 5pt; padding-left: 14pt; } li { margin-bottom: 1.5pt; }
blockquote { margin: 4pt 0 5pt; padding: 3pt 6pt; border-left: 1.5pt solid #000; }
blockquote p { margin: 0; }
figure { margin: 6pt 0 8pt; break-inside: avoid; }
figure img { width: 100%; display: block; }
figcaption { font-size: 8pt; margin-top: 3pt; text-align: justify; }
.tcap { font-size: 8pt; text-align: center; font-variant: small-caps; letter-spacing: .03em; margin: 8pt 0 3pt;
        break-after: avoid; line-height: 1.3; }
.tnote { font-size: 7.5pt; margin: 1pt 0 6pt; }
table { width: 100%; border-collapse: collapse; font-size: 8pt; margin: 0 0 6pt; break-inside: avoid; line-height: 1.2; }
th { border-top: .8pt solid #000; border-bottom: .5pt solid #000; text-align: left; padding: 2pt 3pt; font-weight: normal; font-style: italic; }
td { padding: 1.5pt 3pt; vertical-align: top; text-align: left; }
tr:last-child td { border-bottom: .8pt solid #000; }
th, td { hyphens: none; }
.alg { border-top: .8pt solid #000; border-bottom: .8pt solid #000; font-size: 8.5pt; margin: 7pt 0 8pt;
       padding: 0 0 3pt; break-inside: avoid; text-align: left; line-height: 1.3; }
.algh { border-bottom: .5pt solid #000; padding: 2pt 0; margin-bottom: 3pt; }
.alg ol { margin: 2pt 0 0; padding-left: 18pt; } .alg li { margin: 0; }
.eq { text-align: center; margin: 5pt 0 6pt; position: relative; font-size: 10pt; }
.eq span { position: absolute; right: 0; }
.refs p { font-size: 8pt; line-height: 1.2; margin: 0 0 3pt; padding-left: 16pt; text-indent: -16pt; text-align: left; }
code { font-family: Menlo, monospace; font-size: 7.6pt; }
td code { font-size: 7.2pt; }
a { color: #000; text-decoration: none; }
"""


def pdf(html: Path, out: Path) -> None:
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                    "--run-all-compositor-stages-before-draw", "--virtual-time-budget=4000",
                    f"--print-to-pdf={out}", html.as_uri()], check=True, capture_output=True)
    print("wrote", out.relative_to(HERE.parent), f"{out.stat().st_size / 1e6:.1f} MB")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", default="https://github.com/REPLACE-ME/tahoe-rpe")
    a = ap.parse_args()

    md = (HERE / "paper.md").read_text().replace("{{REPO}}", a.repo)
    title, rest = md.split("\n", 1)
    head, body = rest.split("<!-- COLUMNS -->", 1)   # title + authors full width, the rest in two columns
    conv = lambda s: markdown.markdown(s, extensions=["tables", "md_in_html"])
    html = (f"<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'><title>Tahoe paper</title>"
            f"<style>{PAPER_CSS}</style></head><body>{conv(title)}{conv(head)}"
            f"<div class='cols'>{conv(body)}</div></body></html>")
    (HERE / "paper.html").write_text(html)
    pdf(HERE / "paper.html", HERE / "Tahoe_P29_Paper.pdf")

    poster = (HERE / "poster.html").read_text().replace("{{REPO}}", a.repo)
    (HERE / "_poster_build.html").write_text(poster)
    pdf(HERE / "_poster_build.html", HERE / "Tahoe_P29_Poster_A1.pdf")


if __name__ == "__main__":
    main()
