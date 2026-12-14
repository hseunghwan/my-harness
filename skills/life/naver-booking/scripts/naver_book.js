// 네이버 예약(m.booking.naver.com) 자동 예약 본체. ego-browser nodejs 로 실행.
// 앞에 `const REQ = {...}` 가 붙는다 (run.sh / watch.py 가 붙여줌):
//   REQ = { config: <config.json 내용>, mode: "probe"|"live", date: "YYYY-MM-DD", time: "HH:MM", qrPath }
// probe: 네이버페이 주문서까지 열고 멈춘다(결제수단 목록 출력, 결제 안 함).
// live : 결제수단 선택 → 최종 결제하기까지 누른다. samsungpay 면 QR 탭을 캡처해 경로를 돌려준다.
// 마지막 줄에 JSON 한 줄({status,...})을 출력한다.
const C = REQ.config;
const out = (o) => { console.log(JSON.stringify(o)); };
const stop = (o) => { out(o); process.exit(0); };

async function openSpace() {
  if (C.space) {
    const e = (await listTaskSpaces()).find((s) => s.id === C.space);
    if (e) {
      if (e.ownership === "user") return claimTaskSpace(C.space);
      if (e.ownership === "agentDelegatedToUser") return takeOverTaskSpace(C.space);
      return taskSpace(C.space);
    }
  }
  return taskSpace(`네이버 예약 ${C.name || C.bizItemId}`);
}
const task = await openSpace();
const page = (await task.pages())[0] ?? (await task.adopt((await task.tabs())[0].page));

// 화면 좌표를 찾아 실제 마우스로 클릭(React/팝업 차단 때문에 DOM click 대신 사용).
async function clickWhere(pg, finder, arg, label) {
  const pt = await pg.evaluate(finder, arg);
  if (!pt) return false;
  await pg.waitForTimeout(250);
  await pg.mouse.click(pt.x, pt.y, { label });
  return true;
}
const byText = ({ sel, text, exact }) => {
  const el = [...document.querySelectorAll(sel)].reverse().find((b) => {
    const t = b.innerText.replace(/\s+/g, " ").trim();
    return exact ? t === text : t.includes(text);
  });
  if (!el) return null;
  el.scrollIntoView({ block: "center" });
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
};
const bodyText = (pg) => pg.evaluate(() => document.body.innerText);

// ---------- 1) 상품 페이지 → 예약하기 시트 ----------
const [Y, M, D] = REQ.date.split("-").map(Number);
await page.goto(`https://m.booking.naver.com/booking/${C.businessTypeId}/bizes/${C.businessId}/items/${C.bizItemId}?startDate=${REQ.date}`, { timeout: 30000 });
await page.waitForTimeout(2500);
if (!(await bodyText(page)).includes("인원을 선택")) {
  await clickWhere(page, byText, { sel: "button", text: "예약하기", exact: true }, "open booking sheet");
  await page.waitForTimeout(1500);
}
// 인원
if (!(await clickWhere(page, byText, { sel: "button", text: `${REQ.people ?? C.people}명`, exact: true }, "select people")))
  stop({ status: "people_button_missing" });
await page.waitForTimeout(800);
// 달력 월 이동
for (let i = 0; i < 6; i++) {
  const ym = await page.evaluate(() => { const m = document.body.innerText.match(/(20\d\d)\s*\.\s*(\d{1,2})\s*\n/); return m ? [+m[1], +m[2]] : null; });
  if (!ym || (ym[0] === Y && ym[1] === M)) break;
  const next = ym[0] * 12 + ym[1] < Y * 12 + M;
  await page.click(`loc=css:button[aria-label="${next ? "다음달" : "이전달"}"]`, { label: "move month" });
  await page.waitForTimeout(800);
}
// 날짜: 달력 셀 중 첫 줄 텍스트가 일(day)인 요소
const dayOk = await clickWhere(page, (d) => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n, el = null;
  while ((n = w.nextNode())) {
    const e = n.parentElement;
    if (n.textContent.trim() === String(d) && /day/i.test(e.className) && e.getBoundingClientRect().width > 0) el = e;
  }
  if (!el) return null;
  el.scrollIntoView({ block: "center" });
  const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, D, "select date");
