#!/usr/bin/env bash
# BGM 일괄 다운로드 — FMA(silvermansound 호환) 양쪽 지원.
# FMA 페이지: HTML 안의 storage MP3 URL을 grep으로 추출
# silvermansound: HTML에 직접 wp-content MP3 URL 있어 동일 grep으로 매칭됨

set -u

BGM_ROOT="$(cd "$(dirname "$0")/.." && pwd)/public/music_asset/bgm"

# phase|filename|page_url
TRACKS=(
  "jazz|swing_has_swung|https://www.silvermansound.com/free-music/swing-has-swung"
  "jazz|speakeasy|https://www.silvermansound.com/free-music/speakeasy"
  "jazz|strollin_cat|https://www.silvermansound.com/free-music/strollin-cat"
  "classical|sugar_plum|https://freemusicarchive.org/music/Kevin_MacLeod/Classical_Sampler/Dance_of_the_Sugar_Plum_Fairy/"
  "classical|sinfonia_5|https://freemusicarchive.org/music/Kevin_MacLeod/Classical_Sampler/Sinfonia_Number_5/"
  "classical|divertimento_k131|https://freemusicarchive.org/music/Kevin_MacLeod/Classical_Sampler/Divertimento_K131/"
  "hiphop|real_joint|https://freemusicarchive.org/music/Ketsa/concrete-flowers/real-joint/"
  "hiphop|devolution|https://freemusicarchive.org/music/Ketsa/the-unveiling/devolution/"
  "hiphop|bap_boom|https://freemusicarchive.org/music/Ketsa/the-unveiling/bap-boom/"
  "rock|glide|https://freemusicarchive.org/music/lemon-knife/event-horizon-1/glide-instrumental/"
  "rock|ship_of_theseus|https://freemusicarchive.org/music/lemon-knife/event-horizon-1/ship-of-theseus-instrumental/"
  "rock|space_gambler|https://freemusicarchive.org/music/lemon-knife/event-horizon-1/space-gambler-instrumental/"
  "edm|handz_strobe|https://freemusicarchive.org/music/1000-handz/cc-by-free-to-use-dancehouse-instrumentals/strobe/"
  "edm|handz_in_search_of_sunrise|https://freemusicarchive.org/music/1000-handz/cc-by-free-to-use-dancehouse-instrumentals/in-search-of-sunrise/"
  "edm|handz_faxing_berlin|https://freemusicarchive.org/music/1000-handz/cc-by-free-to-use-dancehouse-instrumentals/faxing-berlin/"
)

UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"

ok=0
fail=0
for entry in "${TRACKS[@]}"; do
  IFS='|' read -r phase name page_url <<< "$entry"
  out_dir="$BGM_ROOT/$phase"
  out_file="$out_dir/$name.mp3"

  if [[ -s "$out_file" ]]; then
    echo "[skip] $phase/$name.mp3 already exists ($(stat -c%s "$out_file") bytes)"
    continue
  fi

  # 두 호스트 모두 지원: FMA(files.freemusicarchive.org) + silvermansound(silvermansound.com/wp-content)
  # FMA는 escape된 \/ 처리 필요, silvermansound는 raw URL이라 둘 다 정규화
  mp3_url=$(curl -s -L -A "$UA" "$page_url" \
    | grep -oE '"https:(\\\/\\\/|//)(files\.freemusicarchive\.org|www\.silvermansound\.com)[^"]+\.mp3"' \
    | head -1 \
    | sed -e 's|^"||' -e 's|"$||' -e 's|\\/|/|g')

  if [[ -z "$mp3_url" ]]; then
    echo "[FAIL] $phase/$name — MP3 URL not found in page: $page_url"
    fail=$((fail+1))
    continue
  fi

  http=$(curl -s -L -A "$UA" -o "$out_file" -w "%{http_code}" "$mp3_url")
  size=$(stat -c%s "$out_file" 2>/dev/null || echo 0)

  if [[ "$http" == "200" && "$size" -gt 100000 ]]; then
    echo "[ok]   $phase/$name.mp3 ($((size/1024))KB)"
    ok=$((ok+1))
  else
    echo "[FAIL] $phase/$name — http=$http size=$size url=$mp3_url"
    rm -f "$out_file"
    fail=$((fail+1))
  fi
done

echo "----"
echo "Result: $ok ok, $fail fail (target dir: $BGM_ROOT)"
