#!/usr/bin/env bash
# CDN 업로드용 staging 폴더 생성. S3 콘솔에서 폴더 통째로 드래그하기 위함.
#
# 사용:
#   bash fe/scripts/stage_cdn_uploads.sh
#
# 결과:
#   fe/upload-staging/
#     plague/                  → s3://<bucket>/plague/
#     dash/                    → s3://<bucket>/dash/
#     hexa/                    → s3://<bucket>/hexa/  (안에 bgm/{phase}/ 그대로)
#     common/slot_asset/       → s3://<bucket>/common/slot_asset/
#     common/portal_assets/    → s3://<bucket>/common/portal_assets/
#     UPLOAD_MANIFEST.md       → 어디로 어떻게 올릴지 가이드
#
# 업로드 검증 후 원본 게임 assets/ 폴더는 통째로 삭제 가능.

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
STAGE="$FE_DIR/upload-staging"

rm -rf "$STAGE"
mkdir -p "$STAGE/plague" "$STAGE/dash" "$STAGE/hexa/bgm" \
         "$STAGE/common/slot_asset" "$STAGE/common/portal_assets"

# ── PLAGUE_APOTHECARY ─────────────────────────────────────────
echo "[PLAGUE]"
cp "$FE_DIR/src/games/PLAGUE_APOTHECARY/assets/bg.webp"       "$STAGE/plague/bg.webp"
cp "$FE_DIR/src/games/PLAGUE_APOTHECARY/assets/bgm_new.mp3"   "$STAGE/plague/bgm.mp3"   # 이름 변경
for n in one two three four five six seven eight nine; do
  cp "$FE_DIR/src/games/PLAGUE_APOTHECARY/assets/$n.webp"     "$STAGE/plague/$n.webp"
done

# ── common/slot_asset (PLAGUE 전용 — 다른 게임 slot은 이미 master에서 CDN 이주됨) ──
echo "[common/slot_asset]"
cp "$FE_DIR/public/slot_asset/plague_apothecary.png"          "$STAGE/common/slot_asset/"
cp "$FE_DIR/public/slot_asset/plague_apothecary.webp"         "$STAGE/common/slot_asset/"
cp "$FE_DIR/public/slot_asset/plague_apothecary_nuki.webp"    "$STAGE/common/slot_asset/"

# ── common/portal_assets (warp 효과음 — 페이지 전환에서 재생) ──
echo "[common/portal_assets]"
cp "$FE_DIR/src/games/warp.mp3"                               "$STAGE/common/portal_assets/warp.mp3"

# ── DASH_DASH ─────────────────────────────────────────────────
echo "[DASH]"
cp "$FE_DIR/src/games/DASH_DASH/assets/"*.webp                "$STAGE/dash/"
cp "$FE_DIR/src/games/DASH_DASH/assets/sonican_wizard_rider.mp3" "$STAGE/dash/"

# ── IN_THE_HEXAGON ─────────────────────────────────────────────
echo "[HEXA]"
cp "$FE_DIR/src/games/IN_THE_HEXAGON/assets/"*.png            "$STAGE/hexa/"
for phase in classical edm hiphop jazz rock; do
  mkdir -p "$STAGE/hexa/bgm/$phase"
  cp "$FE_DIR/src/games/IN_THE_HEXAGON/assets/bgm/$phase/"*.mp3 "$STAGE/hexa/bgm/$phase/"
done

# ── 매니페스트 README 생성 ─────────────────────────────────────
cat > "$STAGE/UPLOAD_MANIFEST.md" <<'EOF'
# CDN 업로드 매니페스트

S3 버킷: 사용자 콘솔의 미니게임 자산 버킷
CloudFront: https://d2org2i71ujebd.cloudfront.net/

## 업로드 방법

각 staging 하위 폴더를 S3 콘솔의 동일 이름 폴더로 **폴더 통째로** 드래그.
이미 존재하는 파일은 덮어쓰기.

| staging 폴더 | S3 경로 | 파일 수 | 비고 |
|---|---|---|---|
| `plague/` | `s3://<bucket>/plague/` | 11 | bg + bgm + 1~9 약병 |
| `dash/` | `s3://<bucket>/dash/` | 34 | sprites 33 + bgm 1 |
| `hexa/` | `s3://<bucket>/hexa/` | 14 + 15 | images + bgm 5 phase × 3 |
| `common/slot_asset/` | `s3://<bucket>/common/slot_asset/` | 3 | PLAGUE slot 자산 (다른 게임은 master에서 이미 이주) |
| `common/portal_assets/` | `s3://<bucket>/common/portal_assets/` | 1 | warp.mp3 (페이지 전환 효과음) |

## 권한

업로드 후 모든 파일은 **public read** 권한이어야 CloudFront origin에서 anonymous fetch 가능.
버킷 정책으로 `s3:GetObject *` 허용되어 있으면 추가 설정 불필요.

## 캐시 무효화 (CloudFront)

기존 파일을 덮어쓴 경우 CloudFront invalidation 필수:
- `/plague/*`
- `/dash/*`
- `/hexa/*`
- `/common/*`

콘솔 → CloudFront → 해당 distribution → Invalidations → Create.

## 업로드 후 클라이언트 작업

이 staging 폴더 내용을 모두 올린 뒤 알려주시면:
1. 로컬 게임 `assets/` 폴더 통째로 삭제 (PLAGUE/DASH/HEXA + warp.mp3 + public/slot_asset/plague_*)
2. DASH/HEXA `cdn.ts` 신설 + SpriteLoader/BgmPlayer/bgmManifest 코드 변경
3. tsc 검증 + 커밋
EOF

# ── 결과 요약 ─────────────────────────────────────────────────
echo
echo "=== STAGING 완료 ==="
du -sh "$STAGE"/* 2>/dev/null
echo
echo "전체: $(du -sh "$STAGE" | cut -f1)"
echo "매니페스트: $STAGE/UPLOAD_MANIFEST.md"
