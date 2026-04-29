import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import SpaceBackground from '../components/SpaceBackground'
import GameCountStepper from '../components/GameCountStepper'
import NicknameBadge from '../components/NicknameBadge'
import { useUserStore } from '../store/userStore'
import { useRoomStore } from '../store/roomStore'
import { listRooms, createRoom, type RoomSummary } from '../lib/api/rooms'
import { listGames } from '../lib/api/games'
import { validateName } from '../utils/inputValidation'

const STATUS_LABEL: Record<RoomSummary["status"], string> = {
  WAITING: "대기중",
  PLAYING: "진행중",
  FINISHED: "종료",
};

const STATUS_COLOR: Record<RoomSummary["status"], string> = {
  WAITING: "text-green-400",
  PLAYING: "text-yellow-400",
  FINISHED: "text-gray-500",
};

// 페이지네이션 동작 확인용 mock — DEV에서만 listRooms 결과에 합쳐 표시.
const DUMMY_ROOMS: RoomSummary[] = Array.from({ length: 25 }, (_, i) => ({
  roomId: `dummy-${i}`,
  title: `테스트 방 20자인가 테스트방 20자인가 테스트방 20자인가 #${i + 1}`,
  gameCount: 3 + (i % 5),
  estimatedSeconds: 60,
  status: i % 7 === 0 ? "PLAYING" : "WAITING",
  participantCount: 10 + i,
}));

