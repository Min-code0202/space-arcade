export default function NicknameBadge({
  nickname,
}: {
  nickname: string | null | undefined;
}) {
  if (!nickname) return null;
  return (
    <div className="flex items-center gap-2 px-5 py-1.5 rounded-full border border-purple-400/40 bg-linear-to-br from-purple-500/20 to-purple-700/10 shadow-[0_0_12px_rgba(168,85,247,0.25)] backdrop-blur-sm">
      <span className="text-purple-100 text-sm font-semibold tracking-wider [text-shadow:0_0_8px_rgba(168,85,247,0.45)]">
        {nickname}
      </span>
    </div>
  );
}
