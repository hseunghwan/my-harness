// 빨간 박스를 DOM 에 얹고 캡처하는 공용 모듈. page 는 evaluate / cdp / waitForFunction 을 제공해야 한다.
const fs = await import("node:fs/promises");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function settle(page, ms = 4000) {
  await page.waitForFunction(() => document.body.innerText.length > 300, undefined, { timeout: 20000 }).catch(() => {});
  await sleep(ms);
}

/**
 * targets 를 빨간 박스 1개로 감싸 <dir>/images/<name>.jpg 로 저장한다.
 * target: { selector } | { text, up?, within? } | { rect: [x, y, w, h] }  (배열이면 모두 감싼다)
 *   - selector: CSS 선택자의 첫 번째 보이는 요소
 *   - text: 그 글자를 그대로 가진 가장 작은 보이는 요소. within(CSS) 안에서만 찾고, up 단계만큼 부모를 감싼다
 *   - rect: 뷰포트 CSS 픽셀 좌표
 * 대상을 못 찾으면 저장하지 않고 false.
 * crop: true 면 화면 전체 대신 박스 주변(화면 절반 이상, 같은 비율)만 찍는다. 링크 하나처럼 대상이 작을 때 쓴다.
 */
export async function shot(page, dir, name, targets, { crop = false } = {}) {
  const clip = await page.evaluate(({ targets, crop }) => {
    document.querySelectorAll(".sb-box").forEach((e) => e.remove());
    const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== "hidden"; };
    const norm = (s) => (s || "").trim().replace(/\s+/g, " ");
    const area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; };
    const find = (t) => {
      let el;
      if (t.selector) el = [...document.querySelectorAll(t.selector)].find(visible);
      else {
        const scope = t.within ? `${t.within} *` : "body *";
        el = [...document.querySelectorAll(scope)].filter((e) => visible(e) && norm(e.innerText) === norm(t.text)).sort((a, b) => area(a) - area(b))[0];
      }
      for (let i = 0; el && i < (t.up || 0); i++) el = el.parentElement;
      return el;
    };
    const list = Array.isArray(targets) ? targets : [targets];
    const els = list.map((t) => (t.rect ? null : find(t)));
    if (list.some((t, i) => !t.rect && !els[i])) return false;
    els.find(Boolean)?.scrollIntoView({ block: "center", inline: "nearest" });
    const rs = list.map((t, i) => t.rect ? { left: t.rect[0], top: t.rect[1], right: t.rect[0] + t.rect[2], bottom: t.rect[1] + t.rect[3] } : els[i].getBoundingClientRect());
    const x = Math.max(4, Math.min(...rs.map((r) => r.left)));
    const y = Math.max(4, Math.min(...rs.map((r) => r.top)));
    const w = Math.min(innerWidth - 4, Math.max(...rs.map((r) => r.right))) - x;
    const h = Math.min(innerHeight - 4, Math.max(...rs.map((r) => r.bottom))) - y;
    if (w <= 0 || h <= 0) return false;
    const d = document.createElement("div");
    d.className = "sb-box";
    d.style.cssText = `position:fixed;left:${x - 4}px;top:${y - 4}px;width:${w + 8}px;height:${h + 8}px;border:4px solid #ff0000;border-radius:6px;z-index:2147483647;pointer-events:none;box-sizing:border-box`;
    document.body.appendChild(d);
    if (!crop) return {};
    const ratio = innerWidth / innerHeight;
    const cw = Math.min(innerWidth, Math.max(innerWidth / 2, w * 1.5, h * 1.5 * ratio));
    const ch = cw / ratio;
    const cx = Math.max(0, Math.min(innerWidth - cw, x + w / 2 - cw / 2));
    const cy = Math.max(0, Math.min(innerHeight - ch, y + h / 2 - ch / 2));
    return { clip: { x: cx + scrollX, y: cy + scrollY, width: cw, height: ch, scale: 1 } };
  }, { targets, crop });
  if (!clip) return false;
  await sleep(400);
  const { data } = await page.cdp("Page.captureScreenshot", { format: "jpeg", quality: 72, ...clip });
  await fs.mkdir(`${dir}/images`, { recursive: true });
  await fs.writeFile(`${dir}/images/${name}.jpg`, Buffer.from(data, "base64"));
  await page.evaluate(() => document.querySelectorAll(".sb-box").forEach((e) => e.remove()));
  return true;
}
