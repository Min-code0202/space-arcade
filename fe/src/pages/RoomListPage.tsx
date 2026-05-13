import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import SpaceBackground from "../components/SpaceBackground";
import GameCountStepper from "../components/GameCountStepper";
import NicknameBadge from "../components/NicknameBadge";
import ChangeNicknameButton from "../components/ChangeNicknameButton";
import DimensionLoader from "../components/DimensionLoader";
import { useUserStore } from "../store/userStore";
import { useRoomStore } from "../store/roomStore";
import { listRooms, createRoom, joinRoom, type RoomSummary, type RoomVisibility } from "../lib/api/rooms";
import { validateName } from "../utils/inputValidation";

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
const MAX_ROOM_TITLE_LENGTH = 25;
/** 시연용 [DEMO:...] 접두어는 제목 길이 검증에서 제외. 패턴은 BE의 DEMO_GAMES_PATTERN과 동일. */
const DEMO_PREFIX_RE = /^\s*\[DEMO:[^\]]+\]/i;
/** 실제 입력 가능 max — DEMO 접두어 + 한국 게임 이름 여유 + 실제 제목 25자. 100 ≈ 게임 3개 조합도 여유. */
const INPUT_MAX_LENGTH = 100;

function getEffectiveTitleLength(title: string): number {
  const m = title.match(DEMO_PREFIX_RE);
  const remainder = m ? title.slice(m[0].length).trim() : title.trim();
  return remainder.length;
}

/** [DEMO:GAME1,GAME2,...] 접두어가 있으면 그 안의 게임 개수, 없으면 null. 빈 토큰은 제외. */
function getDemoGameCount(title: string): number | null {
  const m = title.match(/^\s*\[DEMO:([^\]]+)\]/i);
  if (!m) return null;
  const count = m[1]
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0).length;
  return count;
}
const MAX_GAMES_PER_ROOM = 10;

const DUMMY_ROOMS: RoomSummary[] = Array.from({ length: 25 }, (_, i) => ({
  roomId: `dummy-${i}`,
  title: `테스트 방 20자인가 테스트방 20자인가 테스트방 20자인가 #${i + 1}`,
  gameCount: 3 + (i % 5),
  estimatedSeconds: 60,
  status: i % 7 === 0 ? "PLAYING" : "WAITING",
  visibility: (i % 4 === 0 ? "PRIVATE" : "PUBLIC") as RoomVisibility,
  participantCount: 10 + i,
}));

