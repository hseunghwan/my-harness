// 코레일(korail.com) 열차 조회 → 조건 맞는 열차 예약 / 취소표 감시 / (선택) 예약대기 신청.
// run.sh 가 앞에 `const CONFIG_PATH = "...", MODE = "...";` 를 붙여 ego-browser nodejs 로 실행한다.
// MODE: probe(조회 조건 세팅 + 열차표 출력) | dry(판정 2회, 예약 안 함) | watch(감시·예약)
/* global CONFIG_PATH, MODE, SCRIPTS_DIR, taskSpace */
const fs = await import("node:fs/promises");
const path = await import("node:path");

const cfg = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
const dir = cfg.workDir || path.dirname(CONFIG_PATH);
const slug = path.basename(CONFIG_PATH).replace(/\.json$/, "");
const LOG = `${dir}/${slug}.log`, LOCK = `${dir}/${slug}.lock`, DONE = `${dir}/${slug}.done`;
const HOOK = await fs.readFile(`${SCRIPTS_DIR}/korail-hook.js`, "utf8");

// ---- 설정 ----
const C = {
  dep: cfg.dep, arr: cfg.arr, date: cfg.date,             // "풍기", "청량리", "20261211"
  trains: (cfg.trains || []).map(String),                 // 우선순위 순 열차번호. 비우면 시간창 안 모든 열차(출발 빠른 순)
  timeFrom: cfg.timeFrom || "0000", timeTo: cfg.timeTo || "2359",
  seatClass: cfg.seatClass || "gen",                       // gen | spe | any(일반 우선)
  adults: cfg.adults || 1,
  waitlist: !!cfg.waitlist, waitlistSpecial: !!cfg.waitlistSpecial,
  intervalMs: [cfg.intervalSec?.[0] ?? 5, cfg.intervalSec?.[1] ?? 10].map(s => s * 1000),
  logEvery: cfg.logEvery || 30,
  space: cfg.browser?.space, pageLabel: cfg.browser?.page || "p1",
};
for (const k of ["dep", "arr", "date"]) if (!C[k]) throw new Error(`config.${k} 필요`);
const KO_DATE = `${C.date.slice(0, 4)}년${C.date.slice(4, 6)}월${C.date.slice(6, 8)}일`;
const hhmm = tm => `${tm.slice(0, 2)}:${tm.slice(2, 4)}`;

// ---- 로그 · 알림 ----
const log = (...a) => fs.appendFile(LOG, [new Date().toLocaleString("ko-KR"), `[${MODE}]`, ...a.map(x => typeof x === "string" ? x : JSON.stringify(x))].join(" ") + "\n");
const out = (...a) => { console.log(...a); return log(...a); };
let env = {};
if (cfg.notify?.envFile) {
  try {
    env = Object.fromEntries((await fs.readFile(cfg.notify.envFile, "utf8")).split("\n")
      .filter(l => l.includes("=") && !l.trim().startsWith("#"))
      .map(l => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().split(/\s+#/)[0].replace(/^["']|["']$/g, "")]; }));
  } catch (e) { await log("env 읽기 실패", e.message); }
}
async function notify(text) {
  await log("알림", text.replace(/\n/g, " / "));
  if (MODE !== "watch") return;
  try { if (env.TG_TOKEN && env.TG_CHAT) await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chat_id: env.TG_CHAT, text, disable_web_page_preview: true }) }); } catch (e) { await log("텔레그램 실패", e.message); }
  try { if (env.JANDI_URL) await fetch(env.JANDI_URL, { method: "POST", headers: { Accept: "application/vnd.tosslab.jandi-v2+json", "content-type": "application/json" }, body: JSON.stringify({ body: text, connectColor: "#1E5AE0" }) }); } catch (e) { await log("잔디 실패", e.message); }
}

