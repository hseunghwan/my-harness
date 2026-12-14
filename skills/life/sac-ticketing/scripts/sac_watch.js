// 예술의전당(sac.or.kr) 취소표 감시 + 자동 예매 (인터파크 파트너 예매창, 무통장입금).
// run.sh 가 맨 앞에 `const CONFIG_PATH = "..."; const MODE = "watch|dry|probe";` 를 붙여 ego-browser nodejs 로 실행한다.
//   watch : 감시하다가 조건 맞으면 예매 → 알림 → .done 파일 남기고 종료
//   dry   : 조회·매칭만 2회 하고 종료 (예매·알림 안 함)
//   rehearse: watch 와 같지만 결제수단 선택까지만 하고 확정 직전 중단·좌석 반납 (알림 없음, 흐름 점검용)
//   probe : 예매창을 열어 회차/잔여석/좌석 이름 형식을 출력하고 종료 (규칙 작성용)
const fs = await import("node:fs/promises");
const pathM = await import("node:path");
const { execFile } = await import("node:child_process");

const cfg = JSON.parse(await fs.readFile(CONFIG_PATH, "utf8"));
cfg.rules ||= [];
cfg.browser ||= {};
const DIR = cfg.workDir || pathM.dirname(CONFIG_PATH);
const SLUG = pathM.basename(CONFIG_PATH).replace(/\.json$/, "");
const LOG = `${DIR}/${SLUG}.log`;
const DONE = `${DIR}/${SLUG}.done`;
const SHOTS = `${DIR}/${SLUG}-shots`;
const SHOW_URL = `https://www.sac.or.kr/site/main/show/show_view?SN=${cfg.showSN}`;
const INTERVAL = (cfg.intervalSec ?? 60) * 1000;
// 시간대별 빠른 조회: [{ "from": "09:00", "to": "09:05", "intervalSec": 5 }] (KST, to 미포함)
const FAST = (cfg.fastWindows || []).map((w) => ({ ...w, from: w.from.replace(":", ""), to: w.to.replace(":", "") }));
function currentInterval() {
  const hm = new Date().toLocaleTimeString("sv-SE", { timeZone: "Asia/Seoul", hour12: false }).slice(0, 5).replace(":", "");
  const w = FAST.find((x) => (x.from <= x.to ? hm >= x.from && hm < x.to : hm >= x.from || hm < x.to));
  return w ? w.intervalSec * 1000 : INTERVAL;
}
const LOG_EVERY = Math.max(1, cfg.logEvery ?? 1); // 조회 N회마다 로그 한 줄 (매칭/오류는 항상)
const DRY = MODE !== "watch";
const TITLE = cfg.name || `SN ${cfg.showSN}`;
const PRICE_NAME = cfg.priceName || "일반";
const BANK_NAME = cfg.payment?.bank || "국민은행";
const DELIVERY = cfg.delivery || "현장수령";

