import { useState } from 'react';

const FONT_DISPLAY = "'Cinzel', 'Malgun Gothic', '맑은 고딕', sans-serif";
const FONT_NUMERIC = "'DotGothic16', 'Malgun Gothic', '맑은 고딕', monospace";
const SHADOW_OUTLINE = '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 2px 2px 4px rgba(0,0,0,0.8)';
const SHADOW_TEXT    = '1px 1px 0 rgba(0,0,0,0.9), 2px 2px 0 rgba(0,0,0,0.55)';

const fsize = (px) => `clamp(${px * 0.55}px, ${(px / 540 * 100).toFixed(2)}cqh, ${px * 1.8}px)`;

const pixelBorder = (color, size = 2) => ({
  boxShadow: [
    `-${size}px 0 0 0 ${color}`,
    `${size}px 0 0 0 ${color}`,
    `0 -${size}px 0 0 ${color}`,
    `0 ${size}px 0 0 ${color}`,
  ].join(', '),
});

// 페이즈별 간단 설명 — 시작 전 "무엇이 올지" 알려주기
const PHASE_GUIDE = [
  { label: '재즈 바',    color: '#e8b648', detail: '4각형 · 느린 스윙 간격' },
  { label: '클래식 홀', color: '#f0e0a8', detail: '5각형 · 좌우 대칭 더블 gap' },
  { label: '블록 파티', color: '#ff9030', detail: '6각형 · 엇박 싱코페이션 + 가짜 gap' },
  { label: '록 아레나', color: '#ff5850', detail: '7각형 · pulse 폭 변동 + 연타 더블' },
  { label: 'EDM 드롭',  color: '#ff40c0', detail: '원형 · 다중 gap + 드롭존 버스트' },
];