if (!dayOk) stop({ status: "date_cell_missing" });
await page.waitForTimeout(1500);
// 시간: "HH:MM" → 화면 표기는 12시간제(예 17:00 → 5:00)
const [hh, mm] = REQ.time.split(":").map(Number);
const label12 = `${hh % 12 === 0 ? 12 : hh % 12}:${String(mm).padStart(2, "0")}`;
const timeOk = await page.evaluate(({ a, b }) => [...document.querySelectorAll("button")].find((x) => {
  const t = x.innerText.trim(); return (t === a || t === b) && !x.disabled;
}) ? true : false, { a: label12, b: REQ.time });
if (!timeOk) stop({ status: "time_unavailable", shown: (await bodyText(page)).match(/오[전후][\s\S]{0,200}/)?.[0] });
await clickWhere(page, ({ a, b }) => {
  const x = [...document.querySelectorAll("button")].find((x) => { const t = x.innerText.trim(); return t === a || t === b; });
  x.scrollIntoView({ block: "center" }); const r = x.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, { a: label12, b: REQ.time }, "select time");
await page.waitForTimeout(800);
// 다음 → (옵션/인원구성) 다음 → 예약 폼(request/link)
for (let i = 0; i < 4 && !(await page.url()).includes("/request"); i++) {
  await clickWhere(page, byText, { sel: "button", text: "다음", exact: true }, "next");
  await page.waitForTimeout(2500);
}
if (!(await page.url()).includes("/request")) stop({ status: "form_not_reached", url: await page.url() });
await page.waitForFunction(() => document.body.innerText.includes("결제하기") || document.body.innerText.includes("예약 신청"), undefined, { timeout: 20000 }).catch(() => {});

// ---------- 2) 예약 폼 ----------
const form = await bodyText(page);
if (!form.includes(`${M}. ${D}.`)) stop({ status: "form_wrong_date", text: form.slice(0, 300) });
// 드롭다운: 열고 옵션 고르기. config.selectAnswers 의 정규식과 맞는 옵션 우선, 없으면 첫 옵션("네, 확인하였습니다." 류)
for (let i = 0; i < 20; i++) {
  const r = await page.evaluate((prefs) => {
    const opts = [...document.querySelectorAll("[role=listbox] [role=option]")];
    if (opts.length) {
      const pick = prefs.map((p) => opts.find((o) => new RegExp(p).test(o.innerText))).find(Boolean) ?? opts[0];
      pick.click(); return "opt";
    }
    const b = [...document.querySelectorAll("button")].find((b) => /^선택해 ?주세요\.?$/.test(b.textContent.trim()));
    if (b) { b.click(); return "open"; }
    return null;
  }, C.selectAnswers ?? []);
  if (!r) break;
  await page.waitForTimeout(300);
}
// 메모(textarea): 라벨 정규식 → 값. 라벨은 가장 가까운 질문 텍스트.
const labels = await page.evaluate(() => [...document.querySelectorAll("textarea")].map((t) => {
  for (let n = t.parentElement, k = 0; n && k < 6; n = n.parentElement, k++) {
    const s = n.innerText.replace(/\d+ \/ \d+/g, "").trim();
    if (s.length > 4 && n.querySelectorAll("textarea").length === 1) return s.slice(0, 120);
  }
  return "";
}));
const filled = [];
for (let i = 0; i < labels.length; i++) {
  let v = null;
  for (const [re, val] of Object.entries(C.memo ?? {})) if (new RegExp(re).test(labels[i])) { v = val; break; }
  if (v == null && /필수/.test(labels[i])) v = C.requiredMemoDefault ?? "-";
  if (v != null) { await page.fill(`textarea >> nth=${i}`, v); filled.push([labels[i].slice(0, 40), v]); }
}
// 요청사항(선택 버튼형)은 건드리지 않음. 약관 전체 동의.
await page.evaluate(() => document.querySelectorAll("input[type=checkbox]").forEach((i) => { if (!i.checked) i.click(); }));
const chk = await page.evaluate(() => ({
  pending: [...document.querySelectorAll("button")].filter((b) => /^선택해 ?주세요\.?$/.test(b.textContent.trim())).length,
  unchecked: [...document.querySelectorAll("input[type=checkbox]")].filter((i) => !i.checked).length,
  amount: (document.body.innerText.match(/지금 결제할 금액\s*\n?\s*([\d,]+원)/) || [])[1] ?? null,
}));
if (chk.pending || chk.unchecked) stop({ status: "form_incomplete", chk, labels });

// ---------- 3) 결제하기 → 네이버페이 주문서(팝업 또는 같은 탭) ----------
const isPaid = form.includes("결제하기");
const pop1 = page.waitForEvent("popup", { timeout: 15000 }).catch(() => null);
await clickWhere(page, byText, { sel: "button", text: isPaid ? "결제하기" : "예약 신청", exact: false }, "submit booking");
let pay = await pop1;
const dlg1 = (await page.info()).dialog;
if (dlg1) { await page.acceptDialog().catch(() => {}); stop({ status: "dialog", message: dlg1.message }); }
if (!isPaid) { await page.waitForTimeout(4000); stop({ status: "booked_no_payment", url: await page.url(), filled }); }
pay = pay ?? page;
await pay.waitForURL(/pay\.naver\.com/, { timeout: 20000 }).catch(() => {});
await pay.waitForFunction(() => /원\s*결제하기/.test(document.body.innerText), undefined, { timeout: 20000 }).catch(() => {});
await pay.waitForTimeout(1200);
if (!/원\s*결제하기/.test(await bodyText(pay))) stop({ status: "order_sheet_failed", url: await pay.url(), text: (await bodyText(pay)).slice(0, 300) });

// 결제수단 펼치기
if (await pay.evaluate(() => [...document.querySelectorAll("button,a")].some((b) => b.textContent.trim() === "다른 결제수단 보기")))
  await clickWhere(pay, byText, { sel: "button,a", text: "다른 결제수단 보기", exact: true }, "show other payment");
await pay.waitForTimeout(800);
const methods = await pay.evaluate(() => [...document.querySelectorAll("input[type=radio]")].map((r) => r.parentElement.innerText.split("\n")[0].trim()));
if (REQ.mode === "probe") stop({ status: "probe", page: pay.label, amount: chk.amount, filled, methods });

// ---------- 4) 결제수단 선택 → 최종 결제 ----------
const want = { samsungpay: "SAMSUNG", npay: "네이버페이", card: "카드 간편결제", account: "계좌 간편결제", general: "일반결제" }[C.payment ?? "samsungpay"];
const sel = await clickWhere(pay, (w) => {
  const r = [...document.querySelectorAll("input[type=radio]")].find((r) => r.parentElement.innerText.includes(w));
  if (!r) return null; r.scrollIntoView({ block: "center" });
  const b = r.parentElement.getBoundingClientRect(); return { x: b.x + 30, y: b.y + b.height / 2 };
}, want, "choose payment method");
await pay.waitForTimeout(600);
const ok = await pay.evaluate((w) => [...document.querySelectorAll("input[type=radio]")].find((r) => r.parentElement.innerText.includes(w))?.checked, want);
if (!sel || !ok) stop({ status: "payment_method_not_selected", want, methods });
const pop2 = pay.waitForEvent("popup", { timeout: 20000 }).catch(() => null);
await clickWhere(pay, () => {
  const b = [...document.querySelectorAll("button")].find((b) => /원\s*결제하기/.test(b.innerText));
  b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, null, "final pay");
const sp = await pop2;
const dlg2 = (await pay.info()).dialog;
if (dlg2) { await pay.acceptDialog().catch(() => {}); stop({ status: /팝업/.test(dlg2.message) ? "popup_blocked" : "dialog", message: dlg2.message }); }
if (C.payment === "samsungpay" || !C.payment) {
  if (!sp) stop({ status: "samsungpay_window_missing" });
  await sp.waitForFunction(() => document.body.innerText.includes("QR"), undefined, { timeout: 20000 }).catch(() => {});
  await clickWhere(sp, byText, { sel: "a,button,li,div", text: "QR 스캔", exact: true }, "QR tab");
  await sp.waitForTimeout(2500);
  const qr = await sp.screenshot({ path: REQ.qrPath });
  stop({ status: "approval_needed", method: "samsungpay_qr", qr, amount: chk.amount, filled });
}
await (sp ?? pay).waitForTimeout(6000);
stop({ status: "approval_needed", method: C.payment, page: (sp ?? pay).label, url: await (sp ?? pay).url(), amount: chk.amount, filled });
