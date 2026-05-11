interface Props {
  muted: boolean;
  onToggle: () => void;
}

/**
 * BGM 음소거 토글. 우상단 absolute. 딸기우유 톤.
 * useBgm의 muted/toggleMute와 wiring.
 */
export function MuteToggle({ muted, onToggle }: Props) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={muted ? "음소거 해제" : "음소거"}
      aria-label={muted ? "음소거 해제" : "음소거"}
      style={{
        position: "absolute",
        top: 16,
        right: 16,
        // 결과(20)·최종(30) 오버레이보다 위에서 노출돼서 BGM 항상 토글 가능.
        zIndex: 50,
        width: 40,
        height: 40,
        borderRadius: "50%",
        background: muted ? "white" : "linear-gradient(135deg, #ff6b9d, #ff8db7)",
        border: "2px solid #ffc2d7",
        color: muted ? "#a0aec0" : "white",
        fontSize: 18,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 0,
        boxShadow: muted
          ? "0 2px 8px rgba(0, 0, 0, 0.08)"
          : "0 4px 12px rgba(255, 107, 157, 0.35)",
        transition: "all 0.2s",
        fontFamily: "inherit",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = "scale(1.08)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "scale(1)";
      }}
    >
      {muted ? "🔇" : "🔊"}
    </button>
  );
}
