"""Writes the team list workbook customers download from the order form (public/downloads).

Run:  python3 scripts/build-team-list-template.py            the empty template
      python3 scripts/build-team-list-template.py demo.xlsx  the same sheet filled in with a made-up team
"""

import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

ROWS = 300  # TeamList::MAX_PLAYERS
SIZES = "XS,S,M,L,XL,XXL"
# Made-up players. One long name shows the lettering getting smaller to fit.
DEMO = [
    ("Aiman", "1", "L"), ("Danish", "2", "M"), ("Haziq", "3", "L"), ("Irfan", "4", "XL"),
    ("Wei Jie", "5", "M"), ("Syafiq", "6", "M"), ("Arjun", "7", "S"), ("Hakim", "8", "L"),
    ("Luqman", "9", "M"), ("Firdaus", "10", "M"), ("Kavin", "11", "S"), ("Amirul", "14", "XL"),
    ("Jun Hao", "17", "L"), ("Muhammad Nabil Iskandar", "21", "M"), ("Zulhilmi", "23", "XXL"),
]

target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent.parent / "public/downloads/team-list-template.xlsx"
players = DEMO if len(sys.argv) > 1 else []

book = Workbook()
sheet = book.active
sheet.title = "Team list"
line = Border(*[Side(style="thin", color="D0CCC4")] * 4)

for column, (title, width) in enumerate([("Name", 34), ("Number", 12), ("Size", 12)], start=1):
    cell = sheet.cell(1, column, title)
    cell.font = Font(name="Arial", size=12, bold=True, color="FFFFFF")
    cell.fill = PatternFill("solid", fgColor="1F2937")
    cell.alignment = Alignment(vertical="center", horizontal="left" if column == 1 else "center")
    sheet.column_dimensions["ABC"[column - 1]].width = width

sheet.row_dimensions[1].height = 26
sheet.freeze_panes = "A2"

for row in range(2, ROWS + 2):
    values = players[row - 2] if row - 2 < len(players) else (None, None, None)

    for column, value in enumerate(values, start=1):
        cell = sheet.cell(row, column, value)
        cell.font = Font(name="Arial", size=12)
        cell.border = line
        cell.alignment = Alignment(horizontal="left" if column == 1 else "center")

    # Text, so that Excel keeps the zero in 07.
    sheet.cell(row, 2).number_format = "@"

size = DataValidation(type="list", formula1=f'"{SIZES}"', allow_blank=True, showErrorMessage=False)
size.promptTitle, size.prompt, size.showInputMessage = "Size", "Pick a size from the list.", True
name = DataValidation(type="textLength", operator="lessThanOrEqual", formula1="30", allow_blank=True)
name.errorTitle, name.error = "Name too long", "Use up to 30 letters."
sheet.add_data_validation(size)
sheet.add_data_validation(name)
size.add(f"C2:C{ROWS + 1}")
name.add(f"A2:A{ROWS + 1}")
sheet.print_title_rows = "1:1"

guide = book.create_sheet("How to fill this in")
guide.column_dimensions["A"].width = 14
guide.column_dimensions["B"].width = 80

for row, (left, right) in enumerate([
    ("Team list", "One row for each shirt. Fill in the first tab, save it, then choose Upload Excel on the order form."),
    ("Name", "What is printed on the back, up to 30 letters. It prints in capitals."),
    ("Number", "0 to 999. 07 and 7 print differently."),
    ("Size", f"{SIZES.replace(',', ', ')}. The order form tells you if your shirt is not sold in a size."),
    ("Example", "Aiman  |  7  |  M"),
], start=1):
    guide.cell(row, 1, left).font = Font(name="Arial", size=11, bold=True)
    cell = guide.cell(row, 2, right)
    cell.font = Font(name="Arial", size=11)
    cell.alignment = Alignment(wrap_text=True, vertical="top")

book.save(target)
print(target)
