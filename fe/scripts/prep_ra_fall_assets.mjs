// RA_FALL 자산 일괄 변환 — bow_asset/ 원본 → fe/public/ra_fall_dist/ + slot_asset/.
//
// 게임 자산: PNG → WebP lossless (원본 해상도 유지). 사운드: rename copy.
// 슬롯 아이콘: ra_fall.png → 256×256 WebP + nuki(투명) 변환.
//
// 사전 준비:
//   cd fe
//   npm install --no-save sharp
//   node scripts/prep_ra_fall_assets.mjs
//   # (선택) git checkout package-lock.json

import { copyFile, mkdir, readdir, stat } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT      = join(__dirname, '..', '..')
const SRC       = join(ROOT, 'bow_asset')
const GAME_OUT  = join(__dirname, '..', 'public', 'ra_fall_dist')
const SLOT_OUT  = join(__dirname, '..', 'public', 'slot_asset')

// 게임 자산 — source PNG → target WebP (rename 포함).
// 동적 우선순위: real_new_*.png > new_*.png > 기본명. 가장 최신 재작업 버전 자동 사용.
function resolveSrc(present, base) {
  if (present.has(`real_new_${base}`)) return `real_new_${base}`
  if (present.has(`new_${base}`)) return `new_${base}`
  return base
}
const PNG_MAP_DEF = {
  'bg.png':           'bg.webp',
  'bow.png':          'bow.webp',
  'arrow.png':        'arrow.webp',
  'stuck_arrow.png':  'arrow_stuck.webp',  // assets.ts arrowStuck과 매칭
  'target.png':       'target.webp',
  // 3종 표적 — 사용자 파일명 new_sun/moon/star.png를 target_*로 변환
  'new_sun.png':      'target_sun.webp',
  'new_moon.png':     'target_moon.webp',
  'new_star.png':     'target_star.webp',
}

// 사운드 — source mp3 → target mp3 (rename 포함)
const MP3_MAP = {
  'bgm.mp3':            'bgm.mp3',
  'arrow_impact.mp3':   'hit.mp3',         // assets.ts hit (fallback)
  'arrow_miss.mp3':     'miss.mp3',
  'bow_loading.mp3':    'draw.mp3',
  'bow_release.mp3':    'release.mp3',
  // 표적별 hit 사운드 — 사용자 파일명 (sun/moon/star)_hit.mp3 → hit_*.mp3
  'sun_hit.mp3':        'hit_sun.mp3',
  'moon_hit.mp3':       'hit_moon.mp3',
  'star_hit.mp3':       'hit_star.mp3',
}

const fmt = (n) => `${(n / 1024).toFixed(1)} KB`

async function ensure(dir) { await mkdir(dir, { recursive: true }) }

async function convertPng(srcName, dstName) {
  const src = join(SRC, srcName)
  const dst = join(GAME_OUT, dstName)
  const inStat = await stat(src)
  await sharp(src).webp({ lossless: true, effort: 6 }).toFile(dst)
  const outStat = await stat(dst)
  const ratio = ((1 - outStat.size / inStat.size) * 100).toFixed(1)
  console.log(`  ${srcName.padEnd(20)} → ${dstName.padEnd(22)}  ${fmt(inStat.size).padStart(10)} → ${fmt(outStat.size).padStart(10)}  (-${ratio}%)`)
}

async function copyMp3(srcName, dstName) {
  const src = join(SRC, srcName)
  const dst = join(GAME_OUT, dstName)
  await copyFile(src, dst)
  const s = await stat(dst)
  console.log(`  ${srcName.padEnd(20)} → ${dstName.padEnd(22)}  ${fmt(s.size).padStart(10)}`)
}

async function convertSlotIcon(srcName) {
  // ra_fall.png → ra_fall.webp (256×256 lossless, dark bg 유지)
  //              + ra_fall_nuki.webp (256×256, dark bg 투명화)
  const src = join(SRC, srcName)
  const base = srcName.replace(/\.png$/, '')
  const dst = join(SLOT_OUT, `${base}.webp`)
  const dstNuki = join(SLOT_OUT, `${base}_nuki.webp`)

  await sharp(src).resize(256, 256, { kernel: 'nearest', fit: 'contain' })
    .webp({ lossless: true, effort: 6 }).toFile(dst)
  const s1 = await stat(dst)
  console.log(`  [slot]  ${srcName.padEnd(18)} → ${base}.webp        ${fmt(s1.size).padStart(10)}`)

  // nuki — dark purple bg(R<25 G<25 B<40) → 투명 처리
  const { data, info } = await sharp(src).resize(256, 256, { kernel: 'nearest', fit: 'contain' })
    .ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < 25 && data[i + 1] < 25 && data[i + 2] < 40) data[i + 3] = 0
  }
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .webp({ lossless: true, effort: 6 }).toFile(dstNuki)
  const s2 = await stat(dstNuki)
  console.log(`  [slot]  ${srcName.padEnd(18)} → ${base}_nuki.webp   ${fmt(s2.size).padStart(10)}  (transparent bg)`)
}

async function main() {
  await ensure(GAME_OUT)
  await ensure(SLOT_OUT)

  const present = new Set(await readdir(SRC))
  const missing = (...names) => names.filter((n) => !present.has(n))

  console.log(`\n[prep_ra_fall_assets]`)
  console.log(`  source: ${SRC}`)
  console.log(`  game out: ${GAME_OUT}`)
  console.log(`  slot out: ${SLOT_OUT}\n`)

  console.log('── 게임 자산 (PNG → WebP lossless) ──')
  for (const [base, dst] of Object.entries(PNG_MAP_DEF)) {
    const src = resolveSrc(present, base)
    if (!present.has(src)) { console.log(`  ⚠ ${base} 없음 — skip`); continue }
    if (src !== base) console.log(`  (using new_ override: ${src})`)
    await convertPng(src, dst)
  }

  console.log('\n── 사운드 (rename copy) ──')
  for (const [src, dst] of Object.entries(MP3_MAP)) {
    if (!present.has(src)) { console.log(`  ⚠ ${src} 없음 — skip`); continue }
    await copyMp3(src, dst)
  }

  console.log('\n── 슬롯 아이콘 ──')
  if (present.has('ra_fall.png')) {
    await convertSlotIcon('ra_fall.png')
  } else {
    console.log('  ⚠ ra_fall.png 없음 — skip')
  }

  // 누락 체크 — real_new_/new_ override 고려: base 또는 변형 중 하나만 있으면 OK
  const baseFiles = ['bg.png','bow.png','arrow.png','stuck_arrow.png','target.png']
  const missBase = baseFiles.filter((b) =>
    !present.has(b) && !present.has(`new_${b}`) && !present.has(`real_new_${b}`),
  )
  const missOther = ['bgm.mp3','arrow_impact.mp3','arrow_miss.mp3','bow_loading.mp3','bow_release.mp3','ra_fall.png']
    .filter((n) => !present.has(n))
  const miss = [...missBase, ...missOther]
  if (miss.length) console.log(`\n⚠ 누락: ${miss.join(', ')}`)

  console.log(`\n✓ 완료. 다음 단계 — S3 업로드:`)
  console.log(`   ${GAME_OUT}/*  →  s3://<bucket>/ra_fall/`)
  console.log(`   ${SLOT_OUT}/ra_fall.webp + ra_fall_nuki.webp  →  s3://<bucket>/common/slot_asset/`)
}

main().catch((e) => { console.error(e); process.exit(1) })
