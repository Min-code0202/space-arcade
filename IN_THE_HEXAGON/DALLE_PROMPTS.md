# Super Hexa ST — DALL-E 프롬프트 전체 (Music Era Tour · 5 Phases)

> **사용법**: 각 프롬프트 블록을 **그대로 복사**해서 ChatGPT (DALL-E 3) 에 붙여넣기.
>
> **컨셉**: "차원 이동하는 우주비행사 오리너구리가 5개 음악 무대를 순회"
>   Jazz → Classical → Hiphop → Rock → EDM
> **생성 순서**: Backgrounds → Cursors → Particles → Menu → Mascot
>
> **중요**: 모든 배경은 **중심이 어두워야 함** (게임 영역 가독성 확보 — 중앙 폴리곤 + 벽 렌더링)
> **톤**: painterly pixel art / 16-bit RPG / Octopath Traveler 느낌은 유지하되 각 장르 고유의 분위기 강화

---

## 📐 에셋 목록 (총 14개 신규 + 2개 공용 = 15 파일)

| 순서 | 파일명 | 크기 | 용도 |
|-----|-------|------|------|
| 1 | `bg_jazz.png` | 1792×1024 | Speakeasy 배경 (0–12s) — 1920s 재즈 클럽 |
| 2 | `bg_classical.png` | 1792×1024 | Concert Hall 배경 (12–24s) — 바로크 콘서트홀 |
| 3 | `bg_hiphop.png` | 1792×1024 | Block Party 배경 (24–36s) — 뉴욕 스트리트 블록파티 |
| 4 | `bg_rock.png` | 1792×1024 | Arena 배경 (36–48s) — 스타디움 록 아레나 |
| 5 | `bg_edm.png` | 1792×1024 | Drop Zone 배경 (48–60s) — EDM 레이브 피크 |
| 6 | `cursor_jazz.png` | 256×256 | 플레이어 커서 — 황금 뮤직 노트 |
| 7 | `cursor_classical.png` | 256×256 | 플레이어 커서 — 아이보리 트레블 클레프 |
| 8 | `cursor_hiphop.png` | 256×256 | 플레이어 커서 — 오렌지 스프레이 화살표 |
| 9 | `cursor_rock.png` | 256×256 | 플레이어 커서 — 크림슨+크롬 기타 피크 |
| 10 | `cursor_edm.png` | 256×256 | 플레이어 커서 — 스트로브 번개 |
| 11 | `particle_warm.png` | 256×256 | 따뜻한 글로우 (Jazz/Classical/Hiphop/Rock 공용) |
| 12 | `particle_strobe.png` | 256×256 | 스트로브 RGB 글리치 (EDM 전용) |
| 13 | `menu_bg_tour.png` | 1792×1024 | 메인 메뉴 — 5시대 콜라주 |
| 14 | `mascot.png` | 512×512 | 우주비행사 오리너구리 (중앙, 전 페이즈 공통) |

---

# 🎷 BACKGROUNDS (페이즈 배경 5종)

모든 배경은 **중심(약 40%) 이 어두워야** 게임 UI가 읽힘. 1792×1024 ultrawide 16:9 (캔버스 960×540 에 cover fit).

## 1. Jazz Speakeasy — `bg_jazz.png`

```
Create an ULTRAWIDE game background image, 1792×1024 pixels (16:9), centered radial composition.

Subject: The interior of a 1920s underground JAZZ SPEAKEASY seen from a
low angle, just before the first note. Warm amber lamps glow along the
edges of a dim club — velvet booths, a grand piano silhouette in the
far corner, brass horns hanging on wood-paneled walls, cigar smoke
curling through golden light shafts, vintage art deco patterns on the
ceiling. Old wood floor shimmers with reflected candlelight.
At the exact CENTER of the image (about 40% of the frame) the scene
gets NOTICEABLY DARKER — an empty "stage spotlight pit" where the game
polygon and walls will render.

Palette:
- Base darkness:   #0a0e1a (deep midnight navy)
- Mid depth:       #1a1408 (dark wood-amber)
- Highlights:      #e8b648 (warm gold lamp)
- Glints:          #f4d888 (candlelight)

CRITICAL REQUIREMENTS:
- Center 40% must be darker / emptier (radial inward-vignette).
- NO human characters, NO animals, NO UI elements, NO text, NO watermarks.
- Smoke-filled, intimate, before-the-show anticipation.
- Warm golden-amber lighting dominant.

Art style: painterly pixel art game background, 16-bit RPG aesthetic
like Octopath Traveler, art-deco jazz-club interior, warm cinematic
chiaroscuro lighting, hand-painted detail.

Format: 1792×1024 ultrawide 16:9, PNG.
```

