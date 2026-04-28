import type { NPCReaction } from "../types";

type NPCSpriteProps = {
  size: "large" | "small";
  reaction?: NPCReaction;
};

export function NPCSprite({ size, reaction = "idle" }: NPCSpriteProps) {
  const sizeClass = size === "large" ? "npc-sprite npc-sprite-large" : "npc-sprite npc-sprite-small";
  const reactionClass = reaction === "idle" ? "" : `npc-sprite-${reaction}`;
  return <img src="/assets/mirror-typing/img/bat.gif" alt="Bernard" className={`${sizeClass} ${reactionClass}`.trim()} />;
}
