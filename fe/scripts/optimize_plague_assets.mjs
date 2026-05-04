// PLAGUE_APOTHECARY 게임 에셋 WebP 변환 + alpha 검증.
// DALL·E 원본 + remove.bg 누끼 결과(N-removebg-preview.png) → 1/9 사이즈 WebP.
//
// 사용:
//   cd fe
//   npm install --no-save sharp
//   node scripts/optimize_plague_assets.mjs
import { stat, unlink } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ASSET_DIR = join(__dirname, '..', 'src', 'games', 'PLAGUE_APOTHECARY', 'assets')

const VIAL_NAMES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']

// 누끼된 PNG는 보통 `{name}-removebg-preview.png` 형식 (remove.bg 출력).
// 폴백으로 `{name}.png`도 처리.
const TARGETS = [
  ...VIAL_NAMES.map((n) => ({
    candidates: [`${n}-removebg-preview.png`, `${n}.png`],
    out: `${n}.webp`,
    maxWidth: 512, quality: 90, deletePng: true,
  })),
  // bg는 이미 webp이거나 누끼 불필요.
  { candidates: ['bg.png'], out: 'bg.webp', maxWidth: 1920, quality: 85, deletePng: true },
]

const fmt = (n) => `${(n / 1024).toFixed(1)} KB`

async function pickInput(candidates) {
  for (const c of candidates) {
    const p = join(ASSET_DIR, c)
    const s = await stat(p).catch(() => null)
    if (s) return { path: p, name: c, size: s.size }
  }
  return null
}

let totalIn = 0
let totalOut = 0
const converted = []

for (const t of TARGETS) {
  const input = await pickInput(t.candidates)
  if (!input) { console.warn(`skip ${t.out} (입력 없음: ${t.candidates.join(' | ')})`); continue }

  const outPath = join(ASSET_DIR, t.out)
  await sharp(input.path)
    .resize(t.maxWidth, undefined, { withoutEnlargement: true })
    .webp({ quality: t.quality, effort: 6, alphaQuality: 100 })
    .toFile(outPath)

  const outStat = await stat(outPath)
  totalIn += input.size
  totalOut += outStat.size
  const ratio = ((1 - outStat.size / input.size) * 100).toFixed(1)
  console.log(`${input.name.padEnd(30)} ${fmt(input.size).padStart(10)} → ${fmt(outStat.size).padStart(10)}  (-${ratio}%)`)
  converted.push(outPath)

  if (t.deletePng) await unlink(input.path)
}

console.log('-'.repeat(70))
console.log(`${'TOTAL'.padEnd(30)} ${fmt(totalIn).padStart(10)} → ${fmt(totalOut).padStart(10)}  (-${((1 - totalOut / totalIn) * 100).toFixed(1)}%)`)

// 사용 안 하는 legacy 자산 정리.
const LEGACY = ['vial.webp', 'vial.png']
for (const name of LEGACY) {
  const p = join(ASSET_DIR, name)
  const s = await stat(p).catch(() => null)
  if (s) {
    await unlink(p)
    console.log(`removed legacy: ${name}`)
  }
}

// alpha 검증 — 출력 webp 모두 hasAlpha + 모서리 픽셀이 투명한지 확인.
console.log('\n[alpha verification]')
for (const p of converted) {
  const meta = await sharp(p).metadata()
  const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const w = info.width, h = info.height, ch = info.channels
  const at = (x, y) => {
    const i = (y * w + x) * ch
    return data[i + 3]   // alpha
  }
  const corners = [at(2, 2), at(w - 3, 2), at(2, h - 3), at(w - 3, h - 3)]
  const transparent = corners.every((a) => a < 32)
  const name = p.split(/[\\/]/).pop()
  console.log(`${name.padEnd(14)} hasAlpha=${meta.hasAlpha} corners=[${corners.join(',')}] ${transparent ? '✓ transparent' : '✗ OPAQUE BACKGROUND'}`)
}
