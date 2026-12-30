"""cards/*.json + images/ -> drawio (좌->우 트리, 루트의 자식마다 1페이지).

usage: python build.py <storyboard 폴더>
"""

import base64
import html
import io
import os
from pathlib import Path

from PIL import Image, ImageFont

from cards import load, subtree, utf8_stdout

CARD_W, IMG_H, TITLE_H = 620, 348, 56
GAP_X, GAP_Y = 220, 60
LINE_H, PARA_GAP, PAD = 15.6, 10, 12
EDGE = "strokeColor=#666666;strokeWidth=6;endSize=10;"
COLOR = {  # status -> (배지 배경, 테두리)
    "in": ("#d5e8d4", "#2d7d32"),
    "out": ("#eeeeee", "#757575"),
    "info": ("#dae8fc", "#3d6bb3"),
}
DEFAULT_LABELS = {"purpose": "기능 목적", "desc": "설명", "example": "활용 예시"}
FONTS = [
    "C:/Windows/Fonts/malgun.ttf",
    "/System/Library/Fonts/AppleSDGothicNeo.ttc",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/nanum/NanumGothic.ttf",
]


def load_font():
    for path in [os.environ.get("STORYBOARD_FONT"), *FONTS]:
        if path and Path(path).exists():
            return ImageFont.truetype(path, 13)
    raise SystemExit("한글 글꼴을 찾지 못했습니다. STORYBOARD_FONT 에 .ttf 경로를 지정하세요.")


def wrapped_lines(font, text, width):
    """단어 단위 줄바꿈을 흉내 내 줄 수를 센다. 카드 높이를 글에 맞추는 데 쓴다."""
    count = 0
    for para in text.split("\n"):
        line = ""
        count += 1
        for word in para.split(" "):
            cand = f"{line} {word}".strip()
            if font.getlength(cand) <= width:
                line = cand
                continue
            if line:
                count += 1
            line = word
            while font.getlength(line) > width:
                count += 1
                line = line[max(1, int(len(line) * width / font.getlength(line))):]
    return count


def image_uri(path):
    im = Image.open(path).convert("RGB")
    im.thumbnail((1240, 1240))
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=68, optimize=True)
    # drawio 스타일은 ';' 로 구분되므로 data URI 에서 ';base64' 를 뺀다.
    return "data:image/jpeg," + base64.b64encode(buf.getvalue()).decode()


def attr(s):
    return html.escape(s, quote=True).replace("\n", "&#10;")


def rich(s):
    return html.escape(s).replace("\n", "<br>")


def page(root_dir, labels, font, pid, name, cards, centered):
    cards = [dict(c) for c in cards]
    ids = {c["id"] for c in cards}
    kids = {}
    for c in cards:
        fields = [(labels[k], c[k]) for k in DEFAULT_LABELS if c.get(k)]
        lines = sum(1 + wrapped_lines(font, text, CARD_W - 2 * PAD - 4) for _, text in fields)
        c["fields"] = fields
        c["th"] = int(lines * LINE_H + max(0, len(fields) - 1) * PARA_GAP + 2 * PAD + 2) if fields else 0
        c["ih"] = IMG_H if c.get("image") else 0
        c["h"] = TITLE_H + c["ih"] + c["th"]
        kids.setdefault(c["parent"] if c.get("parent") in ids else None, []).append(c)

    def layout(card, depth, top):
        """자식을 먼저 쌓고 부모를 놓는다. 사용한 아래쪽 y 를 돌려준다."""
        card["x"] = depth * (CARD_W + GAP_X)
        below = kids.get(card["id"], [])
        if not below:
            card["y"] = top
            return top + card["h"]
        y = top
        for kid in below:
            y = layout(kid, depth + 1, y) + GAP_Y
        if centered:
            first, last = below[0], below[-1]
            card["y"] = (first["y"] + first["h"] // 2 + last["y"] + last["h"] // 2 - card["h"]) // 2
        else:  # 세로로 긴 페이지는 위에서부터 읽도록 부모를 첫 자식과 맞춘다
            card["y"] = top
        return max(y - GAP_Y, card["y"] + card["h"])

    layout(kids[None][0], 0, 0)
    cells = []

    def vertex(cid, value, style, x, y, w, h, parent="1"):
        cells.append(
            f'<mxCell id="{attr(cid)}" value="{attr(value)}" style="{style}" vertex="1" parent="{attr(parent)}">'
            f'<mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>'
        )

    for c in cards:
        nid = "c-" + c["id"]
        fill, stroke = COLOR[c.get("status", "info")]
        vertex(nid, "", f"rounded=0;fillColor=#ffffff;strokeColor={stroke};strokeWidth=2;container=1;collapsible=0;",
               c["x"], c["y"], CARD_W, c["h"])
        title = f'<b style="font-size:18px">{rich(c["title"])}</b><br><span style="font-size:12px">{rich(c.get("badge", ""))}</span>'
        vertex(f"{nid}-title", title, f"html=1;whiteSpace=wrap;fillColor={fill};strokeColor={stroke};align=left;spacingLeft=10;",
               0, 0, CARD_W, TITLE_H, nid)
        if c["ih"]:
            vertex(f"{nid}-img", "", f"shape=image;imageAspect=0;aspect=fixed;image={image_uri(root_dir / 'images' / c['image'])};",
                   4, TITLE_H + 2, CARD_W - 8, IMG_H - 4, nid)
        if c["th"]:
            text = "".join(
                f'<p style="margin:0 0 {0 if i == len(c["fields"]) - 1 else PARA_GAP}px 0"><b>{rich(label)}</b><br>{rich(body)}</p>'
                for i, (label, body) in enumerate(c["fields"])
            )
            vertex(f"{nid}-text", text,
                   f"html=1;whiteSpace=wrap;fillColor=none;strokeColor=none;align=left;verticalAlign=top;spacing={PAD};fontSize=13;",
                   0, TITLE_H + c["ih"], CARD_W, c["th"], nid)

    for c in cards:
        if c.get("parent") in ids:
            cells.append(
                f'<mxCell id="e-{attr(c["id"])}" edge="1" parent="1" source="c-{attr(c["parent"])}" target="c-{attr(c["id"])}" '
                f'style="edgeStyle=orthogonalEdgeStyle;rounded=1;exitX=1;exitY=0.5;entryX=0;entryY=0.5;{EDGE}">'
                '<mxGeometry relative="1" as="geometry"/></mxCell>'
            )

    return (f'<diagram id="{attr(pid)}" name="{attr(name)}"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
            + "".join(cells) + "</root></mxGraphModel></diagram>")


def main():
    utf8_stdout()
    root_dir, cfg, cards, children, root = load()
    missing = [c["id"] for c in cards if c.get("image") and not (root_dir / "images" / c["image"]).exists()]
    if missing:
        raise SystemExit(f"이미지가 없는 카드: {missing}")
    labels = {**DEFAULT_LABELS, **cfg.get("labels", {})}
    font = load_font()
    top = children.get(root["id"], [])
    pages = [page(root_dir, labels, font, "overview", cfg.get("overview", "0. 전체 지도"), [root, *top], True)]
    for section in top:
        if children.get(section["id"]):
            pages.append(page(root_dir, labels, font, section["id"], section["title"], subtree(section, children), False))
    out = (root_dir / cfg.get("output", "../storyboard.drawio")).resolve()
    out.write_text("<mxfile>" + "".join(pages) + "</mxfile>", encoding="utf-8")
    print(out, len(pages), "pages", len(cards), "cards", out.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