---

## 2. Classical Concert Hall — `bg_classical.png`

```
Create an ULTRAWIDE game background image, 1792×1024 pixels (16:9), centered radial composition.

Subject: The interior of a grand BAROQUE CONCERT HALL, viewed looking
up toward a vaulted ceiling. Cream-ivory marble columns line the edges,
soft burgundy velvet drapes hang between them, a massive crystal
chandelier glitters in the upper reaches. Gilded plaster ornaments,
painted ceiling frescos (angels, instruments) peek at the corners.
A row of gold music stands and an empty string-section silhouette
along the lower edges. Warm candle-gold light bathes the ivory stone
softly. Soft dust motes float in the beams.
At the exact CENTER (about 40% of frame) the scene FADES INTO DARKER
warm burgundy-black — the "orchestra pit" where the pentagon and
walls render cleanly.

Palette:
- Base darkness:   #14101a (dark velvet warm)
- Mid depth:       #352028 (burgundy shadow)
- Highlights:      #f0e0a8 (ivory with gold)
- Glints:          #ffffff (chandelier sparkle), #c8a040 (gilded accent)
- Accent:          #a03050 (burgundy velvet)

CRITICAL REQUIREMENTS:
- Center 40% is darker — orchestra-pit convergence.
- Symmetrical/formal composition (classical architecture = bilateral symmetry).
- Ivory/cream dominance (NOT yellow-gold — brighter, pastel).
- NO people, NO silhouettes of musicians, NO text, NO UI.
- Refined, regal, pre-performance stillness mood.

Art style: painterly pixel art game background, 16-bit RPG aesthetic,
baroque opera-house interior, gilded ornamental detail, candle-lit
warm-ivory ambience, Octopath Traveler painterly depth, classical
architecture symmetry.

Format: 1792×1024 ultrawide 16:9, PNG.
```

---

## 3. Hiphop Block Party — `bg_hiphop.png`

```
Create an ULTRAWIDE game background image, 1792×1024 pixels (16:9), centered radial composition.

Subject: A late-1980s/90s NEW YORK STREET BLOCK PARTY at dusk, viewed
from street level looking up between tenement buildings. Concrete walls
plastered with VIVID GRAFFITI TAGS (orange, green, purple spray-paint
letters — no English words, just abstract graffiti shapes), fire
escapes zigzag up the edges, a silhouette boombox sits on the lower
corner, a DJ turntable cord snakes across the ground. Cardboard squares
for breakdancing in the mid-distance. Streetlamp amber glow + graffiti
neon bounce light the concrete. Paint-splatter textures on the walls,
a single colored spotlight cutting the smoky air.
At the exact CENTER (about 40% of frame) the scene DARKENS — an empty
cleared-space on the asphalt where the hexagon and walls will render.

Palette:
- Base darkness:   #0f0f12 (dark concrete)
- Mid depth:       #2a1a08 (streetlamp shadow)
- Highlights:      #ff9030 (vivid graffiti orange)
- Accents:         #48c080 (spray green), #8040d0 (spray purple)
- Glints:          #e8e0c8 (streetlamp cream)

CRITICAL REQUIREMENTS:
- Center 40% darkest — asphalt floor void.
- ORANGE is the DOMINANT highlight hue; green + purple as accent tags.
- Gritty concrete texture visible on walls and floor.
- NO people, NO readable text (graffiti = abstract shapes only), NO UI, NO watermarks.
- Street-night vibe, urban, confident, kinetic.

Art style: painterly pixel art game background, 16-bit RPG aesthetic,
urban street photography meets Jet Set Radio, graffiti-layered concrete,
streetlamp orange + spray-paint neon, dusk-to-night concrete city mood.

Format: 1792×1024 ultrawide 16:9, PNG.
```

---

## 4. Rock Arena — `bg_rock.png`

