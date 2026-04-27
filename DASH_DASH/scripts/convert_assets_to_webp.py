"""
DASH 에셋 PNG/JPG → WebP 일괄 변환.

품질 정책:
  - PNG (스프라이트, 알파채널 있음) → WebP lossless (alpha 보존, 무손실)
    : 스프라이트는 픽셀 정확도 중요 + 알파 채널 깨짐 방지
  - JPG (배경, 알파 없음) → WebP quality 85 (시각적 무손실 수준)
    : 배경은 좀 더 압축해도 됨

원본 파일은 보존 (git에서 삭제는 별도 단계).

사용:
  python convert_assets_to_webp.py
"""

from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSET_DIR = ROOT / "public" / "assets"

PNG_OPTS = {"format": "WEBP", "lossless": True, "quality": 100, "method": 6}
JPG_OPTS = {"format": "WEBP", "lossless": False, "quality": 85, "method": 6}


def convert_one(src: Path) -> tuple[int, int]:
    """returns (original_bytes, webp_bytes)"""
    dst = src.with_suffix(".webp")
    img = Image.open(src)
    if src.suffix.lower() in (".jpg", ".jpeg"):
        # JPG는 RGB(no alpha)이지만 RGBA로 변환되면 quality 85 lossy 사용
        img.save(str(dst), **JPG_OPTS)
    else:
        # PNG는 알파 보존 lossless
        img.save(str(dst), **PNG_OPTS)
    return src.stat().st_size, dst.stat().st_size


def main():
    files = sorted(
        list(ASSET_DIR.glob("*.png"))
        + list(ASSET_DIR.glob("*.jpg"))
        + list(ASSET_DIR.glob("*.jpeg"))
    )
    if not files:
        print(f"No PNG/JPG found in {ASSET_DIR}")
        return

    total_orig = 0
    total_webp = 0
    print(f"{'file':<35} {'orig':>10} {'webp':>10} {'saved':>8}")
    print("-" * 70)
    for src in files:
        try:
            orig, webp = convert_one(src)
        except Exception as e:
            print(f"[FAIL] {src.name}: {e}")
            continue
        total_orig += orig
        total_webp += webp
        saved_pct = (1 - webp / orig) * 100 if orig else 0
        print(
            f"{src.name:<35} {orig // 1024:>7}KB  {webp // 1024:>7}KB  {saved_pct:>5.0f}%"
        )

    print("-" * 70)
    saved = total_orig - total_webp
    print(
        f"{'TOTAL':<35} {total_orig // 1024 // 1024:>5}MB    "
        f"{total_webp // 1024 // 1024:>5}MB    "
        f"{(saved // 1024 // 1024)}MB ({saved / total_orig * 100:.0f}%)"
    )


if __name__ == "__main__":
    main()
