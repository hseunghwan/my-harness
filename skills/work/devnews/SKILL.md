---
name: devnews
description: Look up recent developer news from the user's personal knowledge base. Use when a task needs current information the model may not know, such as recent releases, breaking API changes, newly disclosed security vulnerabilities or CVEs, new tools, or real-world use cases of a technology. Also use when the user says "개발소식", "최근 소식", "요즘 나온", or asks what changed recently in a library.
---

# 개발소식 지식베이스

The knowledge base is at `~/llmwiki/개발소식지식베이스/wiki/`. It is collected automatically from developer news feeds and maintained by another agent. Read it. Never edit it.

1. Read `index.md`. Each line is a page link with a one-line summary.
2. Open only the pages that match the question. Page types are `article`, `topic`, `tech`, and `digest`.
3. For list questions such as "recent vulnerabilities", grep page frontmatter (`tags`, `cve`, `published_at`) instead of reading every page.
4. Pages with `status: outdated` describe something that was replaced. Say so if you use them.
5. Cite the page path and the `source_url` from its frontmatter.

If nothing relevant is there, say the knowledge base has no entry and continue with what you know, marked as possibly outdated.

Do not read any other folder under `~/llmwiki/`. The others are private.
