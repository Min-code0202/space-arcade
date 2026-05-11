import type { DrawingTool } from "./DrawingCanvas";

interface Props {
  tool: DrawingTool;
  setTool: (t: DrawingTool) => void;
  thickness: number;
  setThickness: (n: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
}

/**
 * 도구바 — 연필/지우개 토글 + 굵기 슬라이더 + undo/redo + 전체 지우기.
 */
export function Toolbar({
  tool,
  setTool,
  thickness,
  setThickness,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClear,
}: Props) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        background: "rgba(255, 255, 255, 0.9)",
        backdropFilter: "blur(10px)",
        borderRadius: 999,
        padding: "10px 18px",
        border: "2px solid rgba(255, 107, 157, 0.15)",
        boxShadow: "0 4px 14px rgba(255, 107, 157, 0.12)",
      }}
    >
      <ToolToggle
        label="✏️"
        title="연필"
        active={tool === "pencil"}
        onClick={() => setTool("pencil")}
      />
      <ToolToggle
        label="🩹"
        title="지우개"
        active={tool === "eraser"}
        onClick={() => setTool("eraser")}
      />

      <div style={{ width: 1, height: 22, background: "#ffe4ec" }} />

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          color: "#2d3748",
          fontSize: 14,
        }}
      >
        <span>굵기</span>
        <input
          type="range"
          min={8}
          max={16}
          value={thickness}
          onChange={(e) => setThickness(Number(e.target.value))}
          style={{ width: 120, accentColor: "#ff6b9d" }}
        />
        <span
          style={{
            minWidth: 22,
            textAlign: "right",
            fontVariantNumeric: "tabular-nums",
            color: "#e84b83",
          }}
        >
          {thickness}
        </span>
      </div>

      <div style={{ width: 1, height: 22, background: "#ffe4ec" }} />

      <IconBtn label="↶" title="실행 취소" disabled={!canUndo} onClick={onUndo} />
      <IconBtn label="↷" title="다시 실행" disabled={!canRedo} onClick={onRedo} />

      <div style={{ width: 1, height: 22, background: "#ffe4ec" }} />

      <button
        type="button"
        onClick={onClear}
        style={{
          padding: "8px 18px",
          borderRadius: 999,
          fontSize: 14,
          border: "none",
          background: "linear-gradient(135deg, #ff8e8e, #ff6b6b)",
          color: "white",
          cursor: "pointer",
          fontFamily: "inherit",
          transition: "all 0.2s",
          boxShadow: "0 4px 12px rgba(255, 107, 107, 0.3)",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = "translateY(-2px)";
          e.currentTarget.style.boxShadow = "0 6px 16px rgba(255, 107, 107, 0.45)";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = "translateY(0)";
          e.currentTarget.style.boxShadow = "0 4px 12px rgba(255, 107, 107, 0.3)";
        }}
      >
        🗑️ 다시 그리기
      </button>
    </div>
  );
}

/** 연필/지우개 토글. 원형 + 이모지. active면 핑크 채움. */
function ToolToggle({
  label,
  title,
  active,
  onClick,
}: {
  label: string;
  title: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      style={{
        width: 38,
        height: 38,
        borderRadius: "50%",
        fontSize: 18,
        lineHeight: 1,
        border: "2px solid",
        borderColor: active ? "#ff6b9d" : "#ffc2d7",
        background: active ? "linear-gradient(135deg, #ff6b9d, #ff8db7)" : "white",
        color: active ? "white" : "#e84b83",
        cursor: "pointer",
        fontFamily: "inherit",
        transition: "all 0.15s",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 0,
        boxShadow: active ? "0 4px 12px rgba(255, 107, 157, 0.35)" : undefined,
      }}
      onMouseEnter={(e) => {
        if (active) return;
        e.currentTarget.style.background = "#fff5f7";
        e.currentTarget.style.transform = "translateY(-1px)";
      }}
      onMouseLeave={(e) => {
        if (active) return;
        e.currentTarget.style.background = "white";
        e.currentTarget.style.transform = "translateY(0)";
      }}
    >
      {label}
    </button>
  );
}

/** 보조 버튼 — undo/redo. 원형 + 큰 기호. 호버 시 title 툴팁. */
function IconBtn({
  label,
  title,
  disabled,
  onClick,
}: {
  label: string;
  title: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      style={{
        width: 38,
        height: 38,
        borderRadius: "50%",
        fontSize: 22,
        lineHeight: 1,
        border: "2px solid #ffc2d7",
        background: "white",
        color: disabled ? "#cbd5e0" : "#e84b83",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        fontFamily: "inherit",
        transition: "all 0.15s",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 0,
      }}
      onMouseEnter={(e) => {
        if (disabled) return;
        e.currentTarget.style.background = "#fff5f7";
        e.currentTarget.style.transform = "translateY(-1px)";
      }}
      onMouseLeave={(e) => {
        if (disabled) return;
        e.currentTarget.style.background = "white";
        e.currentTarget.style.transform = "translateY(0)";
      }}
    >
      {label}
    </button>
  );
}