export function MenuScreen({ seed, onStart }) {
  const [hover, setHover] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [seedInput, setSeedInput] = useState(String(seed));

  const parsedSeed = (() => {
    const n = parseInt(seedInput, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  })();
  const valid = parsedSeed !== null;

  const handlePlay = () => {
    if (!valid) return;
    onStart(parsedSeed);
  };
  const randomize = () => {
    const s = Math.floor(Math.random() * 1_000_000) + 1;
    setSeedInput(String(s));
  };

  return (
    <div style={{
      position: 'absolute', inset: 0,
      zIndex: 100,
      containerType: 'size',
      backgroundImage: "url('/music_asset/menu_bg-tour.png')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundColor: '#05080a',
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      animation: 'hudFadeIn 0.45s linear forwards',
    }}>
      <div style={{
        position: 'absolute', inset: 0,
        background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 20%, rgba(0,4,10,0.78) 100%)',
      }} />

      <div style={{
        position: 'relative',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        gap: '2cqh', marginTop: '-6cqh',
      }}>
        <div style={{
          fontFamily: FONT_DISPLAY, fontSize: fsize(14),
          letterSpacing: 8, color: '#8ab0c8',
          textShadow: SHADOW_OUTLINE,
        }}>
          ✦  디멘셔널 비트 투어  ✦
        </div>

        <div style={{
          fontFamily: FONT_DISPLAY, fontSize: fsize(72),
          fontWeight: 900, letterSpacing: 14,
          color: '#a0d8f0', textTransform: 'uppercase',
          textShadow: SHADOW_OUTLINE, lineHeight: 1,
        }}>
          Super Hexa
        </div>

        <div style={{
          fontFamily: FONT_NUMERIC, fontSize: fsize(11),
          color: '#6a90a8', letterSpacing: 2, marginTop: '1cqh',
          textShadow: SHADOW_TEXT,
          textAlign: 'center', maxWidth: '80vw',
        }}>
          재즈 바 → 클래식 홀 → 블록 파티 → 록 아레나 → EDM 드롭
        </div>

        {/* Seed 입력 + Randomize */}
        <div style={{
          marginTop: '2cqh',
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <label style={{
            fontFamily: FONT_DISPLAY, fontSize: fsize(11),
            color: '#6a8a9a', letterSpacing: 2,
            textShadow: SHADOW_TEXT,
          }}>
            시드
          </label>
          <input
            type="text"
            inputMode="numeric"
            pattern="\d*"
            value={seedInput}
            onChange={(e) => setSeedInput(e.target.value.replace(/\D/g, '').slice(0, 7))}
            onKeyDown={(e) => { if (e.key === 'Enter' && valid) handlePlay(); }}
            style={{
              background: 'rgba(8,16,24,0.92)',
              color: valid ? '#a0d8f0' : '#ff6040',
              fontFamily: FONT_NUMERIC, fontSize: fsize(16),
              letterSpacing: 2,
              padding: '6px 12px',
              width: 120, textAlign: 'center',
              border: 'none',
              outline: 'none',
              textShadow: SHADOW_TEXT,
              ...pixelBorder(valid ? '#486078' : '#ff6040', 2),
            }}
          />
          <button
            onClick={randomize}
            style={{
              background: 'rgba(8,16,24,0.92)',
              color: '#8ab0c8',
              padding: '6px 12px',
              fontFamily: FONT_DISPLAY, fontSize: fsize(11),
              letterSpacing: 2,
              border: 'none', cursor: 'pointer', textShadow: SHADOW_TEXT,
              ...pixelBorder('#486078', 2),
            }}
          >
            ⟲ 무작위
          </button>
        </div>

        <div style={{ display: 'flex', gap: 14, marginTop: '2cqh', alignItems: 'center' }}>
          <button
            onClick={handlePlay}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            disabled={!valid}
            style={{
              background: hover && valid ? 'rgba(20,40,56,0.95)' : 'rgba(8,16,24,0.92)',
              color: valid ? '#a0d8f0' : '#506878',
              padding: `${hover && valid ? 13 : 12}px ${hover && valid ? 44 : 40}px`,
              fontFamily: FONT_DISPLAY, fontSize: fsize(24),
              fontWeight: 900, letterSpacing: 8,
              border: 'none',
              cursor: valid ? 'pointer' : 'not-allowed', textShadow: SHADOW_OUTLINE,
              transition: 'all 0.12s ease-out',
              transform: hover && valid ? 'scale(1.04)' : 'scale(1)',
              ...pixelBorder(valid ? '#a0d8f0' : '#506878', 3),
            }}
          >
            ▸ 시작
          </button>

          <button
            onClick={() => setShowHelp(v => !v)}
            style={{
              background: 'rgba(8,16,24,0.92)',
              color: showHelp ? '#ffe080' : '#8ab0c8',
              padding: '10px 22px',
              fontFamily: FONT_DISPLAY, fontSize: fsize(14),
              fontWeight: 700, letterSpacing: 4,
              border: 'none', cursor: 'pointer', textShadow: SHADOW_TEXT,
              ...pixelBorder(showHelp ? '#ffe080' : '#486078', 2),
            }}
          >
            ? 플레이 방법
          </button>
        </div>

        <div style={{
          fontFamily: FONT_NUMERIC, fontSize: fsize(11),
          color: '#506878', letterSpacing: 2, marginTop: '1cqh',
          textShadow: SHADOW_TEXT,
        }}>
          ← / → — 커서 회전   |   Esc — 일시정지
        </div>
      </div>

      {/* 플레이 방법 팝업 — showHelp 일 때만 */}
      {showHelp && (
        <div
          onClick={() => setShowHelp(false)}
          style={{
            position: 'absolute', inset: 0,
            background: 'rgba(2,4,8,0.82)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 200, cursor: 'pointer',
            animation: 'hudFadeIn 0.2s linear forwards',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'rgba(5,8,14,0.96)',
              padding: '28px 40px', maxWidth: 620,
              display: 'flex', flexDirection: 'column', gap: 14,
              cursor: 'default',
              ...pixelBorder('#a0d8f0', 3),
            }}
          >
            <div style={{
              fontFamily: FONT_DISPLAY, fontSize: fsize(22),
              fontWeight: 900, letterSpacing: 6,
              color: '#a0d8f0', textShadow: SHADOW_OUTLINE,
              textAlign: 'center',
            }}>
              플레이 방법
            </div>

            <div style={{
              fontFamily: FONT_NUMERIC, fontSize: fsize(13),
              color: '#c8e0f0', lineHeight: 1.6, letterSpacing: 1,
              textShadow: SHADOW_TEXT,
            }}>
              <div style={{ marginBottom: 10 }}>
                <span style={{ color: '#ffe080' }}>▸ 목표</span> — 중앙을 중심으로 다가오는 벽을 커서를 회전시켜
                <span style={{ color: '#ffe080' }}> gap(빈 틈)</span> 안에 맞춰 통과하기.
                60초 동안 버텨 5개 음악 무대를 전부 돌면 클리어.
              </div>
              <div style={{ marginBottom: 10 }}>
                <span style={{ color: '#ffe080' }}>▸ 조작</span> — <b style={{ color: '#a0d8f0' }}>← / →</b> 방향키
                (또는 <b style={{ color: '#a0d8f0' }}>A / D</b>) 로 커서 회전 ·
                <b style={{ color: '#a0d8f0' }}> Esc</b> 로 일시정지.
              </div>
              <div style={{ marginBottom: 10 }}>
                <span style={{ color: '#ffe080' }}>▸ 점수</span> — 벽을 통과하면 콤보↑, gap 가장자리에 근접 통과
                시 <b style={{ color: '#ffe080' }}>근접 통과</b> 보너스. 부딪히면 1초 무적 후 콤보 리셋.
              </div>
            </div>

            <div style={{
              fontFamily: FONT_DISPLAY, fontSize: fsize(13),
              fontWeight: 700, letterSpacing: 4,
              color: '#8ab0c8', textShadow: SHADOW_TEXT,
              marginTop: 6,
            }}>
              페이즈 (각 12초)
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {PHASE_GUIDE.map(p => (
                <div key={p.label} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  fontFamily: FONT_NUMERIC, fontSize: fsize(12),
                  color: '#c0d8e8', letterSpacing: 0.5,
                  textShadow: SHADOW_TEXT,
                }}>
                  <div style={{
                    minWidth: 92, fontWeight: 900, color: p.color, letterSpacing: 1,
                  }}>{p.label}</div>
                  <div style={{ color: '#8aa0b0' }}>{p.detail}</div>
                </div>
              ))}
            </div>

            <div style={{
              fontFamily: FONT_NUMERIC, fontSize: fsize(10),
              color: '#506878', letterSpacing: 1,
              textShadow: SHADOW_TEXT,
              textAlign: 'center', marginTop: 6,
            }}>
              화면 아무 곳을 클릭해 닫기
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
