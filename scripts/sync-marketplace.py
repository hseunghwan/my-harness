#!/usr/bin/env python3
"""Validate skills/<category>/<name>/SKILL.md and regenerate .claude-plugin/marketplace.json.

Each category folder under skills/ becomes one Claude Code plugin (e.g. work, life).
Run after adding, removing or renaming a skill. Exit code 1 on validation errors.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILLS = ROOT / "skills"
OUT = ROOT / ".claude-plugin" / "marketplace.json"
NAME_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
DESCRIPTIONS = {
    "work": "Skills for development and company work",
    "life": "Skills for personal life outside work",
}


def frontmatter(path):
    m = re.match(r"^---\n(.*?)\n---", path.read_text(encoding="utf-8"), re.S)
    if not m:
        return None
    fields = {}
    for line in m.group(1).splitlines():
        kv = re.match(r"^([A-Za-z-]+):\s*(.*)$", line)
        if kv:
            fields[kv.group(1)] = kv.group(2).strip().strip('"')
    return fields, m.group(1)


def main():
    errors, warnings, plugins, seen = [], [], [], {}
    for cat in sorted(p for p in SKILLS.iterdir() if p.is_dir()):
        names = []
        for skill in sorted(p for p in cat.iterdir() if p.is_dir()):
            md = skill / "SKILL.md"
            where = md.relative_to(ROOT)
            if not md.exists():
                errors.append(f"{where}: missing")
                continue
            parsed = frontmatter(md)
            if parsed is None:
                errors.append(f"{where}: no frontmatter")
                continue
            fields, raw = parsed
            if fields.get("name") != skill.name:
                errors.append(f"{where}: name '{fields.get('name')}' != folder '{skill.name}'")
            if not NAME_RE.match(skill.name):
                errors.append(f"{where}: folder name must be lowercase-hyphen")
            if not fields.get("description"):
                errors.append(f"{where}: description missing")
            if not raw.isascii():
                warnings.append(f"{where}: non-ASCII frontmatter (APM warns)")
            if skill.name in seen:
                errors.append(f"{where}: duplicate name, also in {seen[skill.name]}")
            seen[skill.name] = cat.name
            names.append(f"./{skill.name}")
        if names:
            plugins.append({
                "name": cat.name,
                "description": DESCRIPTIONS.get(cat.name, f"{cat.name} skills"),
                "source": f"./skills/{cat.name}",
                "strict": False,
                "skills": names,
            })

    for w in warnings:
        print("warn:", w)
    if errors:
        for e in errors:
            print("error:", e)
        sys.exit(1)

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps({
        "name": "my-harness",
        "owner": {"name": "hseunghwan"},
        "metadata": {"description": "Personal agent skills, split into work and life"},
        "plugins": plugins,
    }, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    total = sum(len(p["skills"]) for p in plugins)
    print(f"wrote {OUT.relative_to(ROOT)}: {len(plugins)} plugins, {total} skills")


if __name__ == "__main__":
    main()
