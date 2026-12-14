#!/usr/bin/env python3
"""네이버 예약 빈자리 감시 → naver_book.js 로 자동 예약. 표준 라이브러리만 사용.

usage: watch.py <config.json> [check|watch|probe|book] [--date D --time HH:MM]
  check : 대상 날짜·시간 잔여 현황 출력 (예약 안 함)
  watch : 주기적으로 조회, 조건 맞으면 예약+결제요청+알림. <config>.done 생기면 종료
  probe : 지정(또는 첫 가용) 회차로 주문서까지 열고 멈춤 — 흐름 점검용, 결제 없음
  book  : 지정 회차로 즉시 live 예약 (결제 승인은 사용자)
"""
import json
import os
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

KST = timezone(timedelta(hours=9))
HERE = Path(__file__).resolve().parent
EGO = os.environ.get("EGO_BROWSER") or str(Path.home() / ".local/bin/ego-browser")
QUERY = """query hourlySchedule($scheduleParams: ScheduleParams) { schedule(input: $scheduleParams) {
  bizItemSchedule { hourly { slotId unitStartDateTime unitStock unitBookingCount stock bookingCount
  isBusinessDay isSaleDay isUnitSaleDay isUnitBusinessDay isHoliday minBookingCount maxBookingCount } } } }"""


def load_env(path):
    try:
        for line in open(path, encoding="utf-8"):
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip("'\""))
    except OSError:
        pass


