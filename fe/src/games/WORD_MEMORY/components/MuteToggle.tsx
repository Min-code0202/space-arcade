interface MuteToggleProps {
  isMuted: boolean;
  onToggle: () => void;
}

/**
 * 음소거 토글 버튼.
 *
 * HUD 우측 상단에 배치. 게임 진행 중 언제든 끄고 켤 수 있어야 함.
 *
 * [접근성]
 *   - aria-label로 스크린리더 지원
 *   - aria-pressed로 토글 상태 명시
 *   - keyboard focus 가능 (button 기본 동작)
 *
 * [SVG 아이콘 직접 인라인]
 *   외부 라이브러리(lucide 등) 의존 없이 단독 동작. 게임 모듈 번들 크기 절감.
 */
export function MuteToggle({ isMuted, onToggle }: MuteToggleProps) {
  return (
    <button
      type="button"
      className="wm-mute-toggle"
      onClick={onToggle}
      aria-label={isMuted ? '소리 켜기' : '소리 끄기'}
      aria-pressed={isMuted}
      title={isMuted ? '소리 켜기' : '소리 끄기'}
    >
      {isMuted ? <MutedIcon /> : <UnmutedIcon />}
    </button>
  );
}

function UnmutedIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
}

function MutedIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <line x1="22" y1="9" x2="16" y2="15" />
      <line x1="16" y1="9" x2="22" y2="15" />
    </svg>
  );
}