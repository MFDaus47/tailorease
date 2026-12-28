"""Writes resources/js/data/kit-letter-widths.json: how wide each letter is, in ems, in the bold of every
designer font. The team list uses it to shrink a long name to fit the shirt, in the browser (team-kit.ts)
and on the server (PlayerSheet.php), so the preview and the print file agree.

Run after changing resources/fonts:  pip install fonttools && python3 scripts/build-kit-letter-widths.py
"""

import json
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = {
    "Inter": "Inter[opsz,wght].ttf",
    "Poppins": "Poppins-Bold.ttf",
    "Montserrat": "Montserrat[wght].ttf",
    "Oswald": "Oswald[wght].ttf",
    "Playfair Display": "PlayfairDisplay[wght].ttf",
    "Bebas Neue": "BebasNeue-Regular.ttf",
    "Roboto": "Roboto[wdth,wght].ttf",
    "Open Sans": "OpenSans[wdth,wght].ttf",
}
# Printable ASCII and the accented Latin letters. Names print in capitals, so small letters are left out.
LETTERS = [chr(c) for c in [*range(0x20, 0x61), *range(0x7B, 0x7F), *range(0xC0, 0xDF)]]

table = {}

for family, file in FONTS.items():
    font = TTFont(ROOT / "resources/fonts" / file)

    if "fvar" in font:
        # The smallest optical size is the widest, so a name measured with it never comes out too big.
        axes = {axis.axisTag: axis.defaultValue for axis in font["fvar"].axes} | {"wght": 700}
        font = instantiateVariableFont(font, axes)

    cmap, metrics, em = font.getBestCmap(), font["hmtx"], font["head"].unitsPerEm
    table[family] = {
        letter: round(metrics[cmap[ord(letter)]][0] / em, 3) for letter in LETTERS if ord(letter) in cmap
    }

target = ROOT / "resources/js/data/kit-letter-widths.json"
target.write_text(json.dumps(table, ensure_ascii=False, indent=4) + "\n")
print(target, target.stat().st_size, "bytes")
