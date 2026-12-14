#!/bin/zsh
# usage: run.sh <config.json> [watch|dry|rehearse|probe]
#   watch: 감시 (스크립트가 죽으면 15초 뒤 재시작, <slug>.done 생기면 종료) — 보통 nohup … & 로 백그라운드 실행
#   dry  : 조회·매칭 2회만 (예매·알림 없음)
#   rehearse: 매칭 좌석으로 결제수단 선택까지만 진행 후 확정 전 중단·좌석 반납 (흐름 점검)
#   probe: 예매창 열어 날짜/회차/잔여석/좌석 이름 형식 출력
set -u
here=${0:A:h}
cfg=${1:A}
mode=${2:-watch}
[[ -f $cfg ]] || { echo "config 없음: $1" >&2; exit 2; }
dir=$(/usr/bin/python3 -c 'import json,sys,os; c=json.load(open(sys.argv[1])); print(c.get("workDir") or os.path.dirname(sys.argv[1]))' "$cfg")
slug=${cfg:t:r}
run_once() {
  { printf 'const CONFIG_PATH = %s; const MODE = "%s";\n' "$(/usr/bin/python3 -c 'import json,sys; print(json.dumps(sys.argv[1]))' "$cfg")" "$mode"
    cat "$here/sac_watch.js"; } | ego-browser nodejs
}
if [[ $mode != watch ]]; then run_once; exit $?; fi
while [[ ! -f $dir/$slug.done ]]; do
  run_once >> "$dir/$slug.stdout" 2>&1
  code=$?
  [[ -f $dir/$slug.done ]] && break
  echo "[$(date '+%F %T')] watcher exited ($code), restart in 15s" >> "$dir/$slug.log"
  sleep 15
done
