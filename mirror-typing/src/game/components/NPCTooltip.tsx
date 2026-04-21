type NPCTooltipProps = {
  message: string;
  mode: "main" | "hint";
};

export function NPCTooltip({ message, mode }: NPCTooltipProps) {
  return <div className={mode === "main" ? "npc-tooltip npc-tooltip-main" : "npc-tooltip npc-tooltip-hint"}>{message}</div>;
}