export default function RoomListPage() {
  const navigate = useNavigate();
  const nickname = useUserStore((s) => s.nickname);
  const setRoom = useRoomStore((s) => s.setRoom);
  const setIsHost = useRoomStore((s) => s.setIsHost);

  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [totalGameCount, setTotalGameCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createGameCount, setCreateGameCount] = useState(3);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [refreshCooldown, setRefreshCooldown] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);

  const fetchRooms = async () => {
    setLoading(true);
    try {
      const real = await listRooms();
      setRooms(import.meta.env.DEV ? [...real, ...DUMMY_ROOMS] : real);
    } catch {
      setRooms(import.meta.env.DEV ? DUMMY_ROOMS : []);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = () => {
    if (refreshCooldown) return;
    setRefreshCooldown(true);
    fetchRooms();
    window.setTimeout(() => setRefreshCooldown(false), 3000);
  };

  const fetchGames = async () => {
    try {
      const games = await listGames();
      setTotalGameCount(games.length);
    } catch {
      setTotalGameCount(0);
    }
  };

  useEffect(() => {
    fetchRooms();
    fetchGames();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    const result = validateName(createTitle)
    if (!result.valid) {
      setCreateError(result.message)
      return
    }
    setCreating(true)
    setCreateError(null)
    try {
      const { roomId } = await createRoom(createTitle.trim(), createGameCount);
      setRoom(roomId, createTitle.trim(), createGameCount);
      setIsHost(true);
      navigate(`/rooms/${roomId}`);
    } catch {
      // DEV: 백엔드 호출 실패 시 가짜 방 ID로 진입 (로컬 테스트 전용, 운영 빌드에선 dead-code 제거)
      if (import.meta.env.DEV) {
        const fakeRoomId = `dev-${Date.now()}`;
        setRoom(fakeRoomId, createTitle.trim(), createGameCount);
        setIsHost(true);
        navigate(`/rooms/${fakeRoomId}`);
        return;
      }
      setCreateError("방 생성에 실패했습니다.");
    } finally {
      setCreating(false);
    }
  };

  const handleEnter = (room: RoomSummary) => {
    if (room.status !== "WAITING") return;
    setRoom(room.roomId, room.title, room.gameCount);
    navigate(`/rooms/${room.roomId}`);
  };

  const STATUS_ORDER: Record<RoomSummary["status"], number> = {
    WAITING: 0,
    PLAYING: 1,
    FINISHED: 2,
  };
  const visibleRooms = rooms
    .filter((r) => r.status !== "FINISHED")
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);

  // 페이지네이션
  const ROOMS_PER_PAGE = 20;
  const totalPages = Math.max(
    1,
    Math.ceil(visibleRooms.length / ROOMS_PER_PAGE),
  );
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  if (safePageIndex !== pageIndex) {
    queueMicrotask(() => setPageIndex(safePageIndex));
  }
  const pagedRooms = visibleRooms.slice(
    safePageIndex * ROOMS_PER_PAGE,
    (safePageIndex + 1) * ROOMS_PER_PAGE,
  );
  const goPrev = () => setPageIndex((p) => Math.max(0, p - 1));
  const goNext = () => setPageIndex((p) => Math.min(totalPages - 1, p + 1));

  return (
    <div className="relative flex flex-col min-h-screen text-white">
      <SpaceBackground />

      <header className="relative z-10 flex items-center justify-between px-8 py-4 border-b border-white/10 bg-black/30 backdrop-blur-sm">
        <h1 className="text-2xl font-bold tracking-widest text-purple-300">
          우주오락실
        </h1>
        <div className="flex items-center gap-4">
          <NicknameBadge nickname={nickname} />
          <button
            onClick={() => {
              setShowCreate(true);
              setCreateTitle("");
              setCreateError(null);
            }}
            className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 font-semibold transition text-sm"
          >
            정거장 만들기
          </button>
          <button
            onClick={handleRefresh}
            disabled={refreshCooldown}
            className="relative px-4 py-2.5 rounded-xl border border-white/20 hover:border-white/40 text-white/60 hover:text-white transition text-sm disabled:cursor-not-allowed disabled:hover:border-white/20 disabled:hover:text-white/60"
          >
            {/* 쿨다운 동안 버튼 외곽선이 시계 방향으로 점점 비워지는 타이머 효과 */}
            {refreshCooldown && <RefreshBorderTimer durationSec={3} />}
            새로고침
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col px-8 py-8 min-h-0">
        {loading ? (
          <div className="flex items-center justify-center h-64 text-white/40">
            불러오는 중...
          </div>
        ) : visibleRooms.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 gap-4">
            <p className="text-white/40 text-lg">아직 정거장이 없습니다.</p>
            <button
              onClick={() => {
                setShowCreate(true);
                setCreateTitle("");
              }}
              className="px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 font-semibold transition"
            >
              첫 번째 정거장 만들기
            </button>
          </div>
        ) : (
          <>
            {/* 카드 그리드는 flex-1로 영역 차지, 페이지네이션은 mt-auto로 main 아래에 고정 */}
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 content-start">
              {pagedRooms.map((room) => (
                <motion.div
                  key={room.roomId}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={room.status === "WAITING" ? { scale: 1.02 } : {}}
                  onClick={() => handleEnter(room)}
                  className={[
                    "relative flex flex-col gap-3 p-5 rounded-2xl border bg-black/40 backdrop-blur-sm overflow-hidden transition-all",
                    room.status === "WAITING"
                      ? "border-white/20 cursor-pointer hover:border-cyan-300/70 hover:shadow-[0_0_22px_rgba(103,232,249,0.4)]"
                      : "border-white/10 opacity-50 cursor-not-allowed",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-base leading-snug line-clamp-2 text-white tracking-wide [text-shadow:0_0_10px_rgba(168,85,247,0.45),0_0_3px_rgba(0,0,0,0.6)]">
                      {room.title}
                    </p>
                    <span className="flex items-center gap-1.5 shrink-0 mt-0.5">
                      <motion.span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          room.status === "WAITING"
                            ? "bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]"
                            : "bg-yellow-300 shadow-[0_0_8px_rgba(253,224,71,0.9)]"
                        }`}
                        animate={{ opacity: [1, 0.3, 1] }}
                        transition={{ duration: 1.4, repeat: Infinity }}
                      />
                      <span
                        className={`text-[0.65rem] font-bold tracking-[0.2em] uppercase ${STATUS_COLOR[room.status]}`}
                      >
                        {STATUS_LABEL[room.status]}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-purple-200/75 tracking-wider">
                    <span className="flex items-center gap-1 text-cyan-300/80">
                      ▸{" "}
                      <span className="text-purple-100 font-semibold">
                        {room.gameCount}
                      </span>{" "}
                      차원
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="text-purple-100 font-semibold">
                        {room.participantCount}
                      </span>
                      <span className="text-purple-300/50">/ 100</span>
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>

            {totalPages > 1 && (
              <div className="mt-auto pt-8 flex items-center justify-center gap-4 text-sm">
                <button
                  onClick={goPrev}
                  disabled={safePageIndex === 0}
                  aria-label="이전 페이지"
                  className="w-11 h-11 flex items-center justify-center rounded-xl border-2 border-purple-400/40 bg-linear-to-br from-purple-500/15 to-purple-700/5 text-purple-200 hover:border-purple-300/70 hover:text-white hover:bg-purple-500/25 hover:shadow-[0_0_16px_rgba(168,85,247,0.45)] transition disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:border-purple-400/40 disabled:hover:text-purple-200 disabled:hover:bg-transparent disabled:hover:shadow-none"
                >
                  ←
                </button>
                <span className="px-4 py-2 rounded-full border border-cyan-300/30 bg-purple-900/30 text-purple-100 tabular-nums tracking-[0.2em] backdrop-blur-sm shadow-[0_0_12px_rgba(168,85,247,0.2)]">
                  <span className="text-cyan-300 font-bold [text-shadow:0_0_8px_rgba(103,232,249,0.5)]">
                    {String(safePageIndex + 1).padStart(2, "0")}
                  </span>
                  <span className="text-purple-300/50 mx-1">/</span>
                  <span className="text-purple-200/80">
                    {String(totalPages).padStart(2, "0")}
                  </span>
                </span>
                <button
                  onClick={goNext}
                  disabled={safePageIndex >= totalPages - 1}
                  aria-label="다음 페이지"
                  className="w-11 h-11 flex items-center justify-center rounded-xl border-2 border-purple-400/40 bg-linear-to-br from-purple-500/15 to-purple-700/5 text-purple-200 hover:border-purple-300/70 hover:text-white hover:bg-purple-500/25 hover:shadow-[0_0_16px_rgba(168,85,247,0.45)] transition disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:border-purple-400/40 disabled:hover:text-purple-200 disabled:hover:bg-transparent disabled:hover:shadow-none"
                >
                  →
                </button>
              </div>
            )}
          </>
        )}
      </main>

      <AnimatePresence>
        {showCreate && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowCreate(false);
            }}
          >
            <motion.div
              className="w-full max-w-sm mx-4 bg-[#120820] border border-white/20 rounded-2xl p-8"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: "spring", damping: 20, stiffness: 300 }}
            >
              <h2 className="text-xl font-bold mb-6 text-purple-300">
                정거장 만들기
              </h2>
              <form onSubmit={handleCreate} className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <label className="text-sm text-white/60">정거장 이름</label>
                  <input
                    type="text"
                    value={createTitle}
                    onChange={(e) => setCreateTitle(e.target.value)}
                    placeholder="정거장 이름을 입력하세요"
                    maxLength={30}
                    autoFocus
                    className="px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-white/40 outline-none focus:border-purple-400 transition"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-sm text-white/60">차원 수</label>
                  {totalGameCount > 0 ? (
                    <GameCountStepper
                      value={createGameCount}
                      onChange={setCreateGameCount}
                      min={1}
                      max={totalGameCount}
                    />
                  ) : (
                    <div className="text-white/40 text-sm py-2 text-center">
                      차원 정보를 불러오는 중...
                    </div>
                  )}
                </div>
                {createError && (
                  <p className="text-red-400 text-sm">{createError}</p>
                )}
                <div className="flex gap-3 mt-2">
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    className="flex-1 py-3 rounded-xl border border-white/20 text-white/60 hover:text-white transition"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={creating || !createTitle.trim()}
                    className="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 font-bold transition"
                  >
                    {creating ? "생성 중..." : "만들기"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// 버튼 외곽선이 시계 방향으로 비워지며 남은 쿨다운을 시각화.
// SVG가 부모(button) 사이즈를 width/height 100%로 직접 차지 → 측정 race 없음.
// pathLength=1로 박스 둘레를 정규화해 strokeDashoffset 0→1로 한 바퀴 비워짐.
function RefreshBorderTimer({ durationSec }: { durationSec: number }) {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setOffset(1));
    return () => window.cancelAnimationFrame(id);
  }, []);

  return (
    <svg
      className="absolute inset-0 pointer-events-none w-full h-full overflow-visible"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {/*
        SVG는 button padding-box(border 안쪽) 영역에 그려지므로 button border 위에
        stroke를 정확히 겹치려면 rect를 SVG 외부 1px까지 확장(=border-box 전체)해야 한다.
        x="-1" + width="calc(100% + 2px)"로 button border 가운데에 stroke center가 위치.
      */}
      <rect
        x="-1"
        y="-1"
        width="calc(100% + 2px)"
        height="calc(100% + 2px)"
        rx="12"
        ry="12"
        fill="none"
        stroke="#d8b4fe"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={offset}
        style={{
          transition: `stroke-dashoffset ${durationSec}s linear`,
          filter: "drop-shadow(0 0 6px rgba(216,180,254,0.85))",
        }}
      />
    </svg>
  );
}
