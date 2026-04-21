import { NPCSprite } from "./NPCSprite";
import { NPCTooltip } from "./NPCTooltip";

type NPCContainerProps = {
  visible: boolean;
  mode: "main" | "hint";
  title?: string;
  message: string;
  buttonLabel?: string;
  onConfirm?: () => void;
};

export function NPCContainer({ visible, mode, title, message, buttonLabel, onConfirm }: NPCContainerProps) {
  if (!visible) return null;

  if (mode === "main") {
    return (
      <section className="npc-main-layer" onClick={onConfirm}>
        <div className="npc-main-dim" />
        <div className="npc-main-card" onClick={(event) => event.stopPropagation()}>
          <NPCSprite size="large" />
          <div className="npc-main-content">
            {title ? <p className="npc-main-title">{title}</p> : null}
            <NPCTooltip mode="main" message={message} />
            {buttonLabel && onConfirm ? (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onConfirm();
                }}
                className="npc-main-button"
              >
                {buttonLabel}
              </button>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="npc-hint-layer">
      <NPCSprite size="small" />
      <NPCTooltip mode="hint" message={message} />
    </section>
  );
}