export default function RoomListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const nickname = useUserStore((s) => s.nickname);
  const setRoom = useRoomStore((s) => s.setRoom);
  const setIsHost = useRoomStore((s) => s.setIsHost);

  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createGameCount, setCreateGameCount] = useState(3);
  const [secretRoom, setSecretRoom] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  /** 목록에서 비공개 방 입장 시 */
  const [guestJoinRoom, setGuestJoinRoom] = useState<RoomSummary | null>(null);
  const [guestJoinPin, setGuestJoinPin] = useState("");
  const [guestJoinSubmitting, setGuestJoinSubmitting] = useState(false);
  const [guestJoinError, setGuestJoinError] = useState<string | null>(null);
  /** 링크로 비공개 입장 시 한 번만 목록 위 모달을 연다 */
  const privateLinkHandledRef = useRef(false);
  /** 헤더「초대 코드로 입장」— 목록의 비공개 대기 방에 코드 매칭 */
  const [codeJoinOpen, setCodeJoinOpen] = useState(false);
  const [codeJoinPin, setCodeJoinPin] = useState("");
  const [codeJoinError, setCodeJoinError] = useState<string | null>(null);
  const [codeJoinSubmitting, setCodeJoinSubmitting] = useState(false);

  // silent=true면 로딩 스피너 없이 백그라운드 갱신 (auto polling용).
  const fetchRooms = async (options: { silent?: boolean } = {}) => {
    if (!options.silent) setLoading(true);
    try {
      const real = await listRooms();
      setRooms(import.meta.env.DEV ? [...real, ...DUMMY_ROOMS] : real);
    } catch {
      setRooms(import.meta.env.DEV ? DUMMY_ROOMS : []);
    } finally {
      if (!options.silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchRooms();
  }, []);

  useEffect(() => {
    const id = (location.state as { privateJoinRoomId?: string } | null)
      ?.privateJoinRoomId;
    if (!id || privateLinkHandledRef.current) return;
    privateLinkHandledRef.current = true;
    setGuestJoinRoom({
      roomId: id,
      title: "비공개 정거장",
      gameCount: 0,
      estimatedSeconds: 0,
      status: "WAITING",
      visibility: "PRIVATE",
      participantCount: 0,
    });
    setGuestJoinPin("");
    setGuestJoinError(null);
    navigate("/rooms", { replace: true, state: {} });
  }, [location.state, navigate]);

  useEffect(() => {
    if (!guestJoinRoom) return;
    if (guestJoinRoom.title !== "비공개 정거장") return;
    const hit = rooms.find((r) => r.roomId === guestJoinRoom.roomId);
    if (hit) setGuestJoinRoom(hit);
  }, [rooms, guestJoinRoom]);

  // 자동 새로고침 — 5초마다 silent하게 방 목록 갱신.
  // 탭이 백그라운드면 polling 멈추고 (불필요한 트래픽/배터리 절약), 복귀 시 즉시 1회 + 재개.
  useEffect(() => {
    const POLL_INTERVAL_MS = 5000;
    let intervalId: number | null = null;

    const start = () => {
      if (intervalId !== null) return;
      intervalId = window.setInterval(() => {
        fetchRooms({ silent: true });
      }, POLL_INTERVAL_MS);
    };

    const stop = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else {
        // 백그라운드 → foreground 복귀 시 즉시 한 번 갱신 후 polling 재개.
        fetchRooms({ silent: true });
        start();
      }
    };

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = createTitle.trim();
    if (getEffectiveTitleLength(trimmedTitle) > MAX_ROOM_TITLE_LENGTH) {
      setCreateError(`방 제목은 ${MAX_ROOM_TITLE_LENGTH}자 이하여야 합니다.`);
      return;
    }
    const demoCount = getDemoGameCount(trimmedTitle);
    if (demoCount !== null && demoCount !== createGameCount) {
      setCreateError(
        `[DEMO:...] 게임 수(${demoCount})와 차원 수(${createGameCount})를 맞춰주세요.`,
      );
      return;
    }
    const result = validateName(trimmedTitle);
    if (!result.valid) {
      setCreateError(result.message);
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const res = await createRoom(
        trimmedTitle,
        createGameCount,
        secretRoom ? "PRIVATE" : "PUBLIC",
      );
      setRoom(res.roomId, trimmedTitle, createGameCount);
      setIsHost(true);
      setShowCreate(false);
      navigate(`/rooms/${res.roomId}`);
    } catch (e) {
      // ROOM_011: 방 제목 중복 — BE가 명확한 이유 알려주는 케이스라 DEV 폴백 우회하고 사용자에게 직접 노출.
      const code =
        e && typeof e === "object" && "code" in e
          ? (e as { code?: string }).code
          : undefined;
      if (code === "ROOM_011") {
        setCreateError("이미 존재하는 방 이름입니다.");
        return;
      }
      if (import.meta.env.DEV) {
        const fakeRoomId = `dev-${Date.now()}`;
        setRoom(fakeRoomId, trimmedTitle, createGameCount);
        setIsHost(true);
        navigate(`/rooms/${fakeRoomId}`);
        return;
      }
      setCreateError("방 생성에 실패했습니다.");
    } finally {
      setCreating(false);
    }
  };

  const dismissGuestJoinModal = () => {
    setGuestJoinRoom(null);
    privateLinkHandledRef.current = false;
  };

  const handleEnter = (room: RoomSummary) => {
    if (room.status !== "WAITING") return;
    if ((room.visibility ?? "PUBLIC") === "PRIVATE") {
      setGuestJoinRoom(room);
      setGuestJoinPin("");
      setGuestJoinError(null);
      return;
    }
    setRoom(room.roomId, room.title, room.gameCount);
    navigate(`/rooms/${room.roomId}`);
  };

  const submitGuestPrivateJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestJoinRoom) return;
    const pin = guestJoinPin.trim();
    if (!pin) {
      setGuestJoinError("코드를 입력해 주세요.");
      return;
    }
    setGuestJoinSubmitting(true);
    setGuestJoinError(null);
    try {
      await joinRoom(guestJoinRoom.roomId, pin);
      setRoom(guestJoinRoom.roomId, guestJoinRoom.title, guestJoinRoom.gameCount);
      dismissGuestJoinModal();
      navigate(`/rooms/${guestJoinRoom.roomId}`);
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? (err as { code?: string }).code
          : undefined;
      if (code === "ROOM_013") {
        setGuestJoinError("코드가 올바르지 않습니다.");
      } else if (code === "ROOM_002") {
        setGuestJoinError("존재하지 않는 방입니다.");
      } else {
        setGuestJoinError("입장에 실패했습니다.");
      }
    } finally {
      setGuestJoinSubmitting(false);
    }
  };

  const submitCodeJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const pin = codeJoinPin.trim().toUpperCase();
    if (!pin) {
      setCodeJoinError("초대 코드를 입력해 주세요.");
      return;
    }
    const candidates = rooms.filter(
      (r) =>
        r.status === "WAITING" &&
        (r.visibility ?? "PUBLIC") === "PRIVATE",
    );
    if (candidates.length === 0) {
      setCodeJoinError(
        "입장 가능한 비공개 정거장이 목록에 없습니다. 새로고침 후 다시 시도해 주세요.",
      );
      return;
    }
    setCodeJoinSubmitting(true);
    setCodeJoinError(null);
    let lastNonPinErr: string | null = null;
    try {
      for (const room of candidates) {
        try {
          await joinRoom(room.roomId, pin);
          setRoom(room.roomId, room.title, room.gameCount);
          setCodeJoinOpen(false);
          setCodeJoinPin("");
          navigate(`/rooms/${room.roomId}`);
          return;
        } catch (err) {
          const code =
            err && typeof err === "object" && "code" in err
              ? (err as { code?: string }).code
              : undefined;
          if (code === "ROOM_013") continue;
          if (code === "ROOM_012") continue;
          if (code === "ROOM_002") {
            lastNonPinErr = "존재하지 않는 방입니다.";
            continue;
          }
          if (code === "ROOM_004") {
            lastNonPinErr = "방 인원이 모두 찼습니다.";
            continue;
          }
          if (code === "ROOM_003") {
            lastNonPinErr = "이미 시작된 방입니다.";
            continue;
          }
          lastNonPinErr = "입장에 실패했습니다.";
        }
      }
      setCodeJoinError(
        lastNonPinErr ??
          "코드에 맞는 정거장을 찾지 못했습니다. 코드를 확인하거나 목록에서 정거장을 선택해 주세요.",
      );
    } finally {
      setCodeJoinSubmitting(false);
    }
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
          <div className="flex items-center">
            <NicknameBadge nickname={nickname} />
            <ChangeNicknameButton />
          </div>
          <button
            type="button"
            onClick={() => {
              setCodeJoinOpen(true);
              setCodeJoinPin("");
              setCodeJoinError(null);
            }}
            className="px-4 py-2.5 rounded-xl border border-amber-300/45 text-amber-100/95 hover:bg-amber-500/15 hover:border-amber-200/70 font-semibold transition text-sm"
          >
            초대 코드로 입장
          </button>
          <button
            onClick={() => {
              setShowCreate(true);
              setCreateTitle("");
              setCreateError(null);
              setSecretRoom(false);
            }}
            className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 font-semibold transition text-sm"
          >
            정거장 만들기
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex flex-col px-8 py-8 min-h-0">
        {loading ? (
          <div className="relative flex-1">
            <DimensionLoader eyebrow="SEARCH" label="정거장 탐색 중" />
          </div>
        ) : visibleRooms.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 gap-4">
            <p className="text-white/40 text-lg">아직 정거장이 없습니다.</p>
            <button
              onClick={() => {
                setShowCreate(true);
                setCreateTitle("");
                setSecretRoom(false);
              }}
              className="px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 font-semibold transition"
            >
              첫 번째 정거장 만들기
            </button>
          </div>
        ) : (
          <>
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
                      {(room.visibility ?? "PUBLIC") === "PRIVATE" && (
                        <span
                          className="flex items-center justify-center shrink-0 text-amber-200/90"
                          title="비공개 방"
                          aria-label="비공개 방"
                        >
                          <svg
                            className="w-3.5 h-3.5"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <rect x="5" y="11" width="14" height="10" rx="1.5" />
                            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                          </svg>
                        </span>
                      )}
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
                    maxLength={INPUT_MAX_LENGTH}
                    autoFocus
                    className="px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white placeholder-white/40 outline-none focus:border-purple-400 transition"
                  />
                </div>
                <label className="flex items-center gap-3 cursor-pointer group py-0.5">
                  <input
                    type="checkbox"
                    checked={secretRoom}
                    onChange={(e) => setSecretRoom(e.target.checked)}
                    className="h-4 w-4 shrink-0 rounded border-white/35 bg-white/10 text-purple-500 focus:ring-2 focus:ring-purple-400/45 focus:ring-offset-0 cursor-pointer accent-purple-500"
                  />
                  <span className="text-sm text-white/80 group-hover:text-white/95 transition">
                    비밀방
                  </span>
                </label>
                <div className="flex flex-col gap-2">
                  <label className="text-sm text-white/60">차원 수</label>
                  <p className="text-xs text-white/40 -mt-1">
                    플레이할 차원 개수를 선택하세요
                  </p>
                  <GameCountStepper
                    value={createGameCount}
                    onChange={setCreateGameCount}
                    min={1}
                    max={MAX_GAMES_PER_ROOM}
                  />
                  {(() => {
                    const demoCount = getDemoGameCount(createTitle);
                    if (demoCount === null) return null;
                    if (demoCount === createGameCount) return null;
                    return (
                      <p className="text-amber-300 text-xs">
                        [DEMO:...] 안 게임 수 {demoCount}개와 차원 수
                        {" "}{createGameCount}개가 달라요.
                      </p>
                    );
                  })()}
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
                    disabled={
                      creating ||
                      !createTitle.trim() ||
                      (() => {
                        const d = getDemoGameCount(createTitle);
                        return d !== null && d !== createGameCount;
                      })()
                    }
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

      <AnimatePresence>
        {guestJoinRoom && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) dismissGuestJoinModal();
            }}
          >
            <motion.div
              className="w-full max-w-sm mx-4 bg-[#120820]/95 border border-white/20 rounded-2xl p-8 shadow-[0_0_40px_rgba(0,0,0,0.45)]"
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: "spring", damping: 22, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-xl font-bold mb-1 text-purple-300">
                코드 입력
              </h2>
              <p className="text-sm text-white/50 mb-5 line-clamp-2">
                {guestJoinRoom.title}
              </p>
              <form
                onSubmit={submitGuestPrivateJoin}
                className="flex flex-col gap-4"
              >
                <input
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  maxLength={6}
                  autoFocus
                  value={guestJoinPin}
                  onChange={(e) =>
                    setGuestJoinPin(
                      e.target.value
                        .replace(/[^A-Za-z0-9]/g, "")
                        .toUpperCase()
                        .slice(0, 6),
                    )
                  }
                  placeholder="초대 코드 (6자)"
                  className="px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-center text-xl font-mono tracking-[0.15em] outline-none focus:border-purple-400 transition"
                />
                {guestJoinError && (
                  <p className="text-red-400 text-sm">{guestJoinError}</p>
                )}
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => dismissGuestJoinModal()}
                    className="flex-1 py-3 rounded-xl border border-white/20 text-white/60 hover:text-white transition"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={guestJoinSubmitting}
                    className="flex-1 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 font-bold transition"
                  >
                    {guestJoinSubmitting ? "확인 중..." : "입장"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {codeJoinOpen && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setCodeJoinOpen(false);
            }}
          >
            <motion.div
              className="w-full max-w-sm mx-4 bg-[#120820]/95 border border-amber-300/35 rounded-2xl p-8 shadow-[0_0_40px_rgba(0,0,0,0.45)]"
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: "spring", damping: 22, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-xl font-bold mb-1 text-amber-200">
                초대 코드로 입장
              </h2>
              <p className="text-sm text-white/50 mb-5">초대 코드를 입력하세요.</p>
              <form onSubmit={submitCodeJoin} className="flex flex-col gap-4">
                <input
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  maxLength={6}
                  autoFocus
                  value={codeJoinPin}
                  onChange={(e) =>
                    setCodeJoinPin(
                      e.target.value
                        .replace(/[^A-Za-z0-9]/g, "")
                        .toUpperCase()
                        .slice(0, 6),
                    )
                  }
                  placeholder="초대 코드 (6자)"
                  className="px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-center text-xl font-mono tracking-[0.15em] outline-none focus:border-amber-400/60 transition"
                />
                {codeJoinError && (
                  <p className="text-red-400 text-sm">{codeJoinError}</p>
                )}
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setCodeJoinOpen(false)}
                    className="flex-1 py-3 rounded-xl border border-white/20 text-white/60 hover:text-white transition"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={codeJoinSubmitting}
                    className="flex-1 py-3 rounded-xl bg-amber-600/90 hover:bg-amber-500 disabled:opacity-40 font-bold text-black transition"
                  >
                    {codeJoinSubmitting ? "확인 중..." : "입장"}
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