// ---- 단일 인스턴스 ----
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
if (MODE === "watch") await fs.writeFile(LOCK, RUN_ID);
const alive = async () => {
  if (MODE !== "watch") return true;
  try { await fs.access(DONE); return false; } catch {}
  try { return (await fs.readFile(LOCK, "utf8")).trim() === RUN_ID; } catch { return false; }
};
const finish = async why => { await log("완료 표시", why); await fs.writeFile(DONE, why); await fs.rm(LOCK, { force: true }); };

// ---- 브라우저 ----
const task = await taskSpace(C.space);
const page = task.page(C.pageLabel);
await page.cdp("Page.enable");
await page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
const sleep = ms => page.waitForTimeout(ms);

async function dialogs() {
  return page.evaluate(() => [...document.querySelectorAll('[role=dialog],.layer,.popup,.modal')]
    .filter(d => d.offsetParent && d.innerText.trim()).map(d => d.innerText.replace(/\s+/g, " ").slice(0, 200)));
}
// 보이는 dialog 중 text 패턴에 맞는 것의 버튼(label) 클릭. 클릭했으면 그 dialog 문구 반환
async function pressInDialog(pattern, label) {
  return page.evaluate(({ src, label }) => {
    const re = new RegExp(src);
    const d = [...document.querySelectorAll('[role=dialog],.layer,.popup,.modal')].find(x => x.offsetParent && re.test(x.innerText));
    if (!d) return null;
    const b = [...d.querySelectorAll("button,a")].find(x => x.offsetParent && x.innerText.trim() === label);
    if (!b) return null;
    b.click();
    return d.innerText.replace(/\s+/g, " ").slice(0, 200);
  }, { src: pattern.source, label });
}
// 요소 위를 덮는 실제 클릭 대상(요소 중심점의 최상단)에 data 속성을 달아 클릭
async function clickCovering(selector, tag, label) {
  const ok = await page.evaluate(({ selector, tag }) => {
    const el = document.querySelector(selector); if (!el) return false;
    const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    (top?.closest("button,a") || top || el).setAttribute("data-k", tag); return true;
  }, { selector, tag });
  if (!ok) throw new Error(`${selector} 없음`);
  await page.click(`[data-k="${tag}"]`, { label });
}
async function lastSched(since) {
  await page.waitForFunction(s => (window.__korailSched || []).some(x => x.at >= s), since, { timeout: 25000 });
  return page.evaluate(() => window.__korailSched.at(-1));
}
const loggedIn = () => page.evaluate(() => /로그아웃/.test(document.body?.innerText || ""));

// 조회 조건(역·날짜)을 세팅해 열차목록 페이지로. 날짜는 응답의 요청값(txtGoAbrdDt)으로 결정론적으로 맞춘다.
async function setupSearch() {
  let since = Date.now();
  await page.goto("https://www.korail.com/ticket/main", { timeout: 30000 });
  await sleep(2500);
  await pressInDialog(/./, "창닫기");
  if (!(await loggedIn())) throw Object.assign(new Error("로그인 안 됨"), { fatal: true });
  for (const [sel, name, tag] of [["#labelstart", C.dep, "ks"], ["#labelend", C.arr, "ke"]]) {
    if ((await page.evaluate(s => document.querySelector(s)?.value, sel)) === name) continue;
    await clickCovering(sel, tag, `${name} 선택`);
    await page.waitForSelector("input[name=searchTxt]", { timeout: 8000 });
    await page.fill("input[name=searchTxt]", name);
    await sleep(1200);
    const hit = await page.evaluate(name => {
      const as = [...document.querySelectorAll("a")].filter(a => a.offsetParent && a.innerText.trim() === name);
      if (as.length) as[as.length - 1].setAttribute("data-k", "stn"); return as.length;
    }, name);
    if (!hit) throw Object.assign(new Error(`역 이름 '${name}' 검색 결과 없음`), { fatal: true });
    await page.click('[data-k="stn"]', { label: name });
    await sleep(800);
    const v = await page.evaluate(s => document.querySelector(s)?.value, sel);
    if (v !== name) throw Object.assign(new Error(`역 세팅 실패 ${sel}=${v}`), { fatal: true });
  }
  since = Date.now();
  await page.click("text=열차 조회하기", { label: "열차 조회" });
  await page.waitForURL(/search\/list/, { timeout: 20000 });
  let s = await lastSched(since);
  for (let i = 0; i < 40 && s.req.txtGoAbrdDt !== C.date; i++) {
    const dir = s.req.txtGoAbrdDt < C.date ? "다음날" : "이전날";
    since = Date.now();
    await page.click(`text="${dir}" >> nth=0`, { label: dir });
    s = await lastSched(since);
  }
  if (s.req.txtGoAbrdDt !== C.date) throw Object.assign(new Error(`날짜 맞추기 실패 ${s.req.txtGoAbrdDt}`), { fatal: true });
  if (String(s.req.txtPsgFlg_1) !== String(C.adults))
    throw Object.assign(new Error(`인원 불일치: 어른 ${s.req.txtPsgFlg_1}명으로 조회됨. 메인 화면 인원 선택에서 ${C.adults}명으로 바꾼 뒤 다시 실행`), { fatal: true });
  return s;
}

