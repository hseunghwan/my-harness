# NLT API notes — observed 2026-09-05–06

NLT is a Bubble app (`basic-function-test`). This is an observed private browser protocol, not a documented public REST contract. IDs can change after deployment. Use live captures and inspect metadata if they differ.

## Routes

| Route | Observed purpose |
|---|---|
| GET `/api/1.1/init/data?location=...` | Bootstrap data |
| POST `/elasticsearch/msearch`, `/search`, `/mget`, `/maggregate`, `/bulk_watch` | Bubble reads/subscriptions; body uses opaque `z`, `y`, `x` values. Replay only a captured owner-scoped read if necessary; no invented query format. |
| POST `/elasticsearch/modify` | Record autobinding update; native app encrypts the observed change set. Tested tracker updates below. |
| POST `/workflow/start` | JSON workflow execution; creates tested |
| `/user/m`, `/user/hi`, `/user/apm` | Telemetry, not record CRUD |

`window.app.user_types` exposes type schemas; `app['%ed']` contains reusable elements; `app['%p3']` page definitions. Nodes use `%x` type, `%p` properties, `%wf` workflows, `%el` children. Traverse values looking for node `id`; workflow dictionary keys need not equal workflow IDs.

Create body includes `user_id`, app revision fields, timezone, and `calls[]`: `client_state.element_state`, element instances, page/element/workflow IDs, fresh `run_id`, `server_call_id`, UID generator, random seed and timestamp. Preserve the captured structure. In each ordinary input state change BOTH `value` and `value_that_is_valid`.

Same-origin browser fetch retains auth. Preserve observed Content-Type, Accept, X-Requested-With and X-Bubble-* headers. Do not copy Cookie, Authorization or browser-managed headers. Responses may be normal JSON, a JSON string, or backslash-escaped JSON without outer quotes; `decode_body()` handles these observed forms.

A confirmed create has `response[server_call_id].outcome == 'success'`, and `step_results[action_id].return_value == '<scope>__LOOKUP__<record-id>'`. Never retry merely because the expected record ID was not found under run_id.

## Experience create

- Page: `bXRxN2`; reusable `boiYh` (`my_exps_free`).
- Workflow: `boiYH`; button `boiVr`; NewThing action `boilL`.
- Actual type: `_nlt_000_jaseo_maker_total_data`. The old experience-named type is not used by this UI.

| Input-state suffix | DB field | Value |
|---|---|---|
| boiVf | step1_exp_contents_text | 1–149 UTF-16 units |
| boiUw | step1_exp_start_date_date | epoch milliseconds, Asia/Seoul |
| boiUx | step1_exp_end_date_date | epoch milliseconds |
| boiUe | step1_exp_period_text | UI period text |
| boiVP | step1_exp_category_text | e.g. 정규입사경험; currently preserved from template |
| boiln | step2_job_text via selected lookup's 1_______text | selected job lookup, preserved from template |

The helper only overrides the first four fields. Capture a separate UI template for a different category/job; do not silently inherit an unrelated job. A paid reusable exists but its workflow is untested.

UI: native select values are JSON-quoted strings (`"정규입사경험"`). Job autocomplete requires choosing the suggestion and then the matching result row. Text entry alone doesn't select a job. Date fields use Pickadate: its `.set('select', [year,zeroBasedMonth,day])` can move the calendar, but click the actual gridcell for Bubble state to update. Set start and end separately because start changes can rerender end.

## Company research create

- Reusable `brMYk`; root runtime state suffix `brMnj` (metadata root `brMYj`).
- Workflow `brMmW`; button `brMbr`; create action `brMmb`.
- Type `_nlt_066_ch_such_company`.

| Input-state suffix | DB field | Meaning |
|---|---|---|
| brMZz | ____text | company name |
| brMaD | ____1_text via option display | company size option or null |
| brMaz | ___1_text | growth/revenue |
| brMao | te_text | reputation/customer support |
| brMad | t1_text | questions/confirmed interview information |
| brMbX | ___2_text | summary and sources |
| brMbS | ______text | reflection/application notes |
| brMnj.custom._____ | __1_text | job text |
| brMnj.custom._____1 | __2_text | industry text |

Size options: `___` 대기업, `____` 중견기업, `____0` 중소기업, `____1` 스타트업, `____2` 공공기관/공기업, `____3` 해외기업, `ngo` NGO. Unknown size `null` was created and verified as blank in the UI.

`brMnj` input to helper is an object containing exactly the two custom state keys above; do not wrap them in value/value_that_is_valid. UI save requires company, size, job, industry, summary, reflection and at least one research field. API null size is supported; preserve unknown rather than make up a classification. Observed Orca click sometimes did not fire the large form's save; after confirming no request and no created row, native DOM `.click()` on the exact visible enabled save button worked.

## Application tracker — discovered schema

