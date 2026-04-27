"""
BGM 트랙별 12초 하이라이트 구간 자동 탐지.

알고리즘:
  1. MP3 → numpy로 디코딩 (mono 평균)
  2. 1초 윈도우 RMS energy 계산
  3. 12초 슬라이딩 윈도우의 평균 RMS 최대 지점 찾기
  4. 인트로/아웃트로 가중치 (전체 길이의 첫 8% / 마지막 8% 페널티 -10%)

출력:
  IN_THE_HEXAGON/src/game/bgmHighlights.json
  형식: { "barrel_roll": 42.3, "confidence": 18.7, ... } (단위: 초)

사용:
  python analyze_bgm_highlights.py
"""

import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
BGM_ROOT = ROOT / "public" / "music_asset" / "bgm"
OUT_FILE = ROOT / "src" / "game" / "bgmHighlights.json"

PHASE_WINDOW_SEC = 12.0   # HEX 페이즈 길이
RMS_WINDOW_SEC   = 1.0    # RMS 분석 단위
EDGE_PENALTY     = 0.10   # 인트로/아웃트로 페널티 (10%)
EDGE_FRAC        = 0.08   # 양 끝 8% 영역에 페널티

TRACKS = [
    ("jazz",      "swing_has_swung"),
    ("jazz",      "speakeasy"),
    ("jazz",      "strollin_cat"),
    ("classical", "sugar_plum"),
    ("classical", "sinfonia_5"),
    ("classical", "divertimento_k131"),
    ("hiphop",    "real_joint"),
    ("hiphop",    "devolution"),
    ("hiphop",    "bap_boom"),
    ("rock",      "glide"),
    ("rock",      "ship_of_theseus"),
    ("rock",      "space_gambler"),
    ("edm",       "handz_strobe"),
    ("edm",       "handz_in_search_of_sunrise"),
    ("edm",       "handz_faxing_berlin"),
]


def find_highlight(path: Path) -> tuple[float, float, float]:
    """returns (highlight_start_sec, total_dur_sec, peak_rms)"""
    data, sr = sf.read(str(path), always_2d=True)
    mono = data.mean(axis=1)
    total = len(mono) / sr

    win = int(RMS_WINDOW_SEC * sr)
    n_wins = len(mono) // win
    if n_wins < int(PHASE_WINDOW_SEC):
        # 곡이 너무 짧음 → 처음부터
        return 0.0, total, 0.0

    rms = np.sqrt(np.mean(mono[: n_wins * win].reshape(n_wins, win) ** 2, axis=1))

    # 12초 슬라이딩 평균
    k = int(PHASE_WINDOW_SEC)
    if n_wins < k:
        return 0.0, total, float(rms.mean())
    cum = np.concatenate(([0.0], np.cumsum(rms)))
    sliding = (cum[k:] - cum[:-k]) / k

    # 인트로/아웃트로 페널티
    edge_n = max(1, int(n_wins * EDGE_FRAC))
    weights = np.ones_like(sliding)
    weights[:edge_n] *= 1.0 - EDGE_PENALTY
    weights[-edge_n:] *= 1.0 - EDGE_PENALTY
    weighted = sliding * weights

    best_idx = int(np.argmax(weighted))
    return float(best_idx), total, float(sliding[best_idx])


def main():
    out = {}
    print(f"{'track':<22} {'len':>6} {'offset':>7} {'peakRMS':>8}")
    print("-" * 50)
    for phase, name in TRACKS:
        path = BGM_ROOT / phase / f"{name}.mp3"
        if not path.exists():
            print(f"[SKIP] {name}: file not found")
            continue
        try:
            offset, total, peak = find_highlight(path)
        except Exception as e:
            print(f"[FAIL] {name}: {e}")
            continue
        out[name] = round(offset, 1)
        print(f"{name:<22} {total:>6.1f} {offset:>7.1f} {peak:>8.4f}")

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nWrote {OUT_FILE} ({len(out)} entries)")


if __name__ == "__main__":
    main()
