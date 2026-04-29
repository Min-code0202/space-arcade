// 슬롯 아이콘 PNG → WebP lossless 변환 + 256×256 다운사이즈.
// DALL·E 원본은 1254×1254 RGB로 ~1.5MB 씩 → 도트 슬롯 96px 표시에는 256이면 충분.
//
// ⚠️ sharp는 Linux 빌드용 lockfile(@emnapi 등) 정합성 깨짐 방지를 위해
//    devDependencies에 넣지 않음. 변환할 때만 일회성 설치 후 사용:
//
//   cd fe
//   npm install --no-save sharp
//   node scripts/optimize_slot_icons.mjs
//   # (선택) git checkout package-lock.json  # 락파일 변경 되돌리기
//
// 옵션 (env var):
//   SIZE=256          출력 크기 (기본 256)
//   QUALITY=lossless  webp 품질 (lossless | 90 등 숫자)
//   KERNEL=nearest    리사이즈 커널 (nearest=픽셀 유지 / lanczos3=부드러움)
//   STRIP_BG=1        dark purple(<25,25,40 RGB) 픽셀을 투명으로 처리 (간이 누끼)
//   OUT_SUFFIX=_nuki  출력 파일명 접미사 (기본 없음, 누끼 버전만 따로 만들 때)
import { readdir, stat } from 'node:fs/promises'
import { join, basename, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = dirname(fileURLToPath(import.meta.url))
const SLOT_DIR = join(__dirname, '..', 'public', 'slot_asset')
const SIZE       = Number(process.env.SIZE)    || 256
const QUALITY    = process.env.QUALITY         || 'lossless'
const KERNEL     = process.env.KERNEL          || 'nearest'
const STRIP_BG   = process.env.STRIP_BG === '1'
const OUT_SUFFIX = process.env.OUT_SUFFIX      || ''

const fmt = (n) => `${(n / 1024).toFixed(1)} KB`

async function main() {
  // .png만 변환 대상 (.webp는 이미 만들어진 결과물이므로 재변환 제외)
  const files = (await readdir(SLOT_DIR)).filter((f) => f.endsWith('.png'))
  if (!files.length) { console.error('no .png in', SLOT_DIR); process.exit(1) }

  console.log(`[optimize_slot_icons] ${files.length}개 PNG 변환 — size=${SIZE}, quality=${QUALITY}, kernel=${KERNEL}${STRIP_BG ? ', strip-bg' : ''}`)
  let totalIn = 0, totalOut = 0

  for (const file of files) {
    const inPath  = join(SLOT_DIR, file)
    const outPath = join(SLOT_DIR, `${basename(file, extname(file))}${OUT_SUFFIX}.webp`)

    const inStat  = await stat(inPath)
    let pipeline = sharp(inPath).resize(SIZE, SIZE, { kernel: KERNEL, fit: 'contain' })

    if (STRIP_BG) {
      // dark purple 배경(R<25 G<25 B<40)을 투명으로. RGB를 RGBA로 확장하며 alpha 채널 생성.
      const { data, info } = await pipeline.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] < 25 && data[i + 1] < 25 && data[i + 2] < 40) data[i + 3] = 0
      }
      pipeline = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    }

    const webpOpts = QUALITY === 'lossless'
      ? { lossless: true, effort: 6 }
      : { quality: Number(QUALITY), effort: 6 }

    await pipeline.webp(webpOpts).toFile(outPath)
    const outStat = await stat(outPath)

    const ratio = ((1 - outStat.size / inStat.size) * 100).toFixed(1)
    console.log(`  ${file.padEnd(28)} ${fmt(inStat.size).padStart(10)} → ${fmt(outStat.size).padStart(10)}  (-${ratio}%)`)
    totalIn  += inStat.size
    totalOut += outStat.size
  }

  console.log(`\n총합: ${fmt(totalIn)} → ${fmt(totalOut)}  (-${((1 - totalOut / totalIn) * 100).toFixed(1)}%)`)
  console.log('PNG 원본은 그대로 둠. SlotReveal에서 .webp 참조하도록 변경 후 PNG 수동 삭제 권장.')
}

main().catch((e) => { console.error(e); process.exit(1) })