Type `_nlt_030_changeup_portfolio`, reusable `biSrT0`.
Create workflow `biURt6`, NewThing `biURz6`.
Input states: company biTAh0, size biTAr0, industry biTAb0, job bojfL, deadline biTAy0, job family bojep, posting link brPnr.
DB fields: company ____text; size _____text; job __2_text; industry __3_text; job family ___2_text; link ____3_text; deadline ___date; memo __11_text; strategy ____1_text; submitted __7_boolean; document_test_text/interview_test_text/final_result_text are result text fields. Numerous older result booleans coexist; inspect the current edit workflow rather than guessing their meaning.
2026-09-11: the create UI did not send a request until a posting link was entered, even though its save button appeared enabled. The API helper supports an empty posting link and null deadline. UI requires deadline date+time. Do not invent a deadline for rolling recruitment or use record creation time as an actual submission date. Schema contains a formatted submission-date text field `____________text` and routine-submission date `____1_date`; verify their semantics before writing history.


### Tracker create and submission boundary (verified)

The helper's `portfolio` mode requires all seven input states above. Each is a string except deadline, which is epoch milliseconds or null. Empty size and null deadline were saved and verified for historical rolling applications. Do not inherit a previous posting's deadline. UI date/time plugins are Pickadate and Pickatime (one-minute interval); select the actual calendar/time option after setting it.

Submission checkbox opens a selector for up to five experiences. It displays experience summaries but the save workflow resolves matching current-user experience IDs. Saving is workflow `boHJf1`, action `boHSN1`, button `boHHc1`. This sets `__7_boolean=true`, `____1_date=Current Date/Time`, and `____________text` to today's date. The UI provides no historical/unknown submission-date input. Use the scoped update below for evidence-backed historical submissions with unknown dates. Future submissions made today can use the normal UI within the user's task authorization.

### Historical tracker update (verified 2026-09-06)

The normal document dropdown also stamps `_______date` with the current date. Its stored result text and the submitted flag can instead be updated while keeping unknown dates null. Verified on three actual historical records, with reload and server readback: submitted=true for all; document result 합격, 불합격, null respectively. Do not populate older result booleans by guessing.

Observed plaintext immediately before native serialization/encryption:

```json
{"appname":"basic-function-test","app_version":"live","data":{"type":"custom._nlt_030_changeup_portfolio","items":[{"id":"<record-id>","changes":{"0":{"key":"__2_text","value":"<job> "}}}]}}
```

The native request to `/elasticsearch/modify` is encrypted into `z/y/x`. Do not send this plaintext as a guessed REST body or extract encryption keys. [tracker_update.js](../scripts/tracker_update.js) provides a short-lived, one-shot serializer adapter that substitutes only this exact job change on the verified owner/company/record. It then restores the native serializer, allowing the app to encode and submit the change normally. No authentication material is collected.

Allowed changes: `__2_text` normalized job (required); `__7_boolean` submitted; `____1_date` submission date (only null tested); `____________text` formatted submission date (only empty string tested, server normalizes to null); `document_test_text` null or one of 미진행/발표대기/합격/불합격; `_______date` document announcement date (only null tested); `__11_text` source-backed memo. Known historical dates, other types and deletes are not implemented.

Procedure:

1. Snapshot the authenticated owner page and read the existing record. To read, replay only an observed successful `/elasticsearch/msearch` or `/mget` POST in that same tab with its exact captured body and safe headers. Decode with `workflow.decode_body`. Recursively accept records with `_type == custom._nlt_030_changeup_portfolio`, exact `_id`, and `Created By` lookup suffix equal to owner. Wrapper hits without owned source fields are insufficient. Filter network and response data in memory; do not archive unrelated records or credentials.
2. Build JSON args `{owner,id,company,changes}` from that verified record and evidence. Include normalized job, null submission date and blank formatted date when setting submitted true. Include null announcement date when the historical result date is unknown. Preserve unrelated fields.
3. Load the adapter file through `orca eval`, followed by `installNLTUpdate(<JSON args>)`. It installs for at most 30 seconds. In the same tab immediately find the unique company textarea (`placeholder.trim() === "기업명"`), walk to its row containing `textarea[placeholder=직무]`, and enter the normalized job plus **one trailing space**. Dispatch native input/change and blur, or fill the freshly observed job ref. This exact transient value is the adapter's trigger; the API writes the normalized role.
4. Inspect `window.__nltUpdate.matched === 1` and `verifiedOwner === true`. On a trigger error, call `window.__nltUpdate?.restore()` in a finally block. Reload clears the observer. A mismatch is not success; do not retry without inspecting the record. If the observer fails to match, the ordinary job edit may have saved the trailing space.
5. Confirm the modify request completed, reload, and replay a captured read to compare every intended field. Check the visible checkbox/dropdown too. The current list expansion shows submitted experience selectors, not the memo field; verify memo persistence through the owned record read and retain it locally. HTTP 200 and matched=1 alone do not establish persistence. Record verified values in the local manifest.

The UI renders null stage results as **미진행** for submitted rows; that placeholder does not establish that no interview happened. Put unknown outcomes and known interview dates in the memo. Do not turn unknown into 발표대기 or infer an interview pass from optimistic notes. Local historical evidence remains necessary for accurate stage/date statistics.

Check the adapter without live writes:

```sh
node <skill-dir>/scripts/test_tracker_update.cjs
```

Company helper requires every editable field explicitly, preventing omitted research or size from silently inheriting a previous company's data. Use empty research strings and null size when unknown.
