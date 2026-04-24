import { PlumBlossomSlashModule } from "./features/plumBlossomSlash";

function resolveQueryParam(key: string) {
  if (typeof window === "undefined") {
    return null;
  }
  return new URLSearchParams(window.location.search).get(key);
}

function resolvePlayerName() {
  return (
    resolveQueryParam("nickname") ??
    `수련자#${Math.floor(Math.random() * 9000) + 1000}`
  );
}

function resolveRoomId() {
  return resolveQueryParam("roomId") ?? "lobby";
}

function App() {
  const playerName = resolvePlayerName();
  const roomId = resolveRoomId();

  return (
    <main className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,rgba(255,171,206,0.22),transparent_32%),linear-gradient(180deg,#140d15_0%,#26121c_42%,#120d16_100%)] px-3 py-4 text-rose-50 sm:px-4 lg:px-7">
      <PlumBlossomSlashModule playerName={playerName} roomId={roomId} />
    </main>
  );
}

export default App;
