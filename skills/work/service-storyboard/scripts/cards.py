"""build.py / check.py / matrix.py 가 함께 쓰는 카드 로더."""

import json
import re
import sys
from pathlib import Path


def natural(card):
    return [(0, int(p), "") if p.isdigit() else (1, 0, p) for p in card["id"].split("-")]


def load(argv=None):
    """(storyboard 폴더, 설정, 카드 목록, {부모 id: 자식 카드}, 루트) 를 돌려준다."""
    argv = sys.argv[1:] if argv is None else argv
    args = [a for a in argv if not a.startswith("--")]
    root_dir = Path(args[0] if args else ".").resolve()
    cfg_path = root_dir / "storyboard.json"
    cfg = json.loads(cfg_path.read_text(encoding="utf-8-sig")) if cfg_path.exists() else {}
    cards = []
    for f in sorted((root_dir / "cards").glob("*.json")):
        cards += json.loads(f.read_text(encoding="utf-8-sig"))
    # order 가 있는 카드(보통 최상위 메뉴)는 화면 순서대로, 나머지는 id 의 숫자 순으로 둔다.
    cards.sort(key=lambda c: (c.get("order", float("inf")), natural(c)))
    ids = [c["id"] for c in cards]
    dup = sorted({i for i in ids if ids.count(i) > 1})
    if dup:
        sys.exit(f"중복 id: {dup}")
    roots = [c for c in cards if not c.get("parent")]
    if len(roots) != 1:
        sys.exit(f"parent 가 null 인 카드는 1장이어야 합니다. 지금: {[c['id'] for c in roots]}")
    children = {}
    for c in cards:
        children.setdefault(c.get("parent"), []).append(c)
    return root_dir, cfg, cards, children, roots[0]


def subtree(card, children):
    """card 와 모든 자손을 깊이 우선 순서로 돌려준다."""
    out = [card]
    for kid in children.get(card["id"], []):
        out += subtree(kid, children)
    return out


def plain_title(title):
    return re.sub(r"^\d+\.\s*", "", title)


def utf8_stdout():
    sys.stdout.reconfigure(encoding="utf-8")
