// PLAGUE_APOTHECARY 게임 에셋 (bg.png, vial.png) WebP 변환.
// DALL·E 원본 ~2MB → WebP lossless ~200~400KB.
//
// 사용:
//   cd fe
//   npm install --no-save sharp
//   node scripts/optimize_plague_assets.mjs
import { stat } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ASSET_DIR = join(__dirname, '..', 'src', 'games', 'PLAGUE_APOTHECARY', 'assets')

const TARGETS = [
  { src: 'bg.png',   maxWidth: 1920, quality: 85 },   // 배경 — 큰 사이즈, lossy 허용
  { src: 'vial.png', maxWidth: 512,  quality: 90 },   // 약병 — 작은 사이즈, 살짝 더 보존
]

const fmt = (n) => `${(n / 1024).toFixed(1)} KB`

for (const t of TARGETS) {
  const inPath  = join(ASSET_DIR, t.src)
  const outPath = inPath.replace(/\.png$/, '.webp')
  const inStat  = await stat(inPath).catch(() => null)
  if (!inStat) { console.warn(`skip ${t.src} (없음)`); continue }

  await sharp(inPath)
    .resize(t.maxWidth, undefined, { withoutEnlargement: true })
    .webp({ quality: t.quality, effort: 6 })
    .toFile(outPath)

  const outStat = await stat(outPath)
  const ratio = ((1 - outStat.size / inStat.size) * 100).toFixed(1)
  console.log(`${t.src.padEnd(12)} ${fmt(inStat.size).padStart(10)} → ${fmt(outStat.size).padStart(10)}  (-${ratio}%)`)
}