const ts = () => new Date().toLocaleString("sv-SE", { timeZone: "Asia/Seoul" });
async function log(...a) {
  const line = `[${ts()}] ${a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" ")}`;
  console.log(line);
  if (MODE !== "probe") await fs.appendFile(LOG, line + "\n").catch(() => {});
}
function notify(text) {
  if (DRY) { log("(알림 생략)", text); return Promise.resolve(); }
  const n = cfg.notify || {};
  const [cmd, ...args] = n.command || ["/usr/bin/python3", n.script, ...(n.envFile ? ["--env", n.envFile] : [])];
  if (!cmd || (!n.command && !n.script)) { log("(알림 설정 없음)", text); return Promise.resolve(); }
  return new Promise((res) =>
    execFile(cmd, [...args, text], { timeout: 60_000 }, (err, _o, se) => {
      if (err) log("알림 실패", String(err), se);
      res();
    }),
  );
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 좌석 규칙 ----------
// rule: { name, count, floor?, block?, rows?:[lo,hi], seats?:[lo,hi], seatsIn?:[n..], rowRanges?:[{rows:[lo,hi], seats:[lo,hi]}], grade?, match? }
const inR = (v, r) => !r || (v >= r[0] && v <= r[1]);
function ruleOk(rule, s) {
  if (rule.floor != null && s.floor !== rule.floor) return false;
  if (rule.block != null && s.block !== String(rule.block)) return false;
  if (rule.grade != null && s.grade !== rule.grade) return false;
  if (!inR(s.row, rule.rows)) return false;
  if (!inR(s.num, rule.seats)) return false;
  if (rule.seatsIn && !rule.seatsIn.includes(s.num)) return false;
  if (rule.rowRanges) {
    const rr = rule.rowRanges.find((x) => inR(s.row, x.rows));
    if (!rr || !inR(s.num, rr.seats)) return false;
  }
  if (rule.match && !new RegExp(rule.match).test(s.label)) return false;
  return true;
}
function pick(seats) {
  for (const rule of cfg.rules) {
    const count = rule.count || 1;
    const ok = seats.filter((s) => ruleOk(rule, s)).sort((a, b) => a.row - b.row || a.num - b.num);
    for (const s of ok) {
      const run = [s];
      while (run.length < count) {
        const last = run[run.length - 1];
        const nxt = ok.find((t) => t.region === s.region && t.floor === s.floor && t.block === s.block && t.row === s.row && t.num === last.num + 1);
        if (!nxt) break;
        run.push(nxt);
      }
      if (run.length === count) return { rule: { ...rule, count }, seats: run };
    }
  }
  return null;
}
function parseSeat(s) {
  // SelectSeat args: [SID, gradeCode, '2층', 'B블록 3열', '4', blockCode]
  const [, gradeCode, floorS, rowS, numS] = s.args;
  const fm = floorS.match(/(\d+)\s*층/);
  const bm = rowS.match(/(\S+?)\s*블록/);
  const rm = rowS.match(/(\d+)\s*열/);
  return {
    ...s,
    gradeCode,
    grade: s.grade,
    floor: fm ? +fm[1] : null,
    block: bm ? bm[1] : null,
    row: rm ? +rm[1] : null,
    num: Number.isFinite(+numS) ? +numS : null,
    label: `${floorS} ${rowS} ${numS}`.trim(),
  };
}

// ---------- 브라우저 ----------
const task = await taskSpace(cfg.browser.space);
const page = task.page(cfg.browser.bookingPage);
const sacPage = task.page(cfg.browser.sacPage);
let lastDialog = null;

async function handleDialog(pg = page) {
  const info = await pg.info().catch(() => null);
  if (info && info.dialog) {
    lastDialog = info.dialog.message ?? JSON.stringify(info.dialog);
    await log("dialog:", lastDialog);
    await pg.acceptDialog().catch(() => {});
    return lastDialog;
  }
  return null;
}
async function ev(fn, arg = null, pg = page) {
  if (arg === undefined) arg = null;
  for (let i = 0; i < 3; i++) {
    try {
      return await pg.evaluate(fn, arg);
    } catch (e) {
      if (/dialog/i.test(String(e.message))) { await handleDialog(pg); continue; }
      throw e;
    }
  }
  return pg.evaluate(fn, arg);
}
// 페이지 함수를 비동기로 던진다(alert 가 evaluate 를 막지 않게).
const fire = (code) => ev((c) => { setTimeout(() => (0, eval)(c), 0); return 1; }, code);
async function waitFor(desc, fn, arg, timeout = 15_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    await handleDialog();
    const v = await ev(fn, arg).catch(() => null);
    if (v) return v;
    await sleep(250);
  }
  throw new Error(`timeout: ${desc}`);
}
const stepIs = (name) =>
  waitFor(`step ${name}`, (n) => {
    try {
      const d = document.getElementById("ifrmBookStep").contentDocument;
      return d.location.href.includes(n) && d.readyState === "complete" ? 1 : 0;
    } catch { return 0; }
  }, name, 20_000);
async function shot(tag) {
  await fs.mkdir(SHOTS, { recursive: true }).catch(() => {});
  const p = `${SHOTS}/${Date.now()}-${tag}.png`;
  await page.screenshot({ path: p }).catch(() => {});
  return p;
}

// ---------- 예술의전당 로그인 (비밀번호: macOS 키체인) ----------
let product = cfg.product ? String(cfg.product) : null;
let loginFails = 0;
let lastLoginAt = 0;
const sh = (cmd, args) =>
  new Promise((res, rej) => execFile(cmd, args, { timeout: 15_000 }, (err, out) => (err ? rej(new Error("KEYCHAIN_READ_FAILED")) : res(out))));