```
Create an ULTRAWIDE game background image, 1792×1024 pixels (16:9), centered radial composition.

Subject: The INSIDE OF A MASSIVE STADIUM ROCK ARENA at the peak of a
concert. Looking up from stage floor toward the catwalk grid above.
Towering chrome amp stacks line the edges, crimson stage lights cut
through thick fog from the upper corners, a drum kit silhouette
(cymbals, kick drum) sits in the lower mid-frame, tangled black cables
snake on the ground. Distant crowd silhouette implied as a dark
horizontal mass at the bottom edge — no individual faces. Sparks of
pyrotechnics flare from the upper edges, smoke curls around the stage
lights. Chrome mic stand reflects red. An amber stage spotlight beam
cuts across diagonally.
At the exact CENTER (about 40% of frame) there is a BLACKENED ARENA
VOID — where the heptagon and walls render against minimal distraction.

Palette:
- Base darkness:   #180808 (charred black-red)
- Mid depth:       #3a0a10 (dried blood)
- Highlights:      #e64040 (fiery crimson), #ff9020 (stage amber)
- Accents:         #c0c0c0 (chrome silver), #ffffff (spotlight burst)

CRITICAL REQUIREMENTS:
- Center 40% darkest — stage floor focal void.
- CRIMSON RED dominant with chrome-silver + amber accents.
- Smoke/fog layer on middle mid-ground (softens mid distance).
- NO readable band name, NO text, NO individual crowd faces, NO UI.
- Raw, aggressive, sweat-and-metal stage atmosphere.

Art style: painterly pixel art game background, 16-bit RPG aesthetic,
stadium-rock concert photography, chrome + smoke + crimson stage light,
pyrotechnic sparks, aggressive cinematic contrast, Octopath Traveler
painterly with heavier grit.

Format: 1792×1024 ultrawide 16:9, PNG.
```

---

## 5. EDM Drop Zone — `bg_edm.png` (EXTREME)

```
Create an ULTRAWIDE game background image, 1792×1024 pixels (16:9), centered radial composition.

Subject: The INSIDE OF A MASSIVE EDM RAVE at its peak drop. Strobing
white-hot light pulses radiate outward from a central dark void.
Chromatic aberration splits the light into magenta, cyan, and gold
fringes. Laser beams crisscross from edges toward center. The very
edges are overwhelming bright white/colored strobe. Confetti, colored
light streaks, and glitch-scanline artifacts tear across corners.
Motion-blur streaks suggest extreme energy and movement.
At the exact CENTER (about 30% of frame) — a BLACK VOID, the "drop
zone" where the gameplay arena renders (needs maximum contrast to
stay readable against chaotic edges).

Palette:
- Base darkness:   #080208 (near-black with violet tint)
- Mid tones:       #2a0a30 (dark magenta)
- Highlights:      #ff40c0 (hot magenta)
- Accents:         #40c0ff (electric cyan), #ffff80 (laser gold), #ffffff (strobe white)

CRITICAL REQUIREMENTS:
- Center 30% MUST BE THE DARKEST (void black) — gameplay readability.
- Strobe / laser beams emanate OUTWARD from center to edges.
- Chromatic aberration (RGB channel offset) visible on bright elements.
- NO people, NO silhouettes, NO UI, NO text.
- Overwhelming energy at edges, dead-calm center — contrast is the point.
- Glitch / digital artifact feel.

Art style: painterly pixel art game background, 16-bit RPG aesthetic
with modern glitch layer, EDM rave interior, chromatic aberration,
strobe-light photography, kaleidoscopic laser overlays, final-boss
climactic atmosphere.

Format: 1792×1024 ultrawide 16:9, PNG.
```

---

# 🎯 PLAYER CURSORS (페이즈별 장르 아이콘, 5종)

마스코트는 중앙에 따로 — 커서는 **단순한 phase 심볼**. 순수 검정 배경 위 발광 아이콘. 위쪽(top) 이 뾰족/예리 (커서는 바깥 향함).

## 6. Jazz Cursor — `cursor_jazz.png`