// 조회 응답 검증 + 후보 열차 목록(우선순위 순)
function candidates(s) {
  const { req, res } = s;
  if (req.txtGoAbrdDt !== C.date || req.txtGoStart !== C.dep || req.txtGoEnd !== C.arr)
    return { fatal: `조회 조건 불일치 ${req.txtGoAbrdDt} ${req.txtGoStart}→${req.txtGoEnd}` };
  if (!/^IRG0/.test(String(res.h_msg_cd))) return { error: `응답 ${res.h_msg_cd} ${res.h_msg_txt}` };
  const all = (res.trn_infos?.trn_info || []).filter(t => t.h_dpt_dt === C.date && t.h_dpt_rs_stn_nm === C.dep && t.h_arv_rs_stn_nm === C.arr);
  let list;
  if (C.trains.length) {
    list = [];
    for (const no of C.trains) {
      const m = all.filter(t => t.h_trn_no === no);
      if (m.length !== 1) return { fatal: `열차 ${no} 가 응답에 ${m.length}건 (${C.date} ${C.dep}→${C.arr})` };
      list.push(m[0]);
    }
  } else {
    list = all.filter(t => t.h_dpt_tm.slice(0, 4) >= C.timeFrom && t.h_dpt_tm.slice(0, 4) <= C.timeTo).sort((a, b) => a.h_dpt_tm.localeCompare(b.h_dpt_tm));
    if (!list.length) return { fatal: `${hhmm(C.timeFrom)}~${hhmm(C.timeTo)} 출발 열차 없음` };
  }
  return { all, list };
}
const classesFor = () => C.seatClass === "any" ? ["gen", "spe"] : [C.seatClass];
const apiOpen = (t, cls) => cls === "gen" ? t.h_gen_rsv_cd === "11" && t.h_rsv_psb_flg === "Y" : t.h_spe_rsv_cd === "11";
const desc = t => `${t.h_trn_clsf_nm} ${t.h_trn_no} ${t.h_dpt_tm_qb}→${t.h_arv_tm_qb} 일반:${t.h_gen_rsv_nm}(${t.h_gen_rsv_cd}) 특실:${t.h_spe_rsv_nm}(${t.h_spe_rsv_cd}) 대기:${t.h_wait_rsv_flg}`;

