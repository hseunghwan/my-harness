"""cards/*.json -> 기능 매트릭스 xlsx (요약 + 매트릭스).

usage: python matrix.py <storyboard 폴더>
"""

import os

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

from cards import load, plain_title, subtree, utf8_stdout

STATUS = {"in": "포함", "out": "별도 결제 필요", "info": "확인 불가"}
FILL = {"in": "D5E8D4", "out": "EEEEEE", "info": "DAE8FC"}
thin = Side(style="thin", color="BFBFBF")
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)
MATRIX = "기능 매트릭스"


def font(**kw):
    return Font(name="Arial", size=kw.pop("size", 10), **kw)


def header(ws, row, names, widths):
    for c, (name, width) in enumerate(zip(names, widths), 1):
        cell = ws.cell(row, c, name)
        cell.font = font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="404040")
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = BORDER
        ws.column_dimensions[get_column_letter(c)].width = width


def put(cell, value, center=False, fill=None):
    cell.value = value
    cell.font = font()
    cell.alignment = Alignment(horizontal="center" if center else "left", vertical="top", wrap_text=True)
    cell.border = BORDER
    if fill:
        cell.fill = PatternFill("solid", fgColor=fill)


def lines(text, width):
    """열 너비에 들어갈 줄 수 추정 (한글은 2칸)."""
    return sum(max(1, -(-sum(2 if ord(c) > 0x2E7F else 1 for c in p) // int(width))) for p in str(text).split("\n"))


def main():
    utf8_stdout()
    root_dir, cfg, _, children, root = load()
    out = (root_dir / cfg.get("matrix", "../feature-matrix.xlsx")).resolve()
    sections = children.get(root["id"], [])
    labels = [{**STATUS, **cfg.get("statusLabels", {})}[k] for k in STATUS]

    wb = Workbook()
    summary = wb.active
    summary.title = "요약"
    ws = wb.create_sheet(MATRIX)
    names = ["ID", "단계", "영역", "화면", "세부 기능", *labels, "비고", "기능 목적", "설명", "활용 예시", "스크린샷"]
    widths = [12, 7, 14, 22, 28, 9, 9, 9, 30, 38, 60, 44, 16]
    header(ws, 1, names, widths)

    # 영역(루트의 자식) -> 화면(영역의 자식) -> 세부 기능(그 아래 전부).
    # 하위 카드가 없는 영역은 그 자체가 화면 하나다. 하위가 있는 영역 행은 요약 집계에서 뺀다.
    rows = []
    for section in sections:
        area = plain_title(section["title"])
        screens = children.get(section["id"], [])
        rows.append((section, "영역" if screens else "화면", area, "" if screens else section["title"], ""))
        for screen in screens:
            rows.append((screen, "화면", area, screen["title"], ""))
            rows += [(c, "세부", area, screen["title"], c["title"]) for c in subtree(screen, children)[1:]]

    row = 1
    for card, level, area, screen_title, feature in rows:
        row += 1
        status = card.get("status", "info")
        values = [card["id"], level, area, screen_title, feature,
                  *("●" if status == k else "" for k in STATUS),
                  card.get("badge", ""), card.get("purpose", ""), card.get("desc", ""), card.get("example", ""),
                  card.get("image", "")]
        for c, v in enumerate(values, 1):
            key = list(STATUS)[c - 6] if 6 <= c <= 8 else None
            put(ws.cell(row, c), v, center=key is not None, fill=FILL[key] if key and v else None)
        if card.get("image"):
            link = ws.cell(row, len(names))
            link.hyperlink = os.path.relpath(root_dir / "images" / card["image"], out.parent).replace("\\", "/")
            link.font = font(color="0563C1", underline="single")
        ws.row_dimensions[row].height = 13.5 * max(lines(values[i], widths[i]) for i in (4, 8, 9, 10, 11)) + 4
    last = max(row, 2)
    ws.freeze_panes = "F2"
    ws.auto_filter.ref = f"A1:M{last}"

    summary["A1"] = "기능 매트릭스 요약"
    summary["A1"].font = font(bold=True, size=14)
    summary["A2"] = cfg.get("note", "조사한 계정의 화면에서 확인한 기준입니다.")
    summary["A2"].font = font(color="595959")
    header(summary, 4, ["영역", "화면 수", *labels, "전체 항목", "기능 목적"], [18, 10, 14, 16, 12, 10, 70])
    col = lambda letter: f"'{MATRIX}'!${letter}$2:${letter}${last}"
    for i, section in enumerate(sections):
        r = 5 + i
        put(summary.cell(r, 1), plain_title(section["title"]))
        put(summary.cell(r, 2), f'=COUNTIFS({col("C")},A{r},{col("B")},"화면")', center=True)
        for c, letter in zip((3, 4, 5), "FGH"):
            put(summary.cell(r, c), f'=COUNTIFS({col("C")},A{r},{col("B")},"<>영역",{col(letter)},"●")', center=True)
        put(summary.cell(r, 6), f"=SUM(C{r}:E{r})", center=True)
        put(summary.cell(r, 7), section.get("purpose", ""))
        summary.row_dimensions[r].height = 13.5 * lines(section.get("purpose", ""), 70) + 4
    end = 4 + len(sections)
    put(summary.cell(end + 1, 1), "합계")
    for c, letter in zip(range(2, 7), "BCDEF"):
        put(summary.cell(end + 1, c), f"=SUM({letter}5:{letter}{end})", center=True)
    put(summary.cell(end + 1, 7), "")
    summary.freeze_panes = "A5"

    for s in (summary, ws):
        s.page_setup.orientation = "landscape"
        s.page_setup.fitToWidth, s.page_setup.fitToHeight = 1, 0
        s.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "1:1"
    wb.save(out)
    print(out, row - 1, "rows")


if __name__ == "__main__":
    main()