```
Create a square game sprite on pure solid BLACK background, 256×256.

Subject: A single glowing GOLDEN MUSIC NOTE (eighth note ♪ shape)
with an art-deco flourish, pointing UP. The note head is at the
bottom, stem pointing straight up, flag curving at the top. The
entire shape is bathed in warm gold glow with brass reflections.
Subtle art-deco triangular rays behind it give a "spotlight" feel.

Palette: warm gold core (#e8b648), hot white center, amber outer
glow (#c08838), dark fade to edges.

CRITICAL REQUIREMENTS:
- Background MUST be pure solid #000000.
- Icon occupies ~50-65% of frame, centered.
- Clear vertical orientation — pointed tip of flag at TOP.
- NO text, NO border, NO watermark, NO other elements.

Art style: painterly pixel art game icon, 16-bit RPG, art-deco jazz,
warm-gold additive glow, soft painterly shading.

Format: 256×256 square, PNG with pure black background.
```

---

## 7. Classical Cursor — `cursor_classical.png`

```
Create a square game sprite on pure solid BLACK background, 256×256.

Subject: A single elegant TREBLE CLEF (𝄞 symbol) pointing UP,
rendered in polished IVORY-CREAM with gilded gold highlights along
its curves. Two small soft candle-glow sparkles flank it. Refined
baroque ornamental flourishes subtly curl from its base. The upper
curl of the clef is the tallest, extending as the tip UPWARD.

Palette: ivory cream core (#f0e0a8), bright white specular,
gilded gold accent (#c8a040), soft burgundy whisper (#a03050) only
at lowest base curl, dark fade to edges.

CRITICAL REQUIREMENTS:
- Background MUST be pure solid #000000.
- Icon occupies ~55-70% of frame, centered.
- Clear UP direction — the top curl of the clef at TOP of frame.
- Refined, clean linework — NOT grungy.
- NO text, NO border, NO musical staff lines, NO watermark.

Art style: painterly pixel art game icon, 16-bit RPG, baroque
classical ornamental, ivory-cream with soft gold luminance, gentle
candle-glow halo.

Format: 256×256 square, PNG with pure black background.
```

---

## 8. Hiphop Cursor — `cursor_hiphop.png`

```
Create a square game sprite on pure solid BLACK background, 256×256.

Subject: A single bold SPRAY-PAINT ARROW pointing UP, rendered like
graffiti — thick chunky strokes, dripping paint runs on the sides,
vivid orange with aerosol halo. The arrow tip is sharp and points to
the TOP of the frame. A faint green and purple secondary shadow
sits behind the orange (split-print graffiti effect). Paint splatter
dots scatter near the base.

Palette: vivid orange core (#ff9030), paint-run highlight (#ffcc80),
green secondary shadow (#48c080), purple secondary shadow (#8040d0),
dark fade to edges.

CRITICAL REQUIREMENTS:
- Background MUST be pure solid #000000.
- Icon occupies ~55-70% of frame, centered.
- Sharp arrow TIP at TOP — clear upward direction.
- Visible paint-drip texture along the arrow's edges.
- NO text, NO border, NO readable lettering, NO watermark.

Art style: painterly pixel art game icon, 16-bit RPG, urban graffiti
spray-can aesthetic, offset color shadow (split-print), aerosol halo,
Jet Set Radio vibe.

Format: 256×256 square, PNG with pure black background.
```

---

## 9. Rock Cursor — `cursor_rock.png`

```
Create a square game sprite on pure solid BLACK background, 256×256.

Subject: A single GUITAR PICK pointing UP (pointed end at top,
rounded shoulders at bottom), rendered in chrome metallic with
crimson-red hot flame licking up along its edges. A white-hot spark
blasts from the apex. Chrome reflections streak horizontally across
the pick's surface. Slight motion-blur trails of amber-red stream
from the sides, implying violent movement.

Palette: chrome silver (#c0c0c0), crimson hot (#e64040), molten
orange accent (#ff9020), white-hot spark (#ffffff), dark fade to
edges.

CRITICAL REQUIREMENTS:
- Background MUST be pure solid #000000.
- Icon occupies ~55-70% of frame, centered.
- Sharp pick tip at TOP — clear upward direction.
- Chrome polished reflection AND fire licking are BOTH visible.
- NO text, NO border, NO watermark.

Art style: painterly pixel art game icon, 16-bit RPG, heavy-metal
album-cover aesthetic, chrome + fire, aggressive specular highlights,
stadium-rock iconography.

Format: 256×256 square, PNG with pure black background.
```

---

## 10. EDM Cursor — `cursor_edm.png`