// 화면에서 같은 열차·같은 좌석칸을 정확히 하나 찾아 표시. 클래스명은 토큰으로 비교한다(sold_out ≠ sold_out_soon).
async function markBox(t, cls, want) {
  return page.evaluate(({ no, dpt, tm, cls, want }) => {
    document.querySelectorAll("[data-pick]").forEach(e => e.removeAttribute("data-pick"));
    const rows = [...document.querySelectorAll("li.tckList")].filter(e => e.querySelector(".num")?.innerText.trim() === no && e.innerText.includes(`${dpt}(${tm})`));
    if (rows.length !== 1) return { err: `화면 행 ${rows.length}개` };
    // 칸 순서: 0=일반실, 1=특실(우등실). 상태 클래스(gen/spe/sold_out/wait)는 상태마다 바뀌므로 위치로 고른다.
    const all = [...rows[0].querySelectorAll(".price_box")];
    if (all.length !== 2) return { err: `좌석칸 ${all.length}개` };
    const boxes = [all[cls === "gen" ? 0 : 1]];
    const tok = boxes[0].className.split(/\s+/);
    const isOpen = !tok.some(c => /sold_out$|wait$/.test(c)) && /[0-9,]+원/.test(boxes[0].innerText);
    const isWait = tok.includes("wait") && /예약대기/.test(boxes[0].innerText);
    if ((want === "open" && !isOpen) || (want === "wait" && !isWait)) return { err: `칸 상태 불일치 ${boxes[0].className} '${boxes[0].innerText.replace(/\s+/g, " ")}'` };
    const a = boxes[0].querySelector("a"); if (!a) return { err: "칸 링크 없음" };
    a.setAttribute("data-pick", "1");
    return { ok: true, cls: boxes[0].className.trim() };
  }, { no: t.h_trn_no, dpt: C.dep, tm: t.h_dpt_tm_qb, cls, want });
}
async function pressBottom(label) {
  const n = await page.evaluate(label => {
    const bs = [...document.querySelectorAll("button.reservbtn")].filter(b => b.offsetParent && b.innerText.trim() === label && !b.className.split(/\s+/).includes("btn-disabled"));
    if (bs.length === 1) bs[0].setAttribute("data-k", "bottom"); return bs.length;
  }, label);
  if (n !== 1) throw new Error(`하단 '${label}' 버튼 ${n}개`);
  await page.click('[data-k="bottom"]', { label });
}

// 예약 목록에서 이 열차 항목 수 (예약 성공 판정용: 시작 시점보다 늘어야 성공)
async function reservedEntries(t) {
  const back = await page.url();
  await page.goto("https://www.korail.com/ticket/reservation/list", { timeout: 30000 });
  await sleep(3000);
  const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
  const re = new RegExp(`${t.h_trn_no}\\s*${KO_DATE}\\([^)]*\\)\\s*${C.dep}\\s*→\\s*${C.arr}\\s*\\(${t.h_dpt_tm_qb}[^)]*\\)[^]*?결제기한:\\s*([0-9.: ]+)`, "g");
  const found = [...text.matchAll(re)].map(m => m[1].trim());
  return { count: found.length, deadlines: found, back };
}
async function backToList() {
  const since = Date.now();
  await page.cdp("Runtime.evaluate", { expression: "history.back()" }).catch(() => {});
  try { const s = await lastSched(since); if (s.req.txtGoAbrdDt === C.date) return; } catch {}
  await setupSearch();
}

async function book(t, cls, baseline) {
  const m = await markBox(t, cls, "open");
  await log("예약 시도", desc(t), cls, m);
  if (!m.ok) return { retry: true };
  await page.click('[data-pick="1"]', { label: `${t.h_trn_no} ${cls}` });
  await sleep(600);
  await pressInDialog(/운행하는 열차|이용안내/, "확인");          // 열차 선택 시 안내(정보성)
  await pressBottom("예매");
  for (let i = 0; i < 4; i++) {                                    // 예매 직후 확인 질문(가격 차이 등)은 수락, 잔여석없음이면 실패
    await page.waitForURL(/reservation\/detail/, { timeout: 4000 }).catch(() => {});
    if (/reservation\/detail/.test(await page.url())) break;
    const none = await pressInDialog(/잔여석|매진|좌석이 없/, "확인");
    if (none) { await log("예매 실패", none); return { retry: true }; }
    const q = await pressInDialog(/진행하시겠습니까|계속/, "확인");
    if (q) await log("확인 질문 수락", q);
  }
  if (!/reservation\/detail/.test(await page.url())) { await log("예매 결과 불명", await page.url(), await dialogs()); }
  await pressInDialog(/위약금/, "확인");
  const after = await reservedEntries(t);
  if (after.count > baseline) {
    await page.screenshot({ path: `${dir}/${slug}-booked.png` }).catch(() => {});
    return { booked: true, deadline: after.deadlines.at(-1) };
  }
  return { unknown: true, after };
}

