type NPCSpriteProps = {
  size: "large" | "small";
};

export function NPCSprite({ size }: NPCSpriteProps) {
  const className = size === "large" ? "npc-sprite npc-sprite-large" : "npc-sprite npc-sprite-small";
  return <img src="/img/bat.gif" alt="베르나르" className={className} />;
}
