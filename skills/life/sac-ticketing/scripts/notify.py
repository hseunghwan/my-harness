#!/usr/bin/env python3
"""알림 전송: 텔레그램(TG_TOKEN/TG_CHAT) · 잔디(JANDI_URL) 웹훅. 표준 라이브러리만 사용.

usage: notify.py [--env /path/.env] "메시지"
설정은 --env 파일(KEY=VALUE 줄) 또는 환경변수에서 읽는다. 설정된 채널만 보낸다.
"""
import json
import os
import sys
import urllib.request

args = sys.argv[1:]
if len(args) >= 2 and args[0] == "--env":
    env_path, args = args[1], args[2:]
    try:
        for line in open(env_path, encoding="utf-8"):
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    except OSError as e:
        print(f"env 파일 읽기 실패: {e}", file=sys.stderr)
text = " ".join(args) or "(빈 메시지)"


def post(url, payload, headers=None):
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json", **(headers or {})},
    )
    urllib.request.urlopen(req, timeout=20).read()


sent = 0
tok, chat, jandi = os.environ.get("TG_TOKEN"), os.environ.get("TG_CHAT"), os.environ.get("JANDI_URL")
if tok and chat:
    try:
        post(f"https://api.telegram.org/bot{tok}/sendMessage", {"chat_id": chat, "text": text, "disable_web_page_preview": True})
        sent += 1
    except Exception as e:
        print(f"텔레그램 전송 실패: {e}", file=sys.stderr)
if jandi:
    try:
        post(jandi, {"body": text, "connectColor": "#E01E5A"}, {"Accept": "application/vnd.tosslab.jandi-v2+json"})
        sent += 1
    except Exception as e:
        print(f"잔디 전송 실패: {e}", file=sys.stderr)
if not sent:
    print(f"(전송된 채널 없음) {text}", file=sys.stderr)
    sys.exit(1)