async function applyWaitlist(t) {
  const m = await markBox(t, "gen", "wait");
  await log("예약대기 시도", desc(t), m);
  if (!m.ok) return { retry: true };
  await page.click('[data-pick="1"]', { label: `${t.h_trn_no} 예약대기` });
  await sleep(800);
  await pressInDialog(/운행하는 열차|이용안내/, "확인");
  await pressBottom("예약대기신청");
  await page.waitForSelector("#agreePersonnelInfoChecked", { state: "attached", timeout: 10000 });
  const form = await page.evaluate(sp => {
    const c = document.querySelector("#agreePersonnelInfoChecked"); if (!c.checked) c.click();
    const s = document.querySelector("#specialSeatChecked"); if (s && s.checked !== sp) s.click();
    return { phone: [1, 2, 3].map(n => document.querySelector("#phoneNumberNo" + n)?.value || "").join("-"), agree: c.checked, special: !!s?.checked };
  }, C.waitlistSpecial);
  if (!form.agree || form.phone.replace(/-/g, "").length < 10) { await pressInDialog(/예약대기 신청/, "취소"); return { fatal: `예약대기 폼 이상 ${JSON.stringify({ ...form, phone: form.phone.slice(-4) })}` }; }
  const sent = await pressInDialog(/예약대기 신청/, "대기신청");
  if (!sent) return { fatal: "대기신청 버튼 없음" };
  await sleep(2500);
  const msgs = await dialogs();
  await log("예약대기 응답", msgs);
  for (let i = 0; i < 3; i++) if (!(await pressInDialog(/./, "확인"))) break;
  await page.screenshot({ path: `${dir}/${slug}-waitlist.png` }).catch(() => {});
  return { done: true, msgs, phoneTail: form.phone.slice(-4) };
}

// ================= main =================
await log(`시작 RUN_ID=${RUN_ID}`, { dep: C.dep, arr: C.arr, date: C.date, trains: C.trains, time: [C.timeFrom, C.timeTo], seatClass: C.seatClass, waitlist: C.waitlist });
let s;
try { s = await setupSearch(); } catch (e) { await out("조회 세팅 실패:", e.message); if (MODE === "watch") await notify(`[코레일 ${slug}] 조회 세팅 실패: ${e.message}`); if (e.fatal && MODE === "watch") await finish(e.message); throw e; }

