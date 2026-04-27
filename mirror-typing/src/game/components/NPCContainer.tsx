import { NPCSprite } from "./NPCSprite";
import { NPCTooltip } from "./NPCTooltip";
import type { NPCReaction } from "../types";

type NPCContainerProps = {
  visible: boolean;
  mode: "main" | "hint";
  title?: string;
  message: string;
  reaction?: NPCReaction;
  speaking?: boolean;
  dimSpeech?: boolean;
  cycleKey?: number;
  buttonLabel?: string;
  onConfirm?: () => void;
};

export function NPCContainer({
  visible,
  mode,
  title,
  message,
  reaction = "idle",
  speaking = false,
  dimSpeech = false,
  cycleKey = 0,
  buttonLabel,
  onConfirm
}: NPCContainerProps) {
  if (mode === "main") {
    if (!visible) return null;
    return (
      <section className="npc-main-layer" onClick={onConfirm}>
        <div className="npc-main-dim" />
        <div className="npc-main-card" onClick={(event) => event.stopPropagation()}>
          <NPCSprite size="large" reaction="idle" />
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
    <section className={dimSpeech ? "npc-hint-layer npc-hint-layer-dim" : "npc-hint-layer"}>
      <div className="butler-arch">
        <div className="butler-arch-back" />
        <div className="butler-arch-viewport">
          <div className={speaking ? "npc-hint-avatar npc-hint-avatar-speaking" : "npc-hint-avatar"}>
            <NPCSprite size="small" reaction={reaction} />
          </div>
        </div>
        <div className="butler-arch-front" />
      </div>
      {visible && message ? <NPCTooltip key={cycleKey} mode="hint" message={message} /> : null}
    </section>
  );
}
