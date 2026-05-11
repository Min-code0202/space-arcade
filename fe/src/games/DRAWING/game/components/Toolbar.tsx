import type { Tool } from "../types";

interface Props {
  tool: Tool;
  setTool: (t: Tool) => void;
  thickness: number;
  setThickness: (n: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
}

const TOOL_BUTTONS: Array<{ tool: Tool; label: string }> = [
  { tool: "pencil", label: "✏️ 연필" },
  { tool: "eraser", label: "🩹 지우개" },
  { tool: "rect", label: "⬛ 네모" },
  { tool: "circle", label: "⭕ 원" },
  { tool: "triangle", label: "🔺 세모" },
];

export function Toolbar({
  tool, setTool, thickness, setThickness,
  canUndo, canRedo, onUndo, onRedo, onClear,
}: Props) {
  return (
    <div
      style={{
        position: "absolute",
        bottom: 16,
        left: 16,
        right: 16,
        display: "flex",
        flexWrap: "wrap",
        gap: 8,
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(15,23,42,0.75)",
        backdropFilter: "blur(8px)",
        borderRadius: 12,
        padding: "10px 16px",
        zIndex: 10,
      }}
    >
      {TOOL_BUTTONS.map((t) => (
        <ToolButton key={t.tool} active={tool === t.tool} onClick={() => setTool(t.tool)}>
          {t.label}
        </ToolButton>
      ))}

      <div style={{ width: 1, height: 24, background: "rgba(255,255,255,0.15)" }} />

      <ToolButton onClick={onUndo} disabled={!canUndo}>↶ Undo</ToolButton>
      <ToolButton onClick={onRedo} disabled={!canRedo}>↷ Redo</ToolButton>
      <ToolButton onClick={onClear} danger>🗑️ 전체</ToolButton>

      <div style={{ width: 1, height: 24, background: "rgba(255,255,255,0.15)" }} />

      <div style={{ display: "flex", alignItems: "center", gap: 8, color: "rgba(255,255,255,0.8)", fontSize: 12 }}>
        <span>굵기</span>
        <input
          type="range"
          min={8}
          max={16}
          value={thickness}
          onChange={(e) => setThickness(Number(e.target.value))}
          style={{ width: 120, accentColor: "#a78bfa" }}
        />
        <span
          style={{
            fontVariantNumeric: "tabular-nums",
            fontWeight: 600,
            color: "white",
            minWidth: 18,
            textAlign: "right",
          }}
        >
          {thickness}
        </span>
      </div>
    </div>
  );
}

function ToolButton({
  children,
  active,
  disabled,
  danger,
  onClick,
}: {
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: "8px 14px",
        borderRadius: 8,
        fontSize: 13,
        fontWeight: 600,
        border: "1px solid",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.4 : 1,
        transition: "all 0.15s",
        background: active
          ? "rgba(168,85,247,0.85)"
          : danger
            ? "rgba(244,63,94,0.15)"
            : "rgba(255,255,255,0.05)",
        borderColor: active
          ? "rgba(168,85,247,0.9)"
          : danger
            ? "rgba(244,63,94,0.5)"
            : "rgba(255,255,255,0.18)",
        color: active ? "white" : danger ? "#fda4af" : "rgba(255,255,255,0.85)",
      }}
    >
      {children}
    </button>
  );
}