async function keychain() {
  const svc = cfg.login?.keychainService || "sac.or.kr";
  const meta = await sh("/usr/bin/security", ["find-generic-password", "-s", svc]);
  const id = cfg.login?.id || (meta.match(/"acct"<blob>="([^"]*)"/) || [])[1];
  const pw = (await sh("/usr/bin/security", ["find-generic-password", "-s", svc, "-w"])).replace(/\n$/, "");
  if (!id || !pw) throw new Error("KEYCHAIN_PARSE_FAILED");
  return { id, pw };
}
async function ensureSacPage() {
  const u = await sacPage.url().catch(() => "");
  if (!u.startsWith("https://www.sac.or.kr/")) await sacPage.goto(SHOW_URL, { timeout: 30_000 });
}
async function detectProduct() {
  if (product) return product;
  await ensureSacPage();
  const html = (await sacPage.fetch(SHOW_URL, { timeout: 20_000 })).body || "";
  const m = html.match(/goTicket\('(\d+)'\)/);
  if (!m) throw new Error("PRODUCT_NOT_FOUND (예매 버튼이 없는 공연이거나 판매 종료)");
  product = m[1];
  await log("상품코드", product);
  return product;
}
async function sacLoggedIn() {
  await ensureSacPage();
  return ev(async (pc) => {
    const r = await fetch("/site/main/common/getTicketParam", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ product: pc, type: "" }) });
    const t = await r.text();
    try { return JSON.parse(t).flag === true; } catch { return false; }
  }, await detectProduct(), sacPage);
}
async function sacLogin() {
  if (loginFails >= 3) throw new Error("LOGIN_GIVEUP");
  if (Date.now() - lastLoginAt < 5 * 60_000) throw new Error("LOGIN_REQUIRED (재시도 대기)");
  lastLoginAt = Date.now();
  const { id, pw } = await keychain();
  await ensureSacPage();
  const res = await ev(async ({ id, pw }) => {
    const r = await fetch("/site/main/membership/loginByPostAjax", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded; charset=UTF-8", "x-requested-with": "XMLHttpRequest" },
      body: new URLSearchParams({ loginId: id, loginPassword: pw, returnUrl: "" }),
    });
    const t = await r.text();
    let j = {};
    try { j = JSON.parse(t); } catch {}
    return { status: r.status, loginStatus: j.loginStatus, msg: j.altmsg || j.RSP_MSG || "" };
  }, { id, pw }, sacPage);
  const ok = (res.loginStatus === "true" || res.loginStatus === "isLogin") && (await sacLoggedIn());
  await log("예술의전당 자동 로그인", ok ? "성공" : "실패", res);
  if (!ok) {
    loginFails++;
    await notify(`⚠️ [${TITLE}] 예술의전당 자동 로그인 실패 (${loginFails}/3): ${res.msg || res.loginStatus || res.status}. ${loginFails >= 3 ? "더 이상 시도하지 않습니다. 직접 로그인해주세요." : ""}`);
    throw new Error("LOGIN_FAILED");
  }
  loginFails = 0;
  await sacPage.goto(SHOW_URL, { timeout: 30_000 }).catch(() => {});
}
let lastKeepAlive = Date.now();
async function keepAlive() {
  if (Date.now() - lastKeepAlive < 5 * 60_000) return;
  lastKeepAlive = Date.now();
  if ((await sacLoggedIn().catch(() => null)) === false) {
    await log("예술의전당 세션 만료 감지 → 재로그인");
    await sacLogin();
  }
}

