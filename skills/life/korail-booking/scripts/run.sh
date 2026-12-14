#!/bin/zsh
# usage: run.sh <config.json> [watch|dry|probe]
#   probe: 조회 조건 세팅 후 해당 날짜 열차표(API 값) 출력, 대상 열차에 ★
#   dry  : 감시 판정 2회 (예약·예약대기·알림 없음)
#   watch: 감시·예약. 스크립트가 죽으면 15초 뒤 재시작, <slug>.done 생기면 종료 — nohup … & 로 실행
set -u
here=${0:A:h}
cfg=${1:A}
mode=${2:-watch}
[[ -f $cfg ]] || { echo "config 없음: $1" >&2; exit 2; }
dir=$(/usr/bin/python3 -c 'import json,sys,os; c=json.load(open(sys.argv[1])); print(c.get("workDir") or os.path.dirname(sys.argv[1]))' "$cfg")
slug=${cfg:t:r}
q() { /usr/bin/python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$1"; }
run_once() {
  { printf 'const CONFIG_PATH = %s; const MODE = "%s"; const SCRIPTS_DIR = %s;\n' "$(q $cfg)" "$mode" "$(q $here)"
    cat "$here/korail_watch.js"; } | ego-browser nodejs
}
if [[ $mode != watch ]]; then run_once; exit $?; fi
rm -f "$dir/$slug.done"
while [[ ! -f $dir/$slug.done ]]; do
  run_once >> "$dir/$slug.stdout" 2>&1
  code=$?
  [[ -f $dir/$slug.done ]] && break
  echo "[$(date '+%F %T')] watcher exited ($code), restart in 15s" >> "$dir/$slug.log"
  sleep 15
done
