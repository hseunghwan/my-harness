"""카드 데이터와 스크린샷을 검사하고 모아 보기 시트를 만든다.

usage: python check.py <storyboard 폴더> [--formal-ko]
"""

import re
import sys

from PIL import Image, ImageDraw

from cards import load, subtree, utf8_stdout

COLS, ROWS, W, H = 5, 7, 384, 215
END = r"(?=$|\)| \(| ·|,)"


def red_pixels(im):
    return sum(n for n, (r, g, b) in im.getcolors(maxcolors=im.width * im.height) if r > 225 and g < 45 and b < 45)


def informal(card):
    """합니다체가 아닌 문장과 '~음/~됨' 으로 끝나는 배지."""
    found = []
    for key in ("purpose", "desc", "example"):
        for s in re.split(r"(?<=\.)\s+|\n", card.get(key, "")):
            s = s.strip()
            if re.search(r"[가-힣]", s) and not re.search(r"니다[.)'\"]*$", s):
                found.append((key, s[-30:]))
    if re.search(r"(없음|않음|됨|확인함)" + END, card.get("badge", "")):
        found.append(("badge", card["badge"][-30:]))
    return found


def main():
    utf8_stdout()
    root_dir, _, cards, children, root = load()
    reached = {c["id"] for c in subtree(root, children)}
    print("카드", len(cards))
    print("고아 카드:", [c["id"] for c in cards if c["id"] not in reached])
    print("잘못된 status:", [c["id"] for c in cards if c.get("status", "info") not in ("in", "out", "info")])

    images, missing, nobox = [], [], []
    for c in cards:
        if not c.get("image"):
            continue
        path = root_dir / "images" / c["image"]
        if not path.exists():
            missing.append(c["id"])
            continue
        im = Image.open(path).convert("RGB")
        images.append((c["id"], im.resize((W - 4, H - 4))))
        if red_pixels(im) < 80:
            nobox.append(c["id"])
    print("이미지 없음:", missing)
    print("빨간 박스가 없거나 아주 작음:", nobox)

    if "--formal-ko" in sys.argv:
        found = [(c["id"], k, s) for c in cards for k, s in informal(c)]
        print("합니다체 아님:", len(found))
        for row in found[:60]:
            print("  ", *row)

    sheets = root_dir / "sheets"
    sheets.mkdir(exist_ok=True)
    for old in sheets.glob("sheet*.jpg"):
        old.unlink()
    per = COLS * ROWS
    for n in range((len(images) + per - 1) // per):
        sheet = Image.new("RGB", (W * COLS, H * ROWS), "white")
        draw = ImageDraw.Draw(sheet)
        for i, (cid, thumb) in enumerate(images[n * per:(n + 1) * per]):
            x, y = (i % COLS) * W, (i // COLS) * H
            sheet.paste(thumb, (x, y))
            # 라벨은 아래쪽에 둔다. 위에 두면 상단 메뉴의 박스를 가린다.
            draw.rectangle([x, y + H - 17, x + 130, y + H - 4], fill="black")
            draw.text((x + 3, y + H - 16), cid, fill="white")
        sheet.save(sheets / f"sheet{n:02d}.jpg", quality=75)
    print("모아 보기:", sheets)


if __name__ == "__main__":
    main()
