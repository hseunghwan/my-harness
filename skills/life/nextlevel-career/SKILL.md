---
name: nextlevel-career
description: Manage experiences, application history, and company research on nextleveltransform.com using an authenticated Orca browser and observed Bubble workflow APIs. Use for NLT career records or importing Jinsei career evidence, rather than general resume writing.
---

# Nextlevel career records

Use the user's signed-in Orca tab. Load `orca-cli` and its version-matched guide (`orca skills get orca-cli` on this Mac). Ask for login only if the account page is unauthenticated. The user enters credentials directly; never export cookies or authentication tokens.

## Evidence and data model

- Experience = reusable, source-backed achievement; keep full evidence locally and a 1–149 UTF-16-unit summary on NLT.
- Company research = dated research with original source links. Importing historical research does not make its facts current. Retain uncertainty and distinguish public salary averages from an offer.
- 취업 포트폴리오 = application tracker, not a document upload gallery. A generated resume is not proof of submission. Preserve the actual submitted version, unknown submission date, and known result independently.
- Never turn project-level months into exact task dates without recording the normalization. The experience UI can display a next-day end when start=end; inspect displayed dates as well as text.
- Do not copy another record's company size, job, industry, deadline, or result. Unknown company size can be saved as null by the observed company workflow. Its job/industry are text fields.
- In Jinsei use `이력서/agent-playground/` for import manifests and retain original `ME`, strategy, and HTML evidence. The 2026-09-05 import lives in `이력서/agent-playground/2026-09-05_NLT/`.

## Browser and API workflow

Read [references/api.md](references/api.md) for tested routes, state fields, and UI traps.

1. Identify the exact Orca page and authenticated `/mypage/<owner>` URL. Inspect existing records before adding anything.
2. Start network capture, then save one **real intended** record in the relevant UI. Do not create a disposable test entry in the user's account.
3. Use the captured `/workflow/start` request as the session/revision-specific template. Filter network data in memory: unrelated analytics and login requests can contain sensitive data. Do not dump a full HAR.
4. For tested creates, run the helper below. It validates without `--apply`. Apply once under the user's existing task authorization, then reload and verify the intended record. Record its returned ID and source in the local manifest.
5. On an ambiguous failure, inspect the list before any retry. HTTP 200 is insufficient; Bubble's per-call result must succeed and contain the create action's return value. A successful server response is keyed by **server_call_id**, not run_id.

```sh
python3 <skill-dir>/scripts/workflow.py --page <page-id> --owner <owner-id> \
  --kind experience --values /tmp/values.json
# Same command plus --apply creates once.
python3 -m unittest discover -s <skill-dir>/scripts
```

`--kind company` and `--kind portfolio` are also tested. Portfolio creates a tracker row only; it does not confirm submission. Inputs use observed element IDs (see API reference). Use JSON files, not shell interpolation of resume text. The helper preserves current session metadata and executes same-origin `fetch` through Orca; it does not support detached token-based REST access.

Network captures may disappear after browser/runtime restart. Recapture a real UI save if no matching template exists. Do not guess the body or invoke arbitrary workflow IDs. For historical tracker submission/result updates with unknown dates, use the verified one-shot adapter and readback procedure in [references/api.md](references/api.md#historical-tracker-update-verified-2026-09-06). `workflow.py` implements creates; `scripts/tracker_update.js` supports the narrowly tested updates. Other updates and deletes require their own observed UI workflow and record-specific scope. Never reuse the site's telemetry endpoints as data mutation APIs.

Site notice observed 2026-09-05: maintenance is normally 23:00–05:00 KST, with possible data loss. Keep a local manifest and verify persistence; if the site is in maintenance, finish local preparation and clearly report pending external writes.
