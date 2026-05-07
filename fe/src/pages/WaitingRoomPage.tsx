import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import SpaceBackground from "../components/SpaceBackground";
import NicknameBadge from "../components/NicknameBadge";
import WaitingRoomGuideModal from "../components/WaitingRoomGuideModal";
import { useUserStore } from "../store/userStore";
import { useRoomStore } from "../store/roomStore";
import { useSocketStore } from "../store/socketStore";
import { useToastStore } from "../store/toastStore";
import {
  registerRoomListener,
  unregisterRoomListener,
} from "../lib/roomEvents";
import { joinRoom } from "../lib/api/rooms";
import type { SocketEvent } from "../types/game";

export default function WaitingRoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();

  const token = useUserStore((s) => s.token);
  const nickname = useUserStore((s) => s.nickname);
  const {
    title,
    gameCount,
    isHost,
    invitePin,
    setIsHost,
    setInvitePin,
    participants,
    setParticipants,
    addParticipant,
  } = useRoomStore();

  const [joined, setJoined] = useState(false);
  const [pinGateOpen, setPinGateOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinSubmitting, setPinSubmitting] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const navigatingToGame = useRef(false);

  const markJoined = useCallback(() => {
    setJoined(true);
  }, []);

  // 딥링크(/rooms/:roomId)로 직접 진입한 경우 RoomListPage를 안 거쳐 store.roomId가 비어 있다.
  // useSocketLifecycle은 store.roomId가 채워져 있어야 활성화되므로 URL roomId를 placeholder로 주입.
  // title/gameCount는 ROOM_SYNC 응답으로 곧 덮어씌워짐.
  useEffect(() => {
    if (!roomId) return;
    if (useRoomStore.getState().roomId !== roomId) {
      useRoomStore.getState().setRoom(roomId, "", 0);
    }
  }, [roomId]);

  useEffect(() => {
    setPinGateOpen(false);
    setPinInput("");
  }, [roomId]);

  useEffect(() => {
    if (!roomId || !token) return;
    if (import.meta.env.DEV) {
      markJoined();
      return;
    }

    const handleJoinFailure = (e: unknown) => {
      const code =
        e && typeof e === "object" && "code" in e
          ? (e as { code?: string }).code
          : undefined;
      if (code === "ROOM_005") {
        markJoined();
        return;
      }
      if (code === "ROOM_012") {
        setPinGateOpen(true);
        return;
      }
      if (code === "ROOM_013") {
        useToastStore.getState().push("error", "코드가 올바르지 않습니다.");
        setPinGateOpen(true);
        return;
      }
      if (code === "ROOM_004") {
        useToastStore.getState().push("info", "방 인원이 모두 찼습니다.");
      } else if (code === "ROOM_003") {
        useToastStore.getState().push("info", "이미 시작된 방입니다.");
      } else if (code === "ROOM_002") {
        useToastStore.getState().push("info", "존재하지 않는 방입니다.");
      }
      navigate("/rooms");
    };

    joinRoom(roomId).then(markJoined).catch(handleJoinFailure);
  }, [roomId, token, markJoined, navigate]);

  const submitPrivatePin = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!roomId) return;
    const p = pinInput.trim();
    if (!p) {
      useToastStore.getState().push("info", "코드를 입력해 주세요.");
      return;
    }
    setPinSubmitting(true);
    try {
      await joinRoom(roomId, p);
      markJoined();
      setPinGateOpen(false);
    } catch (e: unknown) {
      const code =
        e && typeof e === "object" && "code" in e
          ? (e as { code?: string }).code
          : undefined;
      if (code === "ROOM_005") {
        markJoined();
        setPinGateOpen(false);
        return;
      }
      if (code === "ROOM_013") {
        useToastStore.getState().push("error", "코드가 올바르지 않습니다.");
        return;
      }
      if (code === "ROOM_012") {
        useToastStore.getState().push("info", "코드를 입력해 주세요.");
        return;
      }
      if (code === "ROOM_004") {
        useToastStore.getState().push("info", "방 인원이 모두 찼습니다.");
      } else if (code === "ROOM_003") {
        useToastStore.getState().push("info", "이미 시작된 방입니다.");
      } else if (code === "ROOM_002") {
        useToastStore.getState().push("info", "존재하지 않는 방입니다.");
      }
      navigate("/rooms");
    } finally {
      setPinSubmitting(false);
    }
  };

  // 방 브로드캐스트 이벤트 listener 등록 (글로벌 단일 subscription에 콜백만 hook).
  // GAME_LOAD 같은 sticky 데이터는 useSocketLifecycle이 store에 직접 저장하므로 여기선 처리 불필요.
  const handlerRef = useRef<(event: SocketEvent) => void>(() => {});
  handlerRef.current = (event) => {
    if (event.eventType === "GAME_START") {
      navigatingToGame.current = true;
      navigate(`/rooms/${roomId}/game`);
    }
  };
  useEffect(() => {
    if (!joined) return;
    const dispatch = (event: SocketEvent) => handlerRef.current(event);
    registerRoomListener(dispatch);
    return () => unregisterRoomListener(dispatch);
  }, [joined]);

  // joined 직후 BE에 ROOM_SYNC 요청해 전체 참가자 리스트 확보
  // ROOM_JOIN 브로드캐스트만으로는 합류 시점 이전 참가자를 알 수 없음
  // 소켓 연결 완료 후에 보내야 publish가 유실되지 않으므로 connected도 deps에 포함
  const socketConnected = useSocketStore((s) => s.connected);
  useEffect(() => {
    if (!joined || !roomId || !socketConnected) return;
    const client = useSocketStore.getState().client;
    if (!client) return;
    client.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({ eventType: "ROOM_SYNC", payload: null }),
    });
  }, [joined, roomId, socketConnected]);

  // 대기방 이탈 시 ROOM_LEAVE 자동 publish + 방 상태 정리.
  //   - 정거장 이탈 버튼 / 뒤로가기 / 다른 라우트 이동 → 컴포넌트 unmount cleanup
  //   - 창 닫기 / 탭 닫기 / 모바일 백그라운드 forced unload → pagehide 이벤트
  //   - 게임 시작(GAME_START) → navigatingToGame ref로 가드해 leave 건너뜀
  // publish가 도달 못해도 BE의 RoomDisconnectListener가 grace period 후 처리하므로 안전망 있음.
  useEffect(() => {
    if (!joined) return;

    const sendLeave = () => {
      const client = useSocketStore.getState().client;
      if (client?.connected && roomId) {
        client.publish({
          destination: `/app/room/${roomId}`,
          body: JSON.stringify({ eventType: "ROOM_LEAVE", payload: null }),
        });
      }
    };

    const onPageHide = () => {
      if (navigatingToGame.current) return;
      sendLeave();
    };

    window.addEventListener("pagehide", onPageHide);

    return () => {
      window.removeEventListener("pagehide", onPageHide);
      if (navigatingToGame.current) return;
      sendLeave();
      useRoomStore.getState().clear();
    };
  }, [joined, roomId]);

  const handleLeave = () => {
    navigate("/rooms");
  };

  const handleStart = () => {
    const client = useSocketStore.getState().client;
    if (!client?.connected || !roomId) return;
    client.publish({
      destination: `/app/room/${roomId}`,
      body: JSON.stringify({ eventType: "GAME_START", payload: null }),
    });
  };

  return (
    <div className="relative flex flex-col min-h-screen text-white">
      <SpaceBackground />

      <header className="relative z-10 flex items-center justify-between px-8 py-4 border-b border-white/10 bg-black/30 backdrop-blur-sm">
        <h1 className="text-2xl font-bold tracking-widest text-purple-300">
          우주오락실
        </h1>
        <NicknameBadge nickname={nickname} />
      </header>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-8 py-10 gap-8">
        {/* 정거장 프레임 — 항상 viewport 가운데. 캐릭터는 absolute로 프레임 우측 빈공간에 배치. */}
        <div className="relative w-full max-w-5xl">
          {/* 우주정거장 프레임 */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative w-full rounded-3xl border border-purple-300/25 bg-linear-to-br from-indigo-950/30 via-purple-950/22 to-slate-950/35 p-10 flex flex-col gap-7 shadow-[0_0_40px_rgba(168,85,247,0.15),inset_0_0_40px_rgba(99,102,241,0.06)] backdrop-blur-md overflow-hidden"
          >
            {/* 상단 — 차원이동 대기 라벨 + 차원수/탑승인원 인라인 표시 */}
            <div className="flex items-center justify-between gap-4 flex-wrap border-b border-purple-400/20 pb-4">
              <div className="flex items-center gap-3">
                <motion.span
                  className="w-2 h-2 rounded-full bg-cyan-300 shrink-0 shadow-[0_0_10px_rgba(103,232,249,0.9)]"
                  animate={{ opacity: [1, 0.3, 1] }}
                  transition={{ duration: 1.6, repeat: Infinity }}
                />
                <p className="text-cyan-300 text-xs tracking-[0.4em] font-semibold [text-shadow:0_0_8px_rgba(103,232,249,0.4)]">
                  차원이동 대기
                </p>
              </div>
              <div className="flex items-center gap-5 text-sm tracking-wider">
                <span className="flex items-baseline gap-1.5">
                  <span className="text-cyan-300/70 text-xs tracking-[0.2em] uppercase">
                    ▸ 차원 수
                  </span>
                  <span className="text-purple-100 font-bold text-base [text-shadow:0_0_8px_rgba(168,85,247,0.5)]">
                    {gameCount}
                  </span>
                  <span className="text-purple-300/60 text-xs">개</span>
                </span>
                <span className="h-4 w-px bg-purple-400/30" />
                <span className="flex items-baseline gap-1.5">
                  <span className="text-cyan-300/70 text-xs tracking-[0.2em] uppercase">
                    ▸ 탑승 인원
                  </span>
                  <span className="text-purple-100 font-bold text-base [text-shadow:0_0_8px_rgba(168,85,247,0.5)]">
                    {participants.length}
                  </span>
                  <span className="text-purple-300/60 text-xs">/ 100</span>
                </span>
              </div>
            </div>

            {/* 채널명 라벨 행: 좌측 라벨 · 우측 코드 / 아래 제목 */}
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-cyan-300/70 text-sm tracking-[0.3em] uppercase">
                  ▸ 채널명
                </p>
                {invitePin ? (
                  <div className="inline-flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-amber-300/30 bg-amber-500/10 px-3 py-1.5">
                    <span className="text-sm text-amber-200/70 tracking-[0.2em] uppercase">
                      코드
                    </span>
                    <span className="text-sm font-mono font-semibold tracking-[0.1em] text-amber-50/95">
                      {invitePin}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(invitePin);
                        useToastStore
                          .getState()
                          .push("info", "코드를 복사했습니다.");
                      }}
                      className="shrink-0 px-2 py-0.5 rounded border border-amber-300/40 text-sm text-amber-100/80 hover:bg-amber-500/20 hover:text-amber-50 transition"
                    >
                      복사
                    </button>
                  </div>
                ) : null}
              </div>
              <p className="text-3xl font-bold text-white tracking-wide [text-shadow:0_0_14px_rgba(168,85,247,0.6),0_0_3px_rgba(0,0,0,0.6)] break-words">
                {title ?? "—"}
              </p>
            </div>

            {/* 참가자 목록 */}
            {/* 참가자 목록 — 빈 상태에서도 동일 높이 유지 (프레임 흔들림 방지) */}
            <div className="flex flex-col gap-3">
              <p className="text-cyan-300/70 text-sm tracking-[0.25em] uppercase">
                ▸ 동료 참가자
              </p>
              <div className="min-h-44 flex flex-wrap content-start gap-2 max-h-72 overflow-y-auto pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-purple-400/30 [&::-webkit-scrollbar-thumb]:rounded-full">
                {participants.length > 0 ? (
                  participants.map((p) => (
                    <span
                      key={p.nickname}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border transition self-start ${
                        p.nickname === nickname
                          ? "border-purple-300 text-purple-100 bg-purple-500/30 shadow-[0_0_12px_rgba(168,85,247,0.5)] font-semibold"
                          : "border-cyan-300/30 text-purple-100/85 bg-purple-900/30"
                      }`}
                    >
                      {p.nickname}
                    </span>
                  ))
                ) : (
                  <div className="w-full flex items-center justify-center text-purple-300/40 text-sm tracking-[0.2em]">
                    ◇ 합류 대기 중
                  </div>
                )}
              </div>
            </div>

            {/* 대기 상태 */}
            <div className="flex items-center gap-3 pt-3 border-t border-purple-400/20">
              <motion.span
                className="w-2.5 h-2.5 rounded-full bg-emerald-300 shrink-0 shadow-[0_0_12px_rgba(110,231,183,1)]"
                animate={{ opacity: [1, 0.2, 1], scale: [1, 1.2, 1] }}
                transition={{ duration: 1.4, repeat: Infinity }}
              />
              <p className="text-emerald-200/90 text-sm tracking-wide [text-shadow:0_0_8px_rgba(110,231,183,0.4)]">
                {isHost ? "◆ 참가자 소집 중..." : "◇  출발 신호를 대기 중..."}
              </p>
            </div>
          </motion.div>

          {/* 우측 가이드 캐릭터 — absolute로 띄워서 프레임 가운데 정렬에 영향 안 줌.
            220px 폭에 1400px+ 뷰포트에서만 노출 (그 이하는 잘림 방지로 숨김).
            프레임 하단에 가까이 두어 캐릭터가 정거장 옆에 서 있는 느낌. */}
          <div className="hidden min-[1400px]:flex absolute left-full bottom-0 ml-5 flex-col items-center gap-3 w-[220px] pointer-events-none">
            {/* 말풍선 버튼 — 클릭 시 안내 모달 오픈 */}
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="group relative px-5 py-2.5 rounded-2xl bg-purple-500/25 hover:bg-purple-500/45 border border-purple-300/55 hover:border-cyan-200/80 text-purple-50 text-sm font-semibold tracking-wider hover:shadow-[0_0_22px_rgba(168,85,247,0.5)] transition backdrop-blur-sm pointer-events-auto"
            >
              기다리는 동안 ?{/* 말풍선 꼬리 — 아래로 향함 (캐릭터 가리킴) */}
              <span className="absolute left-1/2 -translate-x-1/2 -bottom-1.5 w-3 h-3 bg-purple-500/25 group-hover:bg-purple-500/45 border-r border-b border-purple-300/55 group-hover:border-cyan-200/80 rotate-45 transition" />
            </button>
            {/* 가이드 캐릭터 GIF — CDN의 common/character_assets/waiting_guide.gif 사용. */}
            <img
              src="https://d2org2i71ujebd.cloudfront.net/common/character_assets/waiting_guide.gif"
              alt="대기방 가이드 캐릭터"
              className="w-[70%] h-auto select-none"
              draggable={false}
              onError={(e) => {
                // 아직 파일 안 올렸을 때 깨진 이미지 아이콘 대신 placeholder 텍스트 박스
                const el = e.currentTarget;
                el.style.display = "none";
                const ph = el.nextElementSibling as HTMLElement | null;
                if (ph) ph.style.display = "flex";
              }}
            />
            <div className="hidden w-full aspect-square rounded-2xl border border-dashed border-purple-300/40 bg-purple-900/20 items-center justify-center text-purple-200/60 text-[10px] tracking-wide text-center px-3">
              character_assets/
              <br />
              waiting_guide.gif
            </div>
            {/* 캐릭터 이름표 — 펭귄 '벤' */}
            <div className="-mt-1 px-6 py-1 rounded-full border border-cyan-200/50 bg-purple-900/40 backdrop-blur-sm shadow-[0_0_12px_rgba(168,85,247,0.35)]">
              <p className="text-cyan-100 text-sm font-semibold text-center [text-shadow:0_0_8px_rgba(103,232,249,0.6)]">
                벤
              </p>
            </div>
          </div>
        </div>

        {/* 버튼 */}
        <div className="flex gap-3 w-full max-w-5xl">
          <button
            onClick={handleLeave}
            className="flex-1 py-3 rounded-xl border-2 border-rose-400/30 text-rose-200/80 hover:border-rose-300/60 hover:text-rose-100 hover:bg-rose-500/10 transition tracking-wider font-semibold"
          >
            ← 정거장 이탈
          </button>
          <AnimatePresence>
            {isHost && (
              <motion.button
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                onClick={handleStart}
                className="group flex-1 py-3 rounded-xl bg-purple-600/35 hover:bg-purple-500/55 border border-purple-300/50 hover:border-cyan-200/80 hover:shadow-[0_0_24px_rgba(168,85,247,0.45)] text-white font-semibold tracking-[0.25em] transition disabled:opacity-40 backdrop-blur-sm"
              >
                <span className="text-cyan-200/90 group-hover:text-cyan-100 transition">
                  ▸
                </span>{" "}
                차원이동 개시
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        {/* DEV 패널 */}
        {import.meta.env.DEV && (
          <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 bg-black/80 border border-white/20 rounded-xl p-4 text-xs">
            <p className="text-white/40 font-bold mb-1">DEV</p>
            <button
              onClick={() => {
                setParticipants([
                  { nickname: nickname ?? "나" },
                  { nickname: "플레이어#1234" },
                  { nickname: "우주인#9999" },
                ]);
                setInvitePin("DEV7K2M");
              }}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
            >
              ROOM_SYNC 시뮬 (3명)
            </button>
            <button
              onClick={() =>
                addParticipant(
                  `신규#${Math.floor(Math.random() * 9000) + 1000}`,
                )
              }
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
            >
              ROOM_JOIN 시뮬 (랜덤 1명)
            </button>
            <button
              onClick={() => {
                setIsHost(true);
                useToastStore
                  .getState()
                  .push("info", "기존 방장이 퇴장하여 방장이 되었습니다.");
              }}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/70 transition"
            >
              HOST_DELEGATE 시뮬
            </button>
            <button
              onClick={() => {
                navigatingToGame.current = true;
                navigate(`/rooms/${roomId}/game`);
              }}
              className="px-3 py-1.5 rounded-lg bg-purple-600/60 hover:bg-purple-500/60 text-white transition"
            >
              GAME_START 시뮬
            </button>
          </div>
        )}
      </main>

      {/* 서비스 컨셉 안내 모달 — 우측 가이드 캐릭터의 말풍선 버튼이 트리거 */}
      <WaitingRoomGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
      />

      <AnimatePresence>
        {pinGateOpen && !joined && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="w-full max-w-sm mx-4 bg-[#120820] border border-amber-300/35 rounded-2xl p-8 shadow-[0_0_32px_rgba(251,191,36,0.12)]"
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              transition={{ type: "spring", damping: 22, stiffness: 320 }}
            >
              <h2 className="text-xl font-bold mb-1 text-amber-200">
                비공개 정거장
              </h2>
              <p className="text-sm text-white/50 mb-5">
                호스트가 공유한 코드를 입력해 주세요.
              </p>
              <form onSubmit={submitPrivatePin} className="flex flex-col gap-4">
                <input
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  maxLength={6}
                  autoFocus
                  value={pinInput}
                  onChange={(e) =>
                    setPinInput(
                      e.target.value
                        .replace(/[^A-Za-z0-9]/g, "")
                        .slice(0, 6),
                    )
                  }
                  placeholder="코드 (6자)"
                  className="px-4 py-3 rounded-xl bg-white/10 border border-white/20 text-white text-center text-xl font-mono tracking-[0.15em] outline-none focus:border-amber-400/70 transition"
                />
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => navigate("/rooms")}
                    className="flex-1 py-3 rounded-xl border border-white/20 text-white/60 hover:text-white transition"
                  >
                    나가기
                  </button>
                  <button
                    type="submit"
                    disabled={pinSubmitting}
                    className="flex-1 py-3 rounded-xl bg-amber-600/90 hover:bg-amber-500 disabled:opacity-40 font-bold text-black transition"
                  >
                    {pinSubmitting ? "확인 중..." : "입장"}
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