if (MODE === "probe") {
  const c = candidates(s);
  await out(`${C.date} ${C.dep}→${C.arr} 어른 ${s.req.txtPsgFlg_1}명`);
  for (const t of c.all || []) await out((c.list || []).includes(t) ? "★" : " ", desc(t), `대기인원:${t.h_rsv_wait_ps_cnt}`);
  if (c.fatal || c.error) await out("판정 오류:", c.fatal || c.error);
} else {
  const c0 = candidates(s);
  if (c0.fatal) { await out(c0.fatal); if (MODE === "watch") { await notify(`[코레일 ${slug}] 중단: ${c0.fatal}`); await finish(c0.fatal); } throw new Error(c0.fatal); }
  const baseline = {};
  for (const t of c0.list) baseline[t.h_trn_no] = (await reservedEntries(t)).count;   // 이미 있던 예약은 성공으로 치지 않음
  await log("기존 예약 수", baseline);
  await backToList();
  if (MODE === "watch") await notify(`[코레일 ${slug}] 감시 시작: ${C.date} ${C.dep}→${C.arr} ${c0.list.map(t => `${t.h_trn_no}(${t.h_dpt_tm_qb})`).join(", ")} ${C.seatClass}${C.waitlist ? " +예약대기" : ""}`);
  const waited = new Set();
  let n = 0, errs = 0;
  const maxLoops = MODE === "dry" ? 2 : Infinity;
  while (n < maxLoops && await alive()) {
    try {
      { const since = Date.now(); await page.reload({ timeout: 30000 }); s = await lastSched(since); }
      if (!(await loggedIn())) { await notify(`[코레일 ${slug}] 로그아웃 감지 — 감시 중단. ego 브라우저에서 다시 로그인 후 재시작 필요`); await finish("logout"); break; }
      const c = candidates(s);
      if (c.fatal) { await notify(`[코레일 ${slug}] 중단: ${c.fatal}`); await finish(c.fatal); break; }
      if (c.error) throw new Error(c.error);
      n++; errs = 0;
      if (n === 1 || n % C.logEvery === 0 || MODE === "dry") await log(`조회 #${n}`, c.list.map(desc).join(" | "));
      let acted = false;
      for (const t of c.list) {
        for (const cls of classesFor()) {
          if (!apiOpen(t, cls)) continue;
          await log("API 빈자리", desc(t), cls);
          if (MODE === "dry") { await out("dry: 예약하지 않음", desc(t), cls); continue; }
          const r = await book(t, cls, baseline[t.h_trn_no] || 0);
          acted = true;
          if (r.booked) {
            await notify(`🚆 코레일 예약 확정(예약목록 확인): ${C.date} ${C.dep} ${t.h_dpt_tm_qb}→${C.arr} ${t.h_trn_clsf_nm} ${t.h_trn_no} ${cls === "gen" ? "일반실" : "특실"}\n결제기한 ${r.deadline} — 코레일톡/홈페이지 '예약승차권 조회'에서 결제. 기한 지나면 자동 취소.`);
            await finish("booked"); break;
          }
          if (r.unknown) { await notify(`[코레일 ${slug}] 예매를 눌렀으나 예약목록에서 확인 안 됨 — 직접 확인 필요. 감시 중단.`); await finish("unknown"); break; }
          await backToList();
          break;
        }
        if (!(await alive()) || acted) break;
        if (C.waitlist && !waited.has(t.h_trn_no) && !apiOpen(t, "gen") && String(t.h_wait_rsv_flg).trim() === "9") {
          const m = await markBox(t, "gen", "wait");
          if (!m.ok) { await log("API 예약대기 가능이나 화면 불일치", desc(t), m); continue; }
          if (MODE === "dry") { await out("dry: 예약대기 신청 안 함", desc(t)); continue; }
          const w = await applyWaitlist(t);
          if (w.fatal) { await notify(`[코레일 ${slug}] 예약대기 중단: ${w.fatal}`); await finish(w.fatal); break; }
          if (w.done) { waited.add(t.h_trn_no); await notify(`🕒 코레일 예약대기 신청: ${C.date} ${t.h_trn_no} ${t.h_dpt_tm_qb} (안내 ***-${w.phoneTail})\n사이트 응답: ${w.msgs.join(" / ").slice(0, 200)}\n배정되면 코레일이 카톡/문자로 알림, 배정 당일 18시까지 결제. 빈자리 감시는 계속.`); }
          acted = true; await backToList(); break;
        }
      }
    } catch (e) {
      errs++; await log("err", String(e.message).slice(0, 200));
      if (e.fatal) { await notify(`[코레일 ${slug}] 중단: ${e.message}`); await finish(e.message); break; }
      if (errs >= 10) { await notify(`[코레일 ${slug}] 연속 오류 10회로 중단: ${String(e.message).slice(0, 150)}`); await finish("errors"); break; }
      await backToList().catch(() => {});
    }
    if (n < maxLoops) await sleep(C.intervalMs[0] + Math.random() * (C.intervalMs[1] - C.intervalMs[0]));
  }
  await log(`종료 RUN_ID=${RUN_ID} 조회 ${n}회`);
}