// ---------- 예매창 열기 → 날짜/회차 → 좌석 단계 ----------
async function openBookingWindow() {
  const pc = await detectProduct();
  await page.goto(SHOW_URL, { timeout: 30_000 });
  const ok = await ev(async (pc) => {
    const r = await fetch("/site/main/common/getTicketParam", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ product: pc, type: "" }) });
    const t = await r.text();
    let d;
    try { d = JSON.parse(t); } catch { return "RETRY"; }
    if (!d.flag) return "LOGIN";
    const f = document.createElement("form");
    f.method = "post"; f.action = "https://ticket.interpark.com/Partner/Certify/BizBooking.asp"; f.target = "_self";
    for (const k of ["bp1", "bp2", "bp3", "bp4", "bp5", "bp9", "bp10", "bp11", "bp12", "bp13", "type", "bpk"])
      if (d[k] != null && d[k] !== "") { const o = document.createElement("input"); o.type = "hidden"; o.name = k; o.value = d[k]; f.appendChild(o); }
    document.body.appendChild(f);
    setTimeout(() => f.submit(), 50);
    return "OK";
  }, pc);
  if (ok === "RETRY") throw new Error("TICKET_PARAM_NOT_JSON");
  if (ok === "LOGIN") { await sacLogin(); return openBookingWindow(); }
  await page.waitForURL((u) => u.pathname.includes("BookMain.asp"), { timeout: 30_000 });
  await stepIs("BookDatetime.asp");
  await ev(() => { try { fnBookNoticeShowHide(""); } catch {} });
}
async function listDatesAndTimes() {
  return ev(() => {
    const d = document.getElementById("ifrmBookStep").contentDocument;
    const dates = [...d.querySelectorAll("a")].map((a) => a.getAttribute("onclick") || "").map((oc) => (oc.match(/fnSelectPlayDate\(\s*\d+\s*,\s*'(\d{8})'/) || [])[1]).filter(Boolean);
    const times = [...d.querySelectorAll("a")].filter((a) => /fnSelectPlaySeq/.test(a.getAttribute("onclick") || "")).map((a) => ({ text: a.textContent.trim(), seq: (a.getAttribute("onclick").match(/fnSelectPlaySeq\(\s*\d+\s*,\s*'([^']+)'/) || [])[1] }));
    return { dates, times, months: [...d.querySelectorAll("a")].map((a) => (a.getAttribute("href") || "").match(/fnChangeMonth\('(\d{6})'\)/)?.[1]).filter(Boolean) };
  });
}
async function selectDateTime() {
  const ym = cfg.playDate.slice(0, 6);
  const mIdx = (m) => +m.slice(0, 4) * 12 + +m.slice(4, 6);
  for (let i = 0; ; i++) {
    const { dates, months } = await listDatesAndTimes();
    if (dates.includes(cfg.playDate)) break;
    if (i >= 6 || !months.length) throw new Error(`PLAY_DATE_NOT_FOUND ${cfg.playDate} (현재 달력 예매가능일: ${dates.join(",") || "없음"})`);
    const next = months.slice().sort((a, b) => Math.abs(mIdx(a) - mIdx(ym)) - Math.abs(mIdx(b) - mIdx(ym)))[0];
    await fire(`fnChangeMonth('${next}')`);
    await sleep(1500);
  }
  await waitFor("date cell", (dt) => {
    const d = document.getElementById("ifrmBookStep").contentDocument;
    const a = [...d.querySelectorAll("a")].find((x) => /fnSelectPlayDate/.test(x.getAttribute("onclick") || "") && x.getAttribute("onclick").includes(`'${dt}'`));
    if (!a) return 0; a.click(); return 1;
  }, cfg.playDate);
  const want = { seq: cfg.playSeq ? String(cfg.playSeq) : null, time: cfg.playTime || null };
  const picked = await waitFor("time cell", (w) => {
    const d = document.getElementById("ifrmBookStep").contentDocument;
    const as = [...d.querySelectorAll("a")].filter((x) => /fnSelectPlaySeq/.test(x.getAttribute("onclick") || ""));
    if (!as.length) return 0;
    const norm = (s) => s.replace(/\s+/g, "");
    const a = as.find((x) => (w.seq && x.getAttribute("onclick").includes(`'${w.seq}'`)) || (w.time && norm(x.textContent).startsWith(norm(w.time)))) || (!w.seq && !w.time && as.length === 1 ? as[0] : null);
    if (!a) return { err: as.map((x) => x.textContent.trim()) };
    a.click();
    return { ok: a.textContent.trim(), seq: (a.getAttribute("onclick").match(/fnSelectPlaySeq\(\s*\d+\s*,\s*'([^']+)'/) || [])[1] };
  }, want);
  if (picked.err) throw new Error(`PLAY_TIME_NOT_FOUND ${JSON.stringify(want)} (가능: ${picked.err.join(", ")})`);
  await sleep(1500);
  return picked;
}
async function reopen() {
  await log("예매창 (재)오픈");
  await openBookingWindow();
  await selectDateTime();
  await fire("fnNextStep('P')");
  await seatStepReady();
}
const seatStepReady = () =>
  waitFor("seat detail", () => {
    try {
      if (window.nNowBookStep !== 2) return 0;
      const dw = document.getElementById("ifrmSeat").contentWindow.document.getElementById("ifrmSeatDetail").contentWindow;
      return dw.location.href.includes("BookSeatDetail.asp") && dw.document.readyState === "complete" && typeof dw.SelectSeat === "function" ? 1 : 0;
    } catch { return 0; }
  }, null, 20_000);

// ---------- 잔여석 조회: 좌석맵 iframe 이 쓰는 BookSeatDetail.asp 를 영역(Block)별로 직접 fetch ----------
const regions = new Set();
async function fetchSeats() {
  return ev(async (known) => {
    const sd = document.getElementById("ifrmSeat").contentWindow.document;
    const dw = sd.getElementById("ifrmSeatDetail").contentWindow;
    const src = dw.location.href;
    if (!src.includes("BookSeatDetail.asp")) return { err: "NO_DETAIL" };
    const found = new Set(known);
    const cur = (src.match(/[?&]Block=([^&]*)/) || [])[1];
    if (cur) found.add(cur);
    try {
      const vd = sd.getElementById("ifrmSeatView").contentDocument;
      for (const a of vd.querySelectorAll("area, a, [onclick]")) {
        const s = (a.getAttribute("href") || "") + (a.getAttribute("onclick") || "");
        for (const m of s.matchAll(/GetBlockSeatList\([^)]*'([^']+)'\s*\)/g)) found.add(m[1]);
      }
    } catch {}
    // 등급 코드 → 이름 (좌석 alt 에 "[R석] ..." 형태)
    const out = [];
    for (const b of found) {
      const r = await fetch(src.replace(/Block=[^&]*/, "Block=" + encodeURIComponent(b)), { cache: "no-store" });
      const html = new TextDecoder("euc-kr").decode(await r.arrayBuffer());
      if (!/function\s+SelectSeat/.test(html)) return { err: "BAD_HTML", status: r.status, head: html.slice(0, 200) };
      for (const m of html.matchAll(/<img[^>]*class="stySeat"[^>]*>/g)) {
        const tag = m[0];
        const oc = (tag.match(/SelectSeat\(([^)]*)\)/) || [])[1];
        if (!oc) continue;
        const args = [...oc.matchAll(/'([^']*)'/g)].map((x) => x[1]);
        const grade = ((tag.match(/alt\s*=\s*"\[([^\]]+)\]/) || [])[1]) || null;
        out.push({ region: b, args, grade });
      }
    }
    return { seats: out, regions: [...found] };
  }, [...regions]);
}

// ---------- 예매 진행 (좌석 → 가격 → 배송/주문자 → 무통장 → 확정) ----------
async function book(choice) {
  const region = choice.seats[0].region;
  const want = choice.seats.map((s) => s.args.slice(2, 5));
  // 좌석 단계로 막 돌아온 직후엔 미니맵 iframe 이 아직 로드 전이라 GetBlockSeatList 가 없다(실제 발생).
  await waitFor("seat view", () => {
    try { return typeof document.getElementById("ifrmSeat").contentWindow.document.getElementById("ifrmSeatView").contentWindow.GetBlockSeatList === "function" ? 1 : 0; } catch { return 0; }
  }, null, 15_000);
  // 좌석 화면(ifrmSeatDetail)은 조회(fetch)와 별개라 처음 띄운 시점의 좌석만 보여준다. 새로 나온 취소표를 고르려면
  // 화면을 새로 받아야 한다: 같은 구역이면 사이트의 "좌석선택 페이지 이동/다시 선택" 버튼과 같은 fnRefresh(),
  // 다른 구역이면 GetBlockSeatList. 옛 문서에 표시를 남겨 두고 새 문서로 바뀐 것을 확인한다
  // (안 그러면 이미 그 구역이 떠 있을 때 옛 화면에서 찾다가 SEAT_GONE — 실제로 두 번 놓침).
  const how = await ev((b) => {
    const sw = document.getElementById("ifrmSeat").contentWindow;
    const dw = sw.document.getElementById("ifrmSeatDetail").contentWindow;
    try { dw.document.documentElement.setAttribute("data-stale", "1"); } catch {}
    const cur = (dw.location.href.match(/[?&]Block=([^&]*)/) || [])[1];
    if (cur === b) {
      if (sw.IsSeatLoading) { dw.location.reload(); sw.fnInitSeat(); return "reload"; }
      sw.fnRefresh();
      return "fnRefresh";
    }
    sw.document.getElementById("ifrmSeatView").contentWindow.GetBlockSeatList("", "", b);
    return "GetBlockSeatList";
  }, region);
  await waitFor("region reload", (b) => {
    try {
      const dw = document.getElementById("ifrmSeat").contentWindow.document.getElementById("ifrmSeatDetail").contentWindow;
      const d = dw.document;
      return dw.location.href.includes("Block=" + b) && d.readyState === "complete" && !d.documentElement.hasAttribute("data-stale")
        && typeof dw.SelectSeat === "function" ? 1 : 0;
    } catch { return 0; }
  }, region, 15_000);
  await log("좌석 화면 갱신", how);
  const sel = await ev((w) => {
    const sw = document.getElementById("ifrmSeat").contentWindow;
    const dw = sw.document.getElementById("ifrmSeatDetail").contentWindow;
    try { if (sw.SeatBuffer.index) sw.fnInitSeat(); } catch {}
    const imgs = [...dw.document.querySelectorAll("img.stySeat")];
    let n = 0;
    for (const [fl, row, num] of w) {
      const img = imgs.find((i) => (i.getAttribute("onclick") || "").includes(`'${fl}', '${row}', '${num}'`));
      if (!img) return { n, missing: `${fl} ${row} ${num}` };
      dw.SelectSeat(...[...img.getAttribute("onclick").matchAll(/'([^']*)'/g)].map((x) => x[1]));
      n++;
    }
    return { n, buf: sw.SeatBuffer.index };
  }, want);
  await log("좌석 선택", sel);
  if (sel.missing || sel.buf !== want.length) throw new Error("SEAT_GONE " + JSON.stringify(sel));

  lastDialog = null;
  await ev(() => { const sw = document.getElementById("ifrmSeat").contentWindow; setTimeout(() => sw.fnSelect(), 0); });
  // 남이 먼저 잡은 좌석이면 "다른 고객님께서 이미 선택한 좌석 입니다." alert 만 뜨고 단계가 안 넘어간다.
  // 20초 타임아웃을 기다리면 다음 취소표를 놓치므로 alert 를 보는 즉시 실패 처리.
  {
    const end = Date.now() + 20_000;
    for (;;) {
      await handleDialog();
      if (lastDialog && /이미|선택할 수 없|매진|불가/.test(lastDialog)) throw new Error("SEAT_TAKEN " + lastDialog);
      const ok = await ev(() => {
        try { const d = document.getElementById("ifrmBookStep").contentDocument; return d.location.href.includes("BookPrice.asp") && d.readyState === "complete" ? 1 : 0; } catch { return 0; }
      }).catch(() => 0);
      if (ok) break;
      if (Date.now() > end) throw new Error("timeout: step BookPrice.asp");
      await sleep(200);
    }
  }
  const price = await ev((pn) => {
    const d = document.getElementById("ifrmBookStep").contentDocument;
    const sels = [...d.querySelectorAll("select[name=SeatCount]")];
    const byGrade = {};
    for (const s of sels) (byGrade[s.getAttribute("seatgrade")] ||= []).push(s);
    const out = [];
    for (const [g, list] of Object.entries(byGrade)) {
      const s = list.find((x) => x.getAttribute("pricegradename") === pn) || list.find((x) => x.getAttribute("pricegradename") === "일반") || list[0];
      s.value = s.options[s.options.length - 1].value;
      s.dispatchEvent(new Event("change", { bubbles: true }));
      out.push(`${s.getAttribute("seatgradename")}/${s.getAttribute("pricegradename")}x${s.value}`);
    }
    return out;
  }, PRICE_NAME);
  await log("가격 단계", price);
  await sleep(800);
  await fire("fnNextStep('P')");
  await stepIs("BookDelivery.asp");
  await ev(({ email, delivery }) => {
    const d = document.getElementById("ifrmBookStep").contentDocument;
    const radios = [...d.querySelectorAll("input[name=Delivery]")];
    const lbl = (r) => (r.closest("li,tr,label,p,div")?.innerText || "") + (r.nextSibling?.textContent || "");
    const r = radios.find((x) => lbl(x).includes(delivery)) || radios.find((x) => x.value === "24000");
    if (r && !r.checked) r.click();
    const e = d.getElementById("Email");
    if (e && !e.value && email) e.value = email;
  }, { email: cfg.email || "", delivery: DELIVERY });
  await log("배송/주문자 단계");
  await fire("fnNextStep('P')");
  await stepIs("BookPayment.asp");
  await ev(() => {
    const d = document.getElementById("ifrmBookStep").contentDocument;
    [...d.querySelectorAll("input[name=Payment]")].find((x) => x.value === "22004").click(); // 무통장입금
  });
  await sleep(500);
  const bank = await ev((name) => {
    const s = document.getElementById("ifrmBookStep").contentDocument.getElementById("BankCode");
    const o = [...s.options].find((x) => x.value && x.text.includes(name));
    if (!o) return { err: [...s.options].map((x) => x.text) };
    s.value = o.value;
    s.dispatchEvent(new Event("change", { bubbles: true }));
    return { ok: o.text };
  }, BANK_NAME);
  if (bank.err) throw new Error(`BANK_NOT_FOUND ${BANK_NAME} (가능: ${bank.err.join(", ")})`);
  await log("결제 단계", bank);
  if (MODE === "rehearse") {
    const st = await ev(() => {
      const d = document.getElementById("ifrmBookStep").contentDocument;
      return { pay: [...d.querySelectorAll("input[name=Payment]")].find((x) => x.checked)?.value, bank: d.getElementById("BankCode").selectedOptions[0]?.text, total: d.getElementById("SettleAmt")?.value };
    });
    return { rehearsed: st, shots: [await shot("rehearse-payment")] };
  }
  await fire("fnNextStep('P')");
  await stepIs("BookConfirm.asp");
  const s1 = await shot("confirm");
  const cb = await ev(() => {
    const d = document.getElementById("ifrmBookStep").contentDocument;
    const out = [];
    for (const c of d.querySelectorAll("input[type=checkbox]")) {
      const ctx = ((c.closest("tr,li,p,div,label") || c.parentElement)?.innerText || "") + " " + (c.id || "") + " " + (c.name || "");
      if (!c.checked && /동의|agree/i.test(ctx)) c.click();
      out.push((c.id || c.name) + ":" + c.checked + ":" + ctx.replace(/\s+/g, " ").slice(0, 60));
    }
    return { out, text: d.body.innerText.replace(/\s+/g, " ").slice(0, 600) };
  });
  await log("확정 단계", cb);
  await fire("fnNextStep('P')");
  const end = await waitFor("book end", () => {
    try {
      // 완료 화면은 ifrmBookEnd(BookEnd.asp)에 뜬다. 확정 페이지(ifrmBookStep)의 개인정보 안내문에도
      // "예매번호" 단어가 있어서 그쪽 텍스트로 판정하면 결제 전에 완료로 오판한다(실제로 있었음).
      const ed = document.getElementById("ifrmBookEnd")?.contentDocument;
      if (!ed || !ed.location.href.includes("BookEnd.asp") || ed.readyState !== "complete") return 0;
      const t = ed.body.innerText;
      if (!/예약번호/.test(t)) return 0;
      const g = (re) => (t.match(re) || [])[1]?.trim() || "";
      return {
        reservation: g(/예약번호\s*([^\n]+)/),
        seats: g(/좌석\s+([^\n]+)/),
        amount: g(/총 결제금액\s+([^\n]+)/),
        account: g(/입금계좌\s+([^\n]+)/),
        holder: g(/예금주명\s+([^\n]+)/),
        deadline: g(/입금마감일시\s+([^\n]+)/),
      };
    } catch { return 0; }
  }, null, 60_000).catch(() => null);
  const s2 = await shot("end");
  return { end, shots: [s1, s2] };
}

// ---------- 공통 조회 ----------
async function poll() {
  const ready = await ev(() => {
    try {
      if (window.nNowBookStep !== 2) return 0;
      return document.getElementById("ifrmSeat").contentWindow.document.getElementById("ifrmSeatDetail").contentWindow.location.href.includes("BookSeatDetail.asp") ? 1 : 0;
    } catch { return 0; }
  }).catch(() => 0);
  if (!ready) await reopen();
  let r = await fetchSeats();
  if (r.err) { await log("조회 오류", r); await reopen(); r = await fetchSeats(); if (r.err) throw new Error("FETCH_FAILED " + JSON.stringify(r)); }
  for (const g of r.regions) regions.add(g);
  return r.seats.map(parseSeat);
}

// ---------- probe ----------
async function probe() {
  await openBookingWindow();
  const first = await listDatesAndTimes();
  console.log("예매 가능일(현재 달력):", first.dates.join(", "), "| 이동 가능 월:", first.months.join(","));
  if (!cfg.playDate) { console.log("playDate 를 설정하면 회차와 좌석까지 조회합니다."); return; }
  const picked = await selectDateTime();
  const { times } = await listDatesAndTimes();
  console.log("회차:", times.map((t) => `${t.text}(seq ${t.seq})`).join(", "), "→ 선택:", picked.ok, `(seq ${picked.seq})`);
  const grades = await ev(() => document.getElementById("ifrmBookStep").contentDocument.body.innerText.match(/[A-Z가-힣]+석\s*\|\s*\d+석/g));
  console.log("등급별 잔여:", (grades || []).join(" / "));
  await fire("fnNextStep('P')");
  await seatStepReady();
  const seats = await poll();
  console.log("좌석 영역(Block 코드):", [...regions].join(", "), "| 잔여 좌석 수:", seats.length);
  const groups = {};
  for (const s of seats) (groups[`${s.args[2]} ${s.args[3]} [${s.grade || s.gradeCode}]`] ||= []).push(s.args[4]);
  for (const [k, v] of Object.entries(groups)) console.log(" ", k, "→", v.join(","));
  const unparsed = seats.filter((s) => s.floor == null || s.row == null || s.num == null);
  if (unparsed.length) console.log("⚠ 층/열/번호를 해석 못한 좌석(규칙에는 match 정규식 사용):", unparsed.slice(0, 10).map((s) => s.label));
  const m = pick(seats);
  console.log("현재 규칙 매칭:", m ? `${m.rule.name} → ${m.seats.map((s) => s.label).join(", ")}` : "없음");
}

// ---------- watch / dry ----------
async function watch() {
await log(`감시 시작 (${MODE})`, { show: cfg.showSN, date: cfg.playDate, time: cfg.playTime || cfg.playSeq, interval: INTERVAL / 1000, rules: cfg.rules.length });
await notify(`🎫 [${TITLE}] 취소표 감시 시작 (${INTERVAL / 1000}초 간격, 무통장입금/${BANK_NAME} 자동예매)`);
let fails = 0, alerted = false, n = 0;
while (true) {
  try {
    if (await fs.stat(DONE).then(() => true, () => false)) { await log("done 파일 존재 → 종료"); break; }
    // 예술의전당 페이지가 만료 5분 전에 "로그인 유지 시간이 5분 남았습니다. 연장하시겠습니까?" confirm 을 띄운다.
    // 아무도 수락하지 않으면 세션이 끊기므로 매 루프 수락한다(수락 = 연장).
    await handleDialog(sacPage);
    await handleDialog(page);
    await keepAlive();
    const seats = await poll();
    const choice = pick(seats);
    if ((++n - 1) % LOG_EVERY === 0 || choice || DRY) await log(`조회 #${n}: 잔여 ${seats.length}석`, choice ? `매칭: ${choice.rule.name} → ${choice.seats.map((s) => s.label).join(", ")}` : "매칭 없음");
    if (fails) { fails = 0; alerted = false; }
    if (MODE === "dry") { if (n >= 2) break; await sleep(INTERVAL); continue; }
    if (MODE === "rehearse" && !choice) { if (n >= 3) { await log("리허설: 매칭 좌석 없음 → 종료"); break; } await sleep(INTERVAL); continue; }
    if (choice) {
      const desc = `${choice.rule.name}: ${choice.seats.map((s) => s.label).join(", ")}`;
      try {
        const res = await book(choice);
        if (res.rehearsed) {
          await log("리허설 성공: 결제수단 선택까지 진행, 확정 전 중단", res);
          await ev(() => { setTimeout(() => fnOpenBookSeat(), 0); }).catch(() => {});
          await seatStepReady().catch(() => {});
          await log("좌석 반납(좌석 선택 단계로 복귀)");
          break;
        }
        if (res.end) {
          await log("예매 완료", res);
          const e = res.end;
          await notify(`✅ [${TITLE}] 예매 완료\n좌석: ${e.seats || desc}\n예약번호: ${e.reservation}\n금액: ${e.amount}\n입금계좌: ${e.account} (${e.holder})\n입금마감: ${e.deadline}`);
        } else {
          await log("예매 결과 불명", res);
          await notify(`⚠️ [${TITLE}] ${desc} 확정 단계까지 진행했지만 완료 화면을 확인하지 못했습니다. ego 브라우저 예매창과 MY예매내역을 확인해주세요.\n스크린샷: ${res.shots.join(", ")}`);
        }
        await fs.writeFile(DONE, JSON.stringify({ at: ts(), desc, res }, null, 1));
        break; // 확정 단계 진입 후에는 무조건 종료 (중복 예매 방지)
      } catch (e) {
        const msg = String(e.message || e);
        await log("예매 시도 실패", desc, msg, "dialog:", lastDialog);
        const p = await shot("fail");
        const atConfirm = await ev(() => { try { return document.getElementById("ifrmBookStep").contentDocument.location.href.includes("BookConfirm"); } catch { return false; } }).catch(() => false);
        if (atConfirm) {
          await notify(`⚠️ [${TITLE}] ${desc} 확정 단계에서 오류: ${msg}. 수동 확인 필요. 스크린샷: ${p}`);
          await fs.writeFile(DONE, JSON.stringify({ at: ts(), desc, err: msg }));
          break;
        }
        if (/BANK_NOT_FOUND/.test(msg)) { await notify(`⚠️ [${TITLE}] ${msg}. 설정을 고쳐주세요.`); await fs.writeFile(DONE, JSON.stringify({ at: ts(), err: msg })); break; }
        await ev(() => { setTimeout(() => fnOpenBookSeat(), 0); }).catch(() => {});
        await seatStepReady().catch(() => {});
        await sleep(1000); // 남이 잠깐 잡고 있는 좌석("다른 고객님께서 이미 선택한 좌석")은 곧 풀리기도 해서 바로 다시 조회
      }
      continue;
    }
  } catch (e) {
    fails++;
    const msg = String(e.message || e);
    await log("루프 오류", msg, "연속", fails);
    if (DRY && fails >= 3) break; // dry/rehearse
    if (/LOGIN_GIVEUP|KEYCHAIN|PLAY_DATE_NOT_FOUND|PLAY_TIME_NOT_FOUND|PRODUCT_NOT_FOUND/.test(msg) || fails === 5) {
      if (!alerted) { alerted = true; await notify(`⚠️ [${TITLE}] 감시 오류: ${msg}. 확인해주세요.`); }
    }
    await sleep(Math.min(60_000, 5_000 * fails));
  }
  await sleep(currentInterval());
}
}

if (MODE === "probe") await probe();
else await watch();
