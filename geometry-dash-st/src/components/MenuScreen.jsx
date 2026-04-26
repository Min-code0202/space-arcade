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

// 피드백 #2·#5·#6: 페이즈 + 에셋 설명을 튜토리얼에 통합
const PHASE_GUIDE = [
  { label: 'Arcane',   color: '#c8a050', detail: '기본 점프 — 바닥 달리며 가시/블록/도끼 회피' },
  { label: 'Astral',   color: '#8ab8d4', detail: '비행 모드 — Space 로 상/하 방향 토글. 파이프 틈 통과' },
  { label: 'Reversal', color: '#a060e0', detail: '중력 반전 — 천장에 붙어 달리기. Space = 천장 기준 점프' },
  { label: 'Inferno',  color: '#aa2010', detail: '극한 구간 — 연속 가시/용암/파이어볼. 타이밍 초정밀' },
];

const ASSET_GUIDE = [
  { icon: '🔺', label: '스파이크',   desc: '가시 — 밟으면 즉사. 점프로 회피' },
  { icon: '▣',  label: '블록',       desc: '위에 올라 설 수 있음. 정면 충돌은 실패' },
  { icon: '🔥', label: '파이어볼',   desc: '⚠ 장애물 — 붉은 점선 링 = 위험 (먹는 아이템 아님)' },
  { icon: '🟣', label: '아스트랄 오브', desc: '⚠ FLIGHT 전용 장애물 — 보라 글로우 + 붉은 경고 링' },
  { icon: '🪙', label: '코인',       desc: '✓ 수집 — 노란 부드러운 글로우. 콤보/점수 UP' },
  { icon: '⛩',  label: '게이트',     desc: '통과 시 다음 페이즈로 전환 (자동)' },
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
    setSeedInput(String(Math.floor(Math.random() * 1_000_000) + 1));
  };

  return (
    <div style={{
      position: 'absolute', inset: 0,
      zIndex: 100,
      containerType: 'size',
      backgroundImage: "url('/assets/menu_bg.jpg')",
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      animation: 'hudFadeIn 0.45s linear forwards',
    }}>
      <div style={{
        position: 'absolute', inset: 0,
        background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 20%, rgba(8,4,2,0.72) 100%)',
      }} />

      <div style={{
        position: 'relative',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        gap: '2cqh',
        marginTop: '-6cqh',
      }}>
        <div style={{
          fontFamily: FONT_DISPLAY, fontSize: fsize(14),
          letterSpacing: 10, color: '#c8a050',
          textTransform: 'uppercase', textShadow: SHADOW_OUTLINE,
        }}>
          ✦  Geometry Dash  ✦
        </div>

        <div style={{
          fontFamily: FONT_DISPLAY, fontSize: fsize(72),
          fontWeight: 900, letterSpacing: 14,
          color: '#ffe080', textTransform: 'uppercase',
          textShadow: SHADOW_OUTLINE, lineHeight: 1,
        }}>
          Arcane Dash
        </div>

        <div style={{
          fontFamily: FONT_NUMERIC, fontSize: fsize(13),
          color: '#b08848', letterSpacing: 3, marginTop: '1cqh',
          textShadow: SHADOW_TEXT,
        }}>
          Arcane → Astral → Reversal → Inferno
        </div>

        {/* seed 입력 + 랜덤 */}
        <div style={{ marginTop: '2cqh', display: 'flex', alignItems: 'center', gap: 10 }}>
          <label style={{
            fontFamily: FONT_DISPLAY, fontSize: fsize(11),
            color: '#a08040', letterSpacing: 2,
            textShadow: SHADOW_TEXT,
          }}>
            시드
          </label>
          <input
            type="text" inputMode="numeric" pattern="\d*"
            value={seedInput}
            onChange={(e) => setSeedInput(e.target.value.replace(/\D/g, '').slice(0, 7))}
            onKeyDown={(e) => { if (e.key === 'Enter' && valid) handlePlay(); }}
            style={{
              background: 'rgba(20,12,4,0.92)',
              color: valid ? '#ffe080' : '#ff6040',
              fontFamily: FONT_NUMERIC, fontSize: fsize(16),
              letterSpacing: 2, padding: '6px 12px',
              width: 120, textAlign: 'center',
              border: 'none', outline: 'none',
              textShadow: SHADOW_TEXT,
              ...pixelBorder(valid ? '#8a6a28' : '#ff6040', 2),
            }}
          />
          <button onClick={randomize} style={{
            background: 'rgba(20,12,4,0.92)', color: '#c8a050',
            padding: '6px 12px',
            fontFamily: FONT_DISPLAY, fontSize: fsize(11),
            letterSpacing: 2, border: 'none', cursor: 'pointer',
            textShadow: SHADOW_TEXT,
            ...pixelBorder('#8a6a28', 2),
          }}>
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
              background: hover && valid ? 'rgba(40,24,8,0.95)' : 'rgba(20,12,4,0.92)',
              color: valid ? '#ffe080' : '#785830',
              padding: `${hover && valid ? 13 : 12}px ${hover && valid ? 44 : 40}px`,
              fontFamily: FONT_DISPLAY, fontSize: fsize(24),
              fontWeight: 900, letterSpacing: 8,
              textTransform: 'uppercase', border: 'none',
              cursor: valid ? 'pointer' : 'not-allowed', textShadow: SHADOW_OUTLINE,
              transition: 'all 0.12s ease-out',
              transform: hover && valid ? 'scale(1.04)' : 'scale(1)',
              ...pixelBorder(valid ? '#ffe080' : '#785830', 3),
            }}
          >
            ▸ Play
          </button>

          <button
            onClick={() => setShowHelp(v => !v)}
            style={{
              background: 'rgba(20,12,4,0.92)',
              color: showHelp ? '#ffe080' : '#c8a050',
              padding: '10px 22px',
              fontFamily: FONT_DISPLAY, fontSize: fsize(14),
              fontWeight: 700, letterSpacing: 4,
              border: 'none', cursor: 'pointer', textShadow: SHADOW_TEXT,
              ...pixelBorder(showHelp ? '#ffe080' : '#8a6a28', 2),
            }}
          >
            ? 플레이 방법
          </button>
        </div>

        <div style={{
          fontFamily: FONT_NUMERIC, fontSize: fsize(11),
          color: '#785830', letterSpacing: 2, marginTop: '1cqh',
          textShadow: SHADOW_TEXT,
        }}>
          Space / ↑ — 점프   |   Esc — 일시정지
        </div>
      </div>

      {/* 플레이 방법 모달 — 피드백 #2 */}
      {showHelp && (
        <div
          onClick={() => setShowHelp(false)}
          style={{
            position: 'absolute', inset: 0,
            background: 'rgba(2,2,4,0.82)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 200, cursor: 'pointer',
            animation: 'hudFadeIn 0.2s linear forwards',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: 'rgba(14,8,2,0.96)',
              padding: '26px 38px', maxWidth: 680,
              display: 'flex', flexDirection: 'column', gap: 12,
              cursor: 'default',
              ...pixelBorder('#ffe080', 3),
            }}
          >
            <div style={{
              fontFamily: FONT_DISPLAY, fontSize: fsize(22),
              fontWeight: 900, letterSpacing: 6,
              color: '#ffe080', textShadow: SHADOW_OUTLINE,
              textAlign: 'center',
            }}>
              플레이 방법
            </div>

            <div style={{
              fontFamily: FONT_NUMERIC, fontSize: fsize(13),
              color: '#e8d8b0', lineHeight: 1.6, letterSpacing: 0.5,
              textShadow: SHADOW_TEXT,
            }}>
              <div style={{ marginBottom: 8 }}>
                <span style={{ color: '#ffe080' }}>▸ 목표</span> — 60초 동안 4개 페이즈를 돌아
                <span style={{ color: '#ffe080' }}> GOAL </span>까지 도달. 장애물에 닿으면 1초 무적 후 콤보 리셋.
              </div>
              <div style={{ marginBottom: 8 }}>
                <span style={{ color: '#ffe080' }}>▸ 조작</span> — <b style={{ color: '#ffcc40' }}>Space</b> 또는
                <b style={{ color: '#ffcc40' }}> ↑</b> 키로 점프 (키보드 전용).
                Astral(비행) 페이즈에서는 같은 키가 상/하 방향 토글로 바뀝니다.
              </div>
            </div>

            <div style={{
              fontFamily: FONT_DISPLAY, fontSize: fsize(13),
              fontWeight: 700, letterSpacing: 4,
              color: '#c8a050', textShadow: SHADOW_TEXT,
              marginTop: 4,
            }}>
              에셋 구분
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {ASSET_GUIDE.map(a => (
                <div key={a.label} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  fontFamily: FONT_NUMERIC, fontSize: fsize(12),
                  color: '#d8c090', letterSpacing: 0.5,
                  textShadow: SHADOW_TEXT,
                }}>
                  <span style={{ minWidth: 22, fontSize: fsize(14), textAlign: 'center' }}>{a.icon}</span>
                  <span style={{ minWidth: 70, fontWeight: 900, color: '#ffe080' }}>{a.label}</span>
                  <span style={{ color: '#a89070' }}>{a.desc}</span>
                </div>
              ))}
            </div>

            <div style={{
              fontFamily: FONT_DISPLAY, fontSize: fsize(13),
              fontWeight: 700, letterSpacing: 4,
              color: '#c8a050', textShadow: SHADOW_TEXT,
              marginTop: 4,
            }}>
              페이즈
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {PHASE_GUIDE.map(p => (
                <div key={p.label} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  fontFamily: FONT_NUMERIC, fontSize: fsize(12),
                  color: '#d8c090', letterSpacing: 0.5,
                  textShadow: SHADOW_TEXT,
                }}>
                  <div style={{ minWidth: 84, fontWeight: 900, color: p.color, letterSpacing: 1 }}>
                    {p.label}
                  </div>
                  <div style={{ color: '#a89070' }}>{p.detail}</div>
                </div>
              ))}
            </div>

            <div style={{
              fontFamily: FONT_NUMERIC, fontSize: fsize(10),
              color: '#785830', letterSpacing: 1,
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