```
Create a square game sprite on pure solid BLACK background, 256×256.

Subject: A single jagged WHITE STROBE LIGHTNING BOLT pointing UP,
with chromatic aberration splitting the edges into magenta on one
side and cyan on the other. Sharp angular zigzag shape, very bright
center, RGB-split fringes. Small glitch-scanline artifacts scatter
around the bolt's edges.

Palette: pure white-hot core (#ffffff), magenta fringe (#ff40a0),
cyan fringe (#40c0ff), dark edges.

CRITICAL REQUIREMENTS:
- Background MUST be pure solid #000000.
- Icon occupies ~55-75% of frame, centered.
- Sharp apex at TOP — clear upward direction.
- Visible RGB channel offset (chromatic aberration).
- NO text, NO UI, NO watermark.

Art style: pixel art glitch icon, strobe-light photograph feel,
EDM rave, chromatic aberration, digital tear artifact, additive
bright core.

Format: 256×256 square, PNG with pure black background.
```

---

# ✨ PARTICLES (이펙트용, 2종)

additive blend (`lighter`) 합성 — **검정 배경에 밝은 중심 + 부드러운 페이드**.

## 11. Warm Particle — `particle_warm.png`

```
Create a square game particle sprite on pure solid BLACK background, 256×256.

Subject: A single abstract WARM GLOW PARTICLE — a small blurry soft
bright golden-white hot core with wispy amber and pink tendrils
radiating outward in 4-6 loose directions. Warm, stage-light feel.
Designed for additive-blend layering: brightest center, smooth fade
to transparent black at edges.

Palette: hot white core, warm gold halo (#e8b648), pink wisps
(#ff80b0), smooth fade to black.

CRITICAL REQUIREMENTS:
- Background MUST be pure solid #000000 (for additive blend).
- Particle occupies ~50-70% of frame, centered.
- ALL edges SOFT and blurry (no sharp pixel lines).
- Brightest point in exact center.
- NO text, NO UI, NO border.

Art style: soft painterly pixel particle, additive-blend friendly,
stage-lamp sparkle, warm-concert atmosphere.

Format: 256×256 square, PNG with pure black background.
```

---

## 12. Strobe Particle — `particle_strobe.png` (EDM 전용)

```
Create a square game particle sprite on pure solid BLACK background, 256×256.

Subject: A single HOLOGRAPHIC STROBE-GLITCH PARTICLE. A bright
white-hot center with rainbow chromatic aberration splitting into
magenta on one side and cyan on the other, sharp angular sparkle
rays extending in 6-8 geometric directions like a starburst, with
glitch scanline artifacts scattered around. More geometric and
digital than the warm particle.

Palette: pure white-hot core, magenta (#ff40a0), cyan (#40c0ff),
gold (#ffff80) split into prismatic rays.

CRITICAL REQUIREMENTS:
- Background MUST be pure solid #000000.
- Particle occupies ~60-80% of frame, centered.
- Visible CHROMATIC ABERRATION (RGB channel offset).
- Sharp ANGULAR rays (not soft like warm).
- NO text, NO UI, NO border.

Art style: holographic glitch particle, prismatic dispersion,
EDM rave strobe, chromatic aberration artifact, digital starburst.

Format: 256×256 square, PNG with pure black background.
```

---

# 🏠 MENU BACKGROUND (1개)

## 13. Tour Menu — `menu_bg_tour.png`

