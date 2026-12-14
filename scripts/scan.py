#!/usr/bin/env python3
"""Find skills, plugins, marketplaces, rules, MCP servers and project skill sets on this
machine that are neither in skills/ nor recorded in docs/external.md.

  python3 scripts/scan.py           # report only
  python3 scripts/scan.py --write   # append new items to the "미분류" table in docs/external.md

Items are keyed by (kind, name). Locations are informational.
"""
import json
import re
import sys
from pathlib import Path

HOME = Path.home()
ROOT = Path(__file__).resolve().parent.parent
REGISTRY = ROOT / "docs" / "external.md"
WORKSPACE = HOME / "workspace"
UNSORTED = "## 미분류"
PROJECT_SKILL_DIRS = [".claude/skills", ".agents/skills", ".codex/skills", ".claude/agents", ".claude/commands"]


def tilde(p):
    return str(p).replace(str(HOME), "~", 1)


def load_json(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def skill_locks():
    sources = {}
    files = [HOME / ".agents/.skill-lock.json", WORKSPACE / "skills-lock.json", *WORKSPACE.glob("*/skills-lock.json")]
    for f in files:
        for name, v in (load_json(f).get("skills") or {}).items():
            sources.setdefault(name, v.get("source", ""))
    return sources


def collect():
    found = {}

    def add(kind, name, where, source=""):
        item = found.setdefault((kind, name), {"where": [], "source": source})
        if where not in item["where"]:
            item["where"].append(where)
        item["source"] = item["source"] or source

    locks = skill_locks()

    for base in [HOME / ".claude/skills", HOME / ".agents/skills", HOME / ".codex/skills", HOME / ".codex/skills/.system"]:
        if not base.is_dir():
            continue
        for d in sorted(base.iterdir()):
            if d.name.startswith(".") or d.name == "synced" or not (d / "SKILL.md").exists():
                continue
            src = locks.get(d.name, "")
            if d.is_symlink():
                src = src or "link → " + tilde(d.resolve())
            add("skill", d.name, tilde(base), src)

    for manifest in (HOME / ".claude/skills/synced").glob("*/manifest.json"):
        for s in load_json(manifest).get("skills", []):
            add("skill", s["name"], "claude.ai 동기화", "own" if s.get("isOwn") else s.get("source", ""))

    for key, entries in (load_json(HOME / ".claude/plugins/installed_plugins.json").get("plugins") or {}).items():
        for e in entries:
            where = "user" if e.get("scope") == "user" else tilde(e.get("projectPath", "?"))
            add("plugin", key, where)
    for manifest in (HOME / ".claude/plugins/synced").glob("*/manifest.json"):
        for p in load_json(manifest).get("plugins", []):
            add("plugin", p["name"] + "@claude.ai", "claude.ai 동기화")

    for name, v in load_json(HOME / ".claude/plugins/known_marketplaces.json").items():
        s = v.get("source", {})
        add("marketplace", name, "user", s.get("repo") or s.get("url") or tilde(s.get("path", "")))

    for f in sorted((HOME / ".claude/rules").glob("*.md")):
        add("rule", f.stem, "~/.claude/rules")

    for name in (load_json(HOME / ".claude.json").get("mcpServers") or {}):
        add("mcp", name, "~/.claude.json")

    projects = [p for p in sorted(WORKSPACE.glob("*")) if p.is_dir() and p.name != "orca-wt"]
    projects += sorted(p for p in (WORKSPACE / "orca-wt").glob("*") if p.is_dir())
    for p in projects:
        dirs = [d for d in PROJECT_SKILL_DIRS if (p / d).is_dir() and any((p / d).iterdir())]
        plugins = []
        for s in [p / ".claude/settings.json", p / ".claude/settings.local.json"]:
            plugins += list((load_json(s).get("enabledPlugins") or {}).keys())
        for x in plugins:
            add("plugin", x, tilde(p))
        if dirs or plugins:
            note = ", ".join(dirs + [f"plugin {x}" for x in plugins])
            add("project", str(p.relative_to(WORKSPACE)), tilde(p), note)
    return found


def harness_skills():
    return {p.parent.name for p in (ROOT / "skills").glob("*/*/SKILL.md")}


def registry_keys(text):
    keys = set()
    for line in text.splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if line.lstrip().startswith("|") and len(cells) >= 7 and cells[0] not in ("이름", "") and not set(cells[0]) <= set("-: "):
            keys.add((cells[1], cells[0].strip("`")))
    return keys


def main():
    write = "--write" in sys.argv
    text = REGISTRY.read_text(encoding="utf-8")
    known = registry_keys(text)
    mine = harness_skills()
    found = collect()

    new = {k: v for k, v in found.items() if k not in known and not (k[0] == "skill" and k[1] in mine)}
    gone = sorted(k for k in known if k not in found and not (k[0] == "skill" and k[1] in mine))

    if new:
        print(f"새 항목 {len(new)}개 (skills/에도 {REGISTRY.name}에도 없음):")
        for (kind, name), v in sorted(new.items()):
            print(f"  {kind:11} {name:40} {', '.join(v['where'])}  {v['source']}")
    else:
        print("새 항목 없음")
    if gone:
        print(f"\n이 PC에서 찾지 못한 기록 {len(gone)}개 (다른 PC 전용이거나 삭제됨):")
        for kind, name in gone:
            print(f"  {kind:11} {name}")

    if write and new:
        rows = "".join(
            f"| `{name}` | {kind} | ? | {v['source'] or '?'} | 미분류 | {', '.join(v['where'])} | scan 추가 |\n"
            for (kind, name), v in sorted(new.items())
        )
        if UNSORTED not in text:
            sys.exit(f"'{UNSORTED}' 섹션이 {REGISTRY.name}에 없습니다")
        head, tail = text.split(UNSORTED, 1)
        section, sep, rest = tail.partition("\n## ")
        text = head + UNSORTED + section.rstrip("\n") + "\n" + rows + ("\n" + sep + rest if sep else "")
        REGISTRY.write_text(text, encoding="utf-8")
        print(f"\n{len(new)}개를 '{UNSORTED}'에 추가했습니다. 분류와 관리 열을 채운 뒤 알맞은 섹션으로 옮기세요.")


if __name__ == "__main__":
    main()
