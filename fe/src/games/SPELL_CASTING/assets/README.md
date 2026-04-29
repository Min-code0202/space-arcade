# SPELL_CASTING 에셋 다운로드 가이드

이 폴더의 파일들은 **외부 에셋이라 git에 커밋되지 않습니다** (각자 다운로드).
받은 후 아래 경로 그대로 배치하시면 코드가 자동으로 인식합니다 (Phase C-4 / C-5).

## 1. 마법사 캐릭터 — LuizMelo Wizard Pack (CC0, 무료)

URL: https://luizmelo.itch.io/wizard-pack

다운로드 후 ZIP 풀고:

```
fe/src/games/SPELL_CASTING/assets/wizard/
├── idle.png       # ← Wizard Pack/Idle.png 리네임
├── attack1.png    # ← Wizard Pack/Attack1.png 리네임
├── attack2.png    # ← Wizard Pack/Attack2.png 리네임 (옵션)
└── hit.png        # ← Wizard Pack/Hit.png 리네임 (옵션, lockout 시 사용 가능)
```

스프라이트시트 프레임 수 (참고):
- Idle: 4 프레임
- Attack1: 8 프레임
- Attack2: 8 프레임

## 2. 4원소 룬 아이콘 — Malkas "The 4 Elements" (PWYW ~$1, 상업 OK)

URL: https://malkas.itch.io/elemental-skill-icons

V1(아이콘) 또는 V2(애니메이션) 중 골라서:

```
fe/src/games/SPELL_CASTING/assets/runes/
├── fire.png       # → 룬 D
├── water.png      # → 룬 F
├── wind.png       # → 룬 J
└── earth.png      # → 룬 K
```

(에셋 미존재 시 자체 SVG 아이콘으로 fallback. 굳이 안 받아도 게임은 정상 동작)

## 3. 적/허수아비 — Elthen Training Dummy (무료, 상업 OK)

URL: https://elthen.itch.io/2d-pixel-art-training-dummy

```
fe/src/games/SPELL_CASTING/assets/dummy/
├── idle.png
└── hit.png        # (옵션 — 피격 모션이 있으면)
```

## 4. BGM — OpenGameArt CC0 Fantasy Music & Sounds (CC0, 무료)

URL: https://opengameart.org/content/cc0-fantasy-music-sounds

21곡 중 배틀 테마 1곡 (예: "Battle Theme A" 또는 "Boss Battle Music") 를 선택:

```
fe/src/games/SPELL_CASTING/assets/audio/
└── bgm.mp3        # ← 위 컬렉션에서 1곡 골라 리네임
```

## 5. SFX — Pixabay (무료, 무허가)

URL: https://pixabay.com/sound-effects/search/spell/

- `rune.mp3` — 룬 입력 시 톡 (짧은 chime)
- `cast.mp3` — 시퀀스 완성 시 마법 발사 (whoosh + 임팩트)
- `fail.mp3` — 미스 lockout 시작 (디스소너스 톤)
- `big-spell.mp3` — 콤보 5 도달 시 강한 마법 (선택)

```
fe/src/games/SPELL_CASTING/assets/audio/
├── rune.mp3
├── cast.mp3
├── fail.mp3
└── big-spell.mp3
```

## 다운로드 후

C-4 (스프라이트시트 통합) / C-5 (사운드 통합) 작업을 진행하면 자동으로 활용됩니다.
SVG placeholder는 그대로 fallback으로 남아 있어, 일부 에셋만 받아도 게임이 깨지지 않습니다.
