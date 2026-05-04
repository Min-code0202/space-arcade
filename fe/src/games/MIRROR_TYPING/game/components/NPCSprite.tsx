import type { NPCReaction } from "../types";
import { MIRROR_TYPING_ASSETS } from "../../assets";

const batGifUrl = MIRROR_TYPING_ASSETS.bat;

type NPCSpriteProps = {
  size: "large" | "small";
  reaction?: NPCReaction;
};

export function NPCSprite({ size, reaction = "idle" }: NPCSpriteProps) {
  const sizeClass = size === "large" ? "npc-sprite npc-sprite-large" : "npc-sprite npc-sprite-small";
  const reactionClass = reaction === "idle" ? "" : `npc-sprite-${reaction}`;
  return <img src={batGifUrl} alt="Bernard" className={`${sizeClass} ${reactionClass}`.trim()} />;
}