```
Create an ULTRAWIDE game menu background, 1792×1024 pixels (16:9).

Subject: An epic title screen showing ALL FIVE MUSIC ERAS radiating
outward from a central stage vortex like five pie slices. The five
segments blend at their edges with a swirling light ring. Each
segment shows one era's core visual motif (no specific characters,
no people, no text):

- Segment 1 (upper-left sector, ~10-2 o'clock):
    JAZZ SPEAKEASY — warm amber lamps, velvet + smoke, brass horns,
    art-deco gold
- Segment 2 (right sector, ~2-5 o'clock):
    CLASSICAL CONCERT HALL — ivory marble columns, crystal chandelier,
    soft burgundy velvet, gilded trim
- Segment 3 (lower-right sector, ~5-7 o'clock):
    HIPHOP BLOCK PARTY — concrete grey + graffiti orange/green/purple,
    fire-escape silhouette, spray paint splatter
- Segment 4 (lower-left sector, ~7-10 o'clock):
    ROCK ARENA — chrome amp stacks, crimson stage light, smoke, sparks
- Segment 5 (upper sector, ~10-2 o'clock, top center for hierarchy):
    EDM DROP — strobe white/magenta/cyan + laser beams + glitch
    (Actually use pentagonal radial division — top-center for EDM
     since it's the climax)

At the exact CENTER — a SWIRLING STAGE-LIGHT VORTEX of white-gold
where all five eras converge. Sound-wave ripples radiate outward.
Slightly brighter than gameplay backgrounds (menu vortex can glow).

CRITICAL REQUIREMENTS:
- 5 SEGMENTS radiating from center (pentagonal division, NOT quadrants).
- Center vortex is bright focal point (not dark — this is menu).
- UPPER CENTER has visual breathing room for large title overlay.
- Each segment clearly distinguishes era by palette + motif.
- NO people, NO animals, NO UI, NO text, NO lettering.
- Epic, cinematic, "journey through music time" feel.

Palette per segment:
- Jazz:      #1a1408 / #e8b648 (amber)
- Classical: #14101a / #f0e0a8 + #a03050 (ivory+burgundy)
- Hiphop:    #0f0f12 / #ff9030 + #48c080 + #8040d0 (orange+graffiti)
- Rock:      #180808 / #e64040 + #c0c0c0 (crimson+chrome)
- EDM:       #080208 / #ff40c0 + #40c0ff + #ffffff (strobe)
- Vortex:    #ffffff / #ffe080 (stage-light white-gold)

Art style: painterly pixel art menu background, 16-bit RPG title
like Octopath Traveler / Final Fantasy, cinematic music-festival
atmosphere, pentagonal radial composition.

Format: 1792×1024 ultrawide, PNG.
```

---

# 🦆 MASCOT (중앙 캐릭터, 1개)

차원 이동하는 우주비행사 오리너구리. 모든 페이즈 공통. ~72px 로 렌더, 카메라 회전과 무관하게 항상 위쪽.

## 14. Astronaut Platypus — `mascot.png`

```
Create a square game mascot sprite on pure solid BLACK background, 512×512.

Subject: A cute cartoon PLATYPUS wearing a clear dome ASTRONAUT HELMET,
front-facing view, looking straight at the camera. This is a COSMIC DJ
EXPLORER — a dimension-hopping platypus visiting different music eras.
The platypus has:
- A round, soft, brown-tan body (front torso visible with tiny arms folded)
- A distinctive flat orange-brown DUCK-LIKE BILL (horizontal, below helmet glass)
- Two large round black eyes visible through the clear helmet visor
- A small breathing apparatus hint near the bill
- Simple space-suit collar/shoulders, with a tiny subtle neon piping along
  the seams (hints at synthwave aesthetic without overpowering)
- The helmet has soft cyan-teal rim light reflection on top
- Posture is calm, confident, slightly smiling — curious cosmic explorer

CRITICAL REQUIREMENTS:
- Background MUST be pure solid #000000 (for alpha extraction).
- Character occupies ~75% of frame, centered.
- FRONT-FACING view, symmetric, bilateral.
- Head/helmet at TOP of frame, bill pointing FORWARD, suit at BOTTOM.
- NO text, NO UI, NO watermark, NO scenery, NO extra elements.
- Helmet glass reflection SUBTLE — face visible clearly.

Palette:
- Helmet glass: transparent with cyan #8ac8e0 rim light
- Bill: warm orange-brown #c06030
- Body fur: soft warm brown #805030
- Suit: off-white with subtle cyan neon trim #40c8e0
- Eyes: solid black #0a0a0a with tiny white highlight

Art style: painterly pixel art game sprite, 16-bit RPG aesthetic like
Octopath Traveler, cute friendly mascot, cosmic DJ / dimensional
explorer vibe, soft shading, approachable chibi proportions.

Format: 512×512 square, PNG with pure black background.
```

---

# 🔧 후처리 가이드

## A. 스프라이트/파티클 검은 배경 → 알파 추출

`cursor_*`, `particle_*`, `mascot` 은 배경 #000000 → 알파 투명 변환:

```python
from PIL import Image
from collections import deque

def extract_alpha(src, dst, threshold=28, soft=20):
    img = Image.open(src).convert("RGBA")
    w, h = img.size; px = img.load()
    def is_black(p): return p[0]<threshold and p[1]<threshold and p[2]<threshold
    visited = [[False]*w for _ in range(h)]; q = deque()
    for x in range(w):
        for y in (0, h-1):
            if is_black(px[x,y]): q.append((x,y)); visited[y][x]=True
    for y in range(h):
        for x in (0, w-1):
            if is_black(px[x,y]) and not visited[y][x]:
                q.append((x,y)); visited[y][x]=True
    while q:
        x, y = q.popleft(); px[x,y] = (0,0,0,0)
        for dx,dy in ((-1,0),(1,0),(0,-1),(0,1)):
            nx, ny = x+dx, y+dy
            if 0<=nx<w and 0<=ny<h and not visited[ny][nx] and is_black(px[nx,ny]):
                visited[ny][nx]=True; q.append((nx,ny))
    for y in range(h):
        for x in range(w):
            r,g,b,a = px[x,y]
            if a == 0: continue
            bright = (r+g+b)/3
            if bright < threshold + soft:
                k = max(0.0, (bright-threshold)/soft)
                px[x,y] = (r,g,b,int(a*k))
    img.save(dst, "PNG", optimize=True)

for name in ["cursor_jazz", "cursor_classical", "cursor_hiphop",
             "cursor_rock", "cursor_edm",
             "particle_warm", "particle_strobe", "mascot"]:
    extract_alpha(f"new_asset/{name}.png", f"IN_THE_HEXAGON/public/music_asset/{name}.png")
```

## B. 배경 PNG 유지

배경 5종 + 메뉴 = 불투명 PNG 그대로 (`/assets/bg_*.png`, `/assets/menu_bg_tour.png`).

---

# 📋 작업 체크리스트

## Phase A: 배경 5장
- [ ] `bg_jazz.png` — 재즈 스피크이지
- [ ] `bg_classical.png` — 바로크 콘서트홀
- [ ] `bg_hiphop.png` — 스트리트 블록파티
- [ ] `bg_rock.png` — 스타디움 록 아레나
- [ ] `bg_edm.png` — EDM 드롭존

## Phase B: 플레이어 커서 5종
- [ ] `cursor_jazz.png` — 황금 뮤직 노트
- [ ] `cursor_classical.png` — 아이보리 트레블 클레프
- [ ] `cursor_hiphop.png` — 오렌지 스프레이 화살표
- [ ] `cursor_rock.png` — 크롬+크림슨 기타 피크
- [ ] `cursor_edm.png` — 스트로브 번개

## Phase C: 파티클 2종
- [ ] `particle_warm.png` — 따뜻한 글로우
- [ ] `particle_strobe.png` — 스트로브 글리치

## Phase D: 메뉴
- [ ] `menu_bg_tour.png` — 5시대 콜라주 (펜타고널)

## Phase E: 마스코트
- [ ] `mascot.png` — 우주비행사 오리너구리

## 후처리
- [ ] cursor_*, particle_*, mascot 알파 추출 (Python 스크립트 A)
- [ ] `IN_THE_HEXAGON/public/music_asset/` 에 배치
- [ ] `npm run dev` 로 렌더 확인

---

# 💡 DALL-E 사용 팁

1. **스타일 일관성**: 첫 배경 생성 후 "same painterly pixel style, same palette approach, Octopath Traveler look" 지시로 세션 유지.

2. **중앙 어두움 강조**: 배경이 중앙에 밝게 나오면 "The CENTER must be darker than the edges — radial vignette INVERTED" 재지시.

3. **검정 배경 (커서/파티클/마스코트)**: 회색 또는 그라디언트로 나오면 "Background MUST be pure #000000 solid black, no dark grey, no gradient, no pattern" 강조 재요청.

4. **위쪽 방향 (커서)**: 위로 뾰족한 모양이 안 나오면 "The sharpest point/apex MUST be at the TOP of the frame, clearly pointing UPWARD" 추가.

5. **팔레트 중복 방지**: 각 배경 생성 시 "Palette must contrast with the OTHER four phases — see color codes above, do not drift toward similar hues" 강조.

6. **DALL-E 3 해상도 제약**: 1024×1024 / 1792×1024 / 1024×1792 만 지원. 256×256 커서는 1024 로 받아 후처리 리사이즈.

---

**끝. Music Era Tour 5-Phase — Jazz → Classical → Hiphop → Rock → EDM. 팔레트가 서로 겹치지 않도록 5개 장르 각각 독립된 hue 축을 가집니다.**