def slots(cfg, day):
    body = json.dumps({"operationName": "hourlySchedule", "query": QUERY, "variables": {"scheduleParams": {
        "businessId": str(cfg["businessId"]), "bizItemId": str(cfg["bizItemId"]),
        "businessTypeId": int(cfg["businessTypeId"]),
        "startDateTime": day + "T00:00:00+09:00", "endDateTime": day + "T00:00:00+09:00"}}}).encode()
    req = urllib.request.Request("https://m.booking.naver.com/graphql", body, {
        "Content-Type": "application/json", "Referer": "https://m.booking.naver.com/",
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36"})
    data = json.loads(urllib.request.urlopen(req, timeout=20).read())
    if data.get("errors"):
        raise RuntimeError(data["errors"][0].get("message"))
    rows = data["data"]["schedule"]["bizItemSchedule"]["hourly"] or []
    now = datetime.now(KST)
    out = []
    for r in rows:
        start = datetime.fromisoformat(r["unitStartDateTime"].replace("Z", "+00:00")).astimezone(KST)
        if start.date().isoformat() != day:
            continue
        left = (r["unitStock"] or 0) - (r["unitBookingCount"] or 0)
        if r["stock"] is not None:
            left = min(left, r["stock"] - (r["bookingCount"] or 0))
        enabled = r["isUnitSaleDay"] and r["isUnitBusinessDay"] and not r["isHoliday"] and now < start
        out.append({"date": day, "time": start.strftime("%H:%M"), "slotId": r["slotId"],
                    "left": max(0, left), "open": bool(enabled),
                    "min": r["minBookingCount"], "max": r["maxBookingCount"]})
    return out


def wanted(cfg, s):
    times = cfg.get("times")
    people = cfg["people"]
    return (s["open"] and s["left"] >= people and (not times or s["time"] in times)
            and (s["max"] is None or people <= s["max"]))


def run_js(cfg, mode, day, tm, qr_path):
    req = {"config": cfg, "mode": mode, "date": day, "time": tm, "qrPath": str(qr_path)}
    script = "const REQ = " + json.dumps(req, ensure_ascii=False) + ";\n" + (HERE / "naver_book.js").read_text()
    try:
        p = subprocess.run([EGO, "nodejs"], input=script, capture_output=True, text=True, timeout=240)
    except subprocess.TimeoutExpired:
        return {"status": "browser_timeout"}
    for line in reversed((p.stdout + "\n" + p.stderr).splitlines()):
        if line.startswith('{"'):
            return json.loads(line)
    tail = (p.stderr or p.stdout)[-400:]
    if any(w in tail.lower() for w in ("user control", "user now controls", "captcha")):
        return {"status": "browser_needs_user", "err": tail}
    return {"status": "browser_error", "err": tail}


def notify(text, photo=None):
    tok, chat, jandi = os.environ.get("TG_TOKEN"), os.environ.get("TG_CHAT"), os.environ.get("JANDI_URL")
    if tok and chat:
        try:
            if photo and Path(photo).exists():
                subprocess.run(["curl", "-sf", "--max-time", "30", f"https://api.telegram.org/bot{tok}/sendPhoto",
                                "--form-string", f"chat_id={chat}", "--form-string", f"caption={text}",
                                "-F", f"photo=@{photo}"], check=True, capture_output=True)
            else:
                urllib.request.urlopen(urllib.request.Request(
                    f"https://api.telegram.org/bot{tok}/sendMessage",
                    json.dumps({"chat_id": chat, "text": text}).encode(),
                    {"Content-Type": "application/json"}), timeout=20).read()
        except Exception as e:
            print("telegram_failed", e, flush=True)
    if jandi:
        try:
            urllib.request.urlopen(urllib.request.Request(jandi, json.dumps({"body": text}).encode(), {
                "Content-Type": "application/json", "Accept": "application/vnd.tosslab.jandi-v2+json"}), timeout=20).read()
        except Exception as e:
            print("jandi_failed", e, flush=True)
    if not (tok and chat) and not jandi:
        print("NOTIFY:", text, flush=True)


def log(*a):
    print(datetime.now(KST).isoformat(timespec="seconds"), *a, flush=True)


def report(cfg, s, res):
    name = cfg.get("name", cfg["bizItemId"])
    head = f"📅 {name} {s['date']} {s['time']} {cfg['people']}명"
    st = res["status"]
    if st == "approval_needed" and res.get("method") == "samsungpay_qr":
        notify(f"{head} 빈자리 잡음! 금액 {res.get('amount')}\n"
               "이 QR을 휴대폰 카메라로 스캔 → 삼성페이 지문/PIN 승인 (유효 3분)", res.get("qr"))
    elif st == "approval_needed":
        notify(f"{head} 빈자리 잡음! 결제 승인 대기 중 ({res.get('method')}). Ego Lite 화면을 확인하세요.")
    elif st == "booked_no_payment":
        notify(f"{head} 예약 신청 완료 (결제 없음).")
    else:
        notify(f"{head} 빈자리 감지했지만 자동 예약 중단: {st} {res.get('message', '')}\n"
               f"https://m.booking.naver.com/booking/{cfg['businessTypeId']}/bizes/{cfg['businessId']}/items/{cfg['bizItemId']}")


def main():
    args = sys.argv[1:]
    if not args:
        raise SystemExit(__doc__)
    cfg_path = Path(args[0]).resolve()
    mode = args[1] if len(args) > 1 and not args[1].startswith("--") else "check"
    opt = dict(zip(args[2::2], args[3::2])) if mode != "check" else {}
    cfg = json.loads(cfg_path.read_text())
    work = Path(cfg.get("workDir") or cfg_path.parent)
    load_env(cfg.get("envFile") or str(work / ".env"))
    done = cfg_path.with_suffix(".done")
    qr = work / (cfg_path.stem + "-qr.png")
    dates = cfg["dates"]

    if mode == "check":
        for d in dates:
            for s in slots(cfg, d):
                print(json.dumps({**s, "match": wanted(cfg, s)}, ensure_ascii=False))
        return
    if mode in ("probe", "book"):
        if "--date" in opt:
            s = {"date": opt["--date"], "time": opt["--time"]}
        else:
            cand = [s for d in dates for s in slots(cfg, d) if wanted(cfg, s)]
            if not cand:
                raise SystemExit("가용 회차 없음 — --date/--time 으로 지정하세요")
            s = cand[0]
        res = run_js(cfg, "probe" if mode == "probe" else "live", s["date"], s["time"], qr)
        print(json.dumps(res, ensure_ascii=False))
        if mode == "book":
            report(cfg, s, res)
        return

    interval = cfg.get("interval", 20)
    failed = {}
    log("감시 시작", cfg.get("name"), dates, cfg.get("times"), f"{cfg['people']}명")
    while not done.exists():
        if all(datetime.now(KST).date().isoformat() > d for d in dates):
            log("대상일 모두 지남, 종료")
            return
        try:
            cand = [s for d in dates for s in slots(cfg, d) if wanted(cfg, s)]
        except Exception as e:
            log("api_error", repr(e))
            time.sleep(max(30, interval))
            continue
        for s in cand:
            if time.time() - failed.get(s["slotId"], 0) < 300:
                continue
            log("빈자리", s)
            res = run_js(cfg, "live", s["date"], s["time"], qr)
            log(json.dumps(res, ensure_ascii=False))
            report(cfg, s, res)
            if res["status"] in ("approval_needed", "booked_no_payment"):
                done.write_text(json.dumps({"slot": s, "result": res}, ensure_ascii=False))
                return
            failed[s["slotId"]] = time.time()
        time.sleep(interval)


if __name__ == "__main__":
    main()
