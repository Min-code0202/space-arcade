import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Client } from "@stomp/stompjs";
import {
  ROUND2_EVENT_LOCK_AFTER_TSUNAMI_MS,
  ROUND2_STABILIZE_MS,
  TSUNAMI_DURATION_MS,
  TSUNAMI_PREP_MS,
  npcLines,
  rounds,
} from "./game/config";
import { BUBBLE_BOOM_ASSETS, BUBBLE_BOOM_SOUNDS } from "./assets";

const bubblePopSoundUrl = BUBBLE_BOOM_SOUNDS.bubblePop;
const errorSoundUrl = BUBBLE_BOOM_SOUNDS.error;
const waveSoundUrl = BUBBLE_BOOM_SOUNDS.wave;
const oceanSoundUrl = BUBBLE_BOOM_SOUNDS.ocean;
const farImgUrl = BUBBLE_BOOM_ASSETS.far;
const sandImgUrl = BUBBLE_BOOM_ASSETS.sand;
const fg1ImgUrl = BUBBLE_BOOM_ASSETS.foreground1;
const fg2ImgUrl = BUBBLE_BOOM_ASSETS.foreground2;
const bubbleImgUrl = BUBBLE_BOOM_ASSETS.bubble;
const bubbleSheetImgUrl = BUBBLE_BOOM_ASSETS.bubbleSheet;
const npc1ImgUrl = BUBBLE_BOOM_ASSETS.npc1;
const npc2ImgUrl = BUBBLE_BOOM_ASSETS.npc2;
const scenePreviewUrl = BUBBLE_BOOM_ASSETS.scenePreview;
import type { Bubble, GameState, NpcSpeaker, OverlayState } from "./game/types";
import {
  calculateClearBonus,
  calculateHitGain,
  isRound1,
} from "./game/rounds/round1";
import {
  applyRound2DynamicModifiers,
  assignFixedFastBubblesForRound2,
  isRound2,
  pickRound2DecoyTargetWeighted,
} from "./game/rounds/round2";
import { updateGameEngineTick } from "./game/engine/update";
import { renderGameFrame } from "./game/renderer/canvasRenderer";
import { GameOverlay } from "./game/ui/GameOverlay";
import {
  registerRoomListener,
  unregisterRoomListener,
} from "../../lib/roomEvents";
import {
  useMinigameSync,
  useScheduledFlowStart,
  type MinigameStartCommon,
} from "../../lib/minigameSync";
import WaitingForOthers from "../../components/WaitingForOthers";
import type { SocketEvent } from "../../types/game";

type BubbleBoomMatchInfo = MinigameStartCommon;

function normalizeBubbleStart(raw: unknown): BubbleBoomMatchInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const matchId = typeof r.matchId === "string" ? r.matchId : null;
  const serverNow = typeof r.serverNow === "number" ? r.serverNow : null;
  const scheduledStartAt =
    typeof r.scheduledStartAt === "number" ? r.scheduledStartAt : null;
  if (matchId == null || serverNow == null || scheduledStartAt == null) {
    return null;
  }
  return { matchId, serverNow, scheduledStartAt };
}
import MinigameResultRanking, {
  type RankingParticipant,
} from "../../components/MinigameResultRanking";

type LiveParticipant = RankingParticipant;

const random = (min: number, max: number): number =>
  Math.random() * (max - min) + min;
const randomInt = (min: number, max: number): number =>
  Math.floor(random(min, max + 1));
const pickOne = (arr: string[]): string =>
  arr[Math.floor(Math.random() * arr.length)] ?? "";

const img = (src: string): HTMLImageElement => {
  const i = new Image();
  i.src = src;
  return i;
};

/**
 * HTMLAudioElement의 WebMediaPlayer 자원 즉시 해제.
 * pause만 하면 브라우저가 즉시 해제하지 않아 탭당 한도(약 75개)에 걸려
 * "Blocked attempt to create a WebMediaPlayer" 경고와 게임 전환 지연 발생.
 */
const releaseAudio = (audio: HTMLAudioElement): void => {
  try {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  } catch {
    /* noop */
  }
};

const initialState = (): GameState => ({
  started: false,
  running: false,
  roundIdx: -1,
  bubbles: [],
  hoveredBubbleNumber: null,
  nextNumber: 1,
  popped: 0,
  score: 0,
  remainMs: 0,
  penaltyUntil: 0,
  shakeUntil: 0,
  roundStartMs: 0,
  lastShuffleAt: 0,
  correctStreak: 0,
  npcCooldownUntil: 0,
  bgScroll: 0,
  fgScroll: 0,
  tsunamiPendingUntil: 0,
  tsunamiUntil: 0,
  hazardLockUntil: 0,
  round2NextModifierAt: 0,
  round2DecoyTarget: 0,
  round2FastNumbers: [],
  round2FastSpeedByNumber: {},
  floatingScores: [],
  comboPopups: [],
  missPopups: [],
  missSmokes: [],
  tsunamiPopupUntil: 0,
  tsunamiPopupText: "",
  missFlashUntil: 0,
  missShakeUntil: 0,
  floatingId: 0,
  cleared: false,
});

// 1280×720 디자인 기준 고정 캔버스. 시각적 크기는 부모(.bubble-boom-game)의 transform: scale이 처리.
const DESIGN_W = 1280;
const DESIGN_H = 720;

/* ──────────────────────────────────────────────
   UI 패널이 점유하는 영역 — 방울 금지 구역
   플로팅 모달(NPC/랭킹/HUD)과 CSS 값을 동기화해야 함
   ────────────────────────────────────────────── */
type ExclusionZones = {
  hudTop: number; // 위쪽 HUD 하단 선 (y < 이 값이면 HUD 구역)
  npc: { right: number; top: number }; // 좌하단 NPC: x < right AND y > top 이면 겹침
  rank: { left: number; top: number }; // 우하단 랭킹: x > left AND y > top 이면 겹침
};

const computeUIExclusion = (viewW: number, viewH: number): ExclusionZones => {
  // CSS 대응 근사치 (여유 padding 포함)
  const HUD_BOTTOM = 112; // 상단 HUD 끝 y
  const NPC_W = 320 + 22 + 12; // 패널 폭 + left 오프셋 + 여백
  const NPC_H = 440 + 22 + 12; // 패널 높이 + bottom 오프셋 + 여백
  const RANK_W = 240 + 22 + 12;
  const RANK_H = 320 + 22 + 12;
  return {
    hudTop: HUD_BOTTOM,
    npc: { right: NPC_W, top: viewH - NPC_H },
    rank: { left: viewW - RANK_W, top: viewH - RANK_H },
  };
};

/**
 * 주어진 점이 어느 UI 제외 구역 안에 있는지 판정.
 * bubble 반지름 + 여유를 padding으로 넘기면 버블 경계 기준 판정 가능.
 */
const getPanelOverlap = (
  x: number,
  y: number,
  zones: ExclusionZones,
  pad = 0,
): "hud" | "npc" | "rank" | null => {
  if (y < zones.hudTop + pad) return "hud";
  if (x < zones.npc.right + pad && y > zones.npc.top - pad) return "npc";
  if (x > zones.rank.left - pad && y > zones.rank.top - pad) return "rank";
  return null;
};

type BubbleBoomGameProps = {
  roomId: string;
  myNickname: string;
  socket: Client;
  onEnd: (score: number) => void;
};

export function BubbleBoomGame({
  roomId,
  myNickname,
  socket,
  onEnd,
}: BubbleBoomGameProps) {
  // 공용 START/READY 라이프사이클: buffer consume + 구독 + READY publish.
  const matchInfoFromSync = useMinigameSync<BubbleBoomMatchInfo>({
    startEvent: "BUBBLE_START",
    socket,
    roomId,
    normalize: normalizeBubbleStart,
  });
  // DEV 시뮬: 소켓이 없을 때 mock matchInfo 주입 → gate 열기.
  const [devMatchInfo, setDevMatchInfo] = useState<BubbleBoomMatchInfo | null>(
    null,
  );
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (socket?.connected) return;
    if (matchInfoFromSync || devMatchInfo) return;
    const now = Date.now();
    setDevMatchInfo({
      matchId: "dev-bubble",
      serverNow: now,
      scheduledStartAt: now + 2000,
    });
  }, [socket, matchInfoFromSync, devMatchInfo]);
  const matchInfo = matchInfoFromSync ?? devMatchInfo;
  const flowStarted = useScheduledFlowStart(matchInfo);

  // 새로고침 재합류 — 점수 보존 키. 매치(scheduledStartAt) 단위.
  const persistKey = matchInfo
    ? `bubble:score:${matchInfo.scheduledStartAt}`
    : null;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  // 캔버스: 1280×720 고정 디자인 박스. transform: scale로 부모에 맞춰 시각적 크기만 변동.
  const initialSize = useMemo(() => ({ w: DESIGN_W, h: DESIGN_H }), []);
  const canvasSizeRef = useRef(initialSize);
  const [canvasSize] = useState(initialSize);
  const autoStartTimerRef = useRef<number | null>(null);
  const tutorialIntervalRef = useRef<number | null>(null);
  const tutorialStartRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const stateRef = useRef<GameState>(initialState());
  const npcToastTimerRef = useRef<number | null>(null);
  const popAudioRef = useRef<HTMLAudioElement | null>(null);
  const errorAudioRef = useRef<HTMLAudioElement | null>(null);
  const waveAudioRef = useRef<HTMLAudioElement | null>(null);
  const oceanAudioRef = useRef<HTMLAudioElement | null>(null);
  const wasTsunamiActiveRef = useRef(false);
  const waveSoundFiredRef = useRef(false);

  useEffect(() => {
    const pop = new Audio(bubblePopSoundUrl);
    pop.preload = "auto";
    pop.volume = 0.7;
    popAudioRef.current = pop;

    const err = new Audio(errorSoundUrl);
    err.preload = "auto";
    err.volume = 0.7;
    errorAudioRef.current = err;

    const wave = new Audio(waveSoundUrl);
    wave.preload = "auto";
    wave.volume = 1.0;
    waveAudioRef.current = wave;

    const ocean = new Audio(oceanSoundUrl);
    ocean.preload = "auto";
    ocean.loop = true;
    ocean.volume = 0.5;
    oceanAudioRef.current = ocean;

    return () => {
      // 컴포넌트 언마운트 시 base 인스턴스까지 모두 해제하여
      // 다음 게임 마운트 시 WebMediaPlayer 한도 초과로 인한 전환 지연 방지
      releaseAudio(ocean);
      releaseAudio(pop);
      releaseAudio(err);
      releaseAudio(wave);
    };
  }, []);

  const playPopSound = useCallback(() => {
    const base = popAudioRef.current;
    if (!base) return;
    const instance = base.cloneNode(true) as HTMLAudioElement;
    instance.volume = base.volume;
    // 클론된 SFX는 일회성 — 종료/실패 시 즉시 해제하여 WebMediaPlayer 누적 방지
    const release = () => releaseAudio(instance);
    instance.addEventListener("ended", release, { once: true });
    instance.addEventListener("error", release, { once: true });
    const promise = instance.play();
    if (promise && typeof promise.catch === "function") {
      promise.catch(release);
    }
  }, []);

  const playErrorSound = useCallback(() => {
    const base = errorAudioRef.current;
    if (!base) return;
    const instance = base.cloneNode(true) as HTMLAudioElement;
    instance.volume = base.volume;
    const release = () => releaseAudio(instance);
    instance.addEventListener("ended", release, { once: true });
    instance.addEventListener("error", release, { once: true });
    const promise = instance.play();
    if (promise && typeof promise.catch === "function") {
      promise.catch(release);
    }
  }, []);

  // ─── 백엔드 통신 ─────────────────────────────────────────
  const sendScoreDelta = useCallback(
    (delta: number) => {
      if (!socket?.connected || !roomId || delta <= 0) return;
      socket.publish({
        destination: `/app/room/${roomId}`,
        body: JSON.stringify({
          eventType: "BUBBLE_SCORE_UPDATE",
          payload: { delta },
        }),
      });
    },
    [socket, roomId],
  );

  const sendGameEndOnceRef = useRef(false);
  const finalScoreRef = useRef(0);
  const [showResultOverlay, setShowResultOverlay] = useState(false);
  // 종료 시: 서버에는 즉시 BUBBLE_END_MINIGAME publish (서버가 다른 플레이어 마감 대기 시작),
  // FE는 7초간 결과 랭킹 노출 후 onEnd 호출 → GamePage가 다음 게임 전환 처리
  const sendGameEnd = useCallback(
    (finalScore: number, maxCombo: number, cleared: boolean) => {
      if (sendGameEndOnceRef.current) return;
      sendGameEndOnceRef.current = true;
      finalScoreRef.current = finalScore;
      if (socket?.connected && roomId) {
        socket.publish({
          destination: `/app/room/${roomId}`,
          body: JSON.stringify({
            eventType: "BUBBLE_END_MINIGAME",
            payload: { finalScore, maxCombo, cleared },
          }),
        });
      }
      setShowResultOverlay(true);
    },
    [socket, roomId],
  );

  const handleResultComplete = useCallback(() => {
    setShowResultOverlay(false);
    onEnd(finalScoreRef.current);
  }, [onEnd]);

  const playWaveSound = useCallback(() => {
    const base = waveAudioRef.current;
    if (!base) return;
    const instance = base.cloneNode(true) as HTMLAudioElement;
    instance.volume = base.volume;
    const release = () => releaseAudio(instance);
    instance.addEventListener("ended", release, { once: true });
    instance.addEventListener("error", release, { once: true });
    const promise = instance.play();
    if (promise && typeof promise.catch === "function") {
      promise.catch(release);
    }
  }, []);

  const assets = useMemo(
    () => ({
      far: img(farImgUrl),
      sand: img(sandImgUrl),
      fg1: img(fg1ImgUrl),
      fg2: img(fg2ImgUrl),
      bubble: img(bubbleImgUrl),
      bubbleSheet: img(bubbleSheetImgUrl),
    }),
    [],
  );

  const [roundDisplay, setRoundDisplay] = useState(0);
  const [poppedDisplay, setPoppedDisplay] = useState(0);
  const [targetDisplay, setTargetDisplay] = useState(rounds[0].targetCount);
  const [nextNumberDisplay, setNextNumberDisplay] = useState(1);
  const [timeDisplay, setTimeDisplay] = useState(rounds[0].timeLimitSec);
  const [scoreDisplay, setScoreDisplay] = useState(0);
  const [comboDisplay, setComboDisplay] = useState(0);
  const [clearedDisplay, setClearedDisplay] = useState(false);
  const [scorePulse, setScorePulse] = useState(false);
  // NPC 무드: 게임 상태에 따라 자동 감지되어 표정/톤이 바뀐다
  const [npcMood, setNpcMood] = useState<"idle" | "warn" | "cheer" | "tsunami">(
    "idle",
  );
  // 라운드 시작 인트로 배너 (중앙에 크게 노출 후 자동 소멸)
  const [roundIntro, setRoundIntro] = useState<string | null>(null);
  const roundIntroTimerRef = useRef<number | null>(null);
  // 방울 스폰 지연 타이머 — 인트로 배너가 먼저 뜨고 방울은 1.5초 뒤 등장
  const roundSpawnDelayRef = useRef<number | null>(null);
  // 해마 선생(npc2): 라운드 전환/콤보 달성 시만 잠깐 등장
  const [eventNpc, setEventNpc] = useState<{ id: number; line: string } | null>(
    null,
  );
  const eventNpcTimerRef = useRef<number | null>(null);
  const prevComboForEventRef = useRef<number>(0);
  // 해일 경고: 엔진의 tsunamiPendingUntil/tsunamiUntil을 구독해 상단 배너 표시
  const [tsunamiWarning, setTsunamiWarning] = useState(false);
  // 새로고침 재합류 — 본인이 그 라운드에 들어서기 전 이미 진행되던 라운드의 방울을
  // 다시 눌러 점수가 두 배로 카운트되는 걸 막기 위한 라운드 잠금. resync 후 처음 만난
  // 라운드(idx)에 한해서만 클릭 비활성화. 다음 라운드부터는 정상 진행.
  const resyncLockedRoundRef = useRef<number | null>(null);
  const [resyncLockedRound, setResyncLockedRound] = useState<number | null>(null);
  const [tsunamiPopup, setTsunamiPopup] = useState<{
    key: number;
    text: string;
  } | null>(null);
  const tsunamiPopupSeenRef = useRef(0);
  const [hint, setHint] = useState("");
  const [isTutorialPlaying, setIsTutorialPlaying] = useState(false);
  // 튜토리얼 자동 시작까지 남은 초수 (5 → 0)
  const [tutorialCountdown, setTutorialCountdown] = useState(5);
  const [phase, setPhase] = useState<
    "idle" | "tutorial" | "playing" | "between" | "ended"
  >("idle");
  const [resultScore, setResultScore] = useState(0);
  const [resultSuccess, setResultSuccess] = useState(false);
  const [npcToast, setNpcToast] = useState("");

  const [overlay, setOverlay] = useState<OverlayState>({
    visible: true,
    title: "방울 터뜨리기",
    text: "튜토리얼을 확인하고 시작 버튼을 눌러 주세요.",
    button: "시작",
    kind: "default",
  });

  const syncHud = useCallback(() => {
    const s = stateRef.current;
    setRoundDisplay(Math.max(0, s.roundIdx + 1));
    setPoppedDisplay(s.popped);
    const safeRound = Math.max(0, s.roundIdx);
    setTargetDisplay(rounds[safeRound]?.targetCount ?? rounds[0].targetCount);
    setNextNumberDisplay(s.nextNumber);
    setScoreDisplay(s.score);
    setComboDisplay(s.correctStreak);
    setClearedDisplay(s.cleared);
    const remainSec =
      s.roundIdx >= 0
        ? Math.max(0, Math.ceil(s.remainMs / 1000))
        : rounds[0].timeLimitSec;
    setTimeDisplay(remainSec);
  }, []);

  const npcSay = useCallback((_side: NpcSpeaker, line: string) => {
    const text = line.trim();
    setNpcToast(text);
    if (npcToastTimerRef.current !== null)
      window.clearTimeout(npcToastTimerRef.current);
    // 2.8초 노출 — 기존 1초는 읽기 전에 사라짐
    npcToastTimerRef.current = window.setTimeout(() => setNpcToast(""), 2800);
  }, []);

  const npcSayMaybe = useCallback(
    // 기본 쿨다운 1.2s → 2.2s: 라인이 너무 빨리 교체되지 않음
    (side: NpcSpeaker, line: string, gapMs = 2200) => {
      const s = stateRef.current;
      const now = performance.now();
      if (now < s.npcCooldownUntil) return;
      s.npcCooldownUntil = now + gapMs;
      npcSay(side, line);
    },
    [npcSay],
  );

  const showOverlay = useCallback(
    (
      title: string,
      text: string,
      button: string,
      kind: OverlayState["kind"] = "default",
    ) => {
      setOverlay({ visible: true, title, text, button, kind });
    },
    [],
  );

  const hideOverlay = useCallback(() => {
    setOverlay((prev) => ({ ...prev, visible: false }));
  }, []);

  const clearTutorialTimers = useCallback(() => {
    if (tutorialIntervalRef.current !== null) {
      window.clearInterval(tutorialIntervalRef.current);
      tutorialIntervalRef.current = null;
    }
    if (tutorialStartRef.current !== null) {
      window.clearTimeout(tutorialStartRef.current);
      tutorialStartRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (phase !== "playing") return;
    setScorePulse(true);
    const t = window.setTimeout(() => setScorePulse(false), 180);
    return () => window.clearTimeout(t);
  }, [scoreDisplay, phase]);

  // 캔버스 크기는 1280×720 고정 — 리사이즈는 부모 transform: scale이 처리하므로 별도 리스너 불필요

  // 해마 선생 이벤트 등장 헬퍼 (2.2초 후 자동 소멸)
  const triggerEventNpc = useCallback((line: string) => {
    const id = performance.now();
    setEventNpc({ id, line });
    if (eventNpcTimerRef.current !== null)
      window.clearTimeout(eventNpcTimerRef.current);
    eventNpcTimerRef.current = window.setTimeout(() => {
      setEventNpc((cur) => (cur && cur.id === id ? null : cur));
      eventNpcTimerRef.current = null;
    }, 2200);
  }, []);

  // 콤보 마일스톤(5, 10, 15…)마다 해마 선생 등장
  useEffect(() => {
    const prev = prevComboForEventRef.current;
    prevComboForEventRef.current = comboDisplay;
    if (comboDisplay === 0) return;
    if (comboDisplay > prev && comboDisplay >= 5 && comboDisplay % 5 === 0) {
      triggerEventNpc(`콤보 ${comboDisplay}! 대단해!`);
    }
  }, [comboDisplay, triggerEventNpc]);

  // BGM (ocean) — 게임 진행 중에만 재생, 결과/대기 화면에선 정지
  useEffect(() => {
    const ocean = oceanAudioRef.current;
    if (!ocean) return;
    const shouldPlay =
      phase === "tutorial" || phase === "playing" || phase === "between";
    if (shouldPlay) {
      if (ocean.paused) {
        const promise = ocean.play();
        if (promise && typeof promise.catch === "function") {
          promise.catch(() => {
            /* autoplay 차단 / 누락 무시 */
          });
        }
      }
    } else {
      if (!ocean.paused) ocean.pause();
    }
  }, [phase]);

  // 게임 상태에서 직접 NPC 무드 + 해일 경고 상태 감지 (rAF 기반)
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const s = stateRef.current;
      const now = performance.now();
      let next: "idle" | "warn" | "cheer" | "tsunami" = "idle";
      const tsunamiActive = s.tsunamiPendingUntil > now || s.tsunamiUntil > now;
      if (now < s.missShakeUntil || now < s.penaltyUntil) next = "warn";
      else if (tsunamiActive) next = "tsunami";
      else if (s.correctStreak >= 5) next = "cheer";
      setNpcMood((prev) => (prev === next ? prev : next));
      setTsunamiWarning((prev) =>
        prev === tsunamiActive ? prev : tsunamiActive,
      );

      // 해일 발동 2초 전부터 효과음 재생 (사이클당 1회)
      if (s.running && !tsunamiActive && !waveSoundFiredRef.current) {
        const config = rounds[s.roundIdx];
        if (config && config.shuffleEverySec > 0 && s.roundStartMs > 0) {
          const nextTsunamiAt =
            s.roundStartMs + s.lastShuffleAt + config.shuffleEverySec * 1000;
          const msUntilNext = nextTsunamiAt - now;
          if (msUntilNext > 0 && msUntilNext <= 1000) {
            playWaveSound();
            waveSoundFiredRef.current = true;
          }
        }
      }
      // 해일 종료 시 다음 사이클을 위해 리셋
      if (!tsunamiActive && wasTsunamiActiveRef.current) {
        waveSoundFiredRef.current = false;
      }
      wasTsunamiActiveRef.current = tsunamiActive;

      // WAVE! 팝업: tsunamiPopupUntil 활성 시작 시점마다 1회 트리거 + 만료 시 해제
      const popupActive = s.tsunamiPopupUntil > now;
      if (popupActive && s.tsunamiPopupUntil !== tsunamiPopupSeenRef.current) {
        tsunamiPopupSeenRef.current = s.tsunamiPopupUntil;
        setTsunamiPopup({
          key: s.tsunamiPopupUntil,
          text: s.tsunamiPopupText || "WAVE!",
        });
      } else if (!popupActive && tsunamiPopupSeenRef.current !== 0) {
        tsunamiPopupSeenRef.current = 0;
        setTsunamiPopup(null);
      }

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playWaveSound]);

  const spawnBubbles = useCallback((roundIdx: number): Bubble[] => {
    const r = rounds[roundIdx];
    const out: Bubble[] = [];
    const radius = 30;
    // 현재 뷰포트 전체를 활용 — 전 화면에 방울이 퍼지도록
    const { w: viewW, h: viewH } = canvasSizeRef.current;
    const cols = Math.ceil(Math.sqrt((r.targetCount * viewW) / viewH));
    const rows = Math.ceil(r.targetCount / cols);
    const clusterW = viewW * 0.86;
    const clusterH = viewH * 0.8;
    const areaW = clusterW;
    const areaH = clusterH;
    const marginX = (viewW - areaW) * 0.5;
    const marginY = (viewH - areaH) * 0.5;
    const cellW = areaW / cols;
    const cellH = areaH / rows;

    const cells: Array<{ c: number; rr: number }> = [];
    for (let rr = 0; rr < rows; rr += 1) {
      for (let c = 0; c < cols; c += 1) cells.push({ c, rr });
    }
    for (let i = cells.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }

    const zones = computeUIExclusion(viewW, viewH);
    const pad = radius + 18;

    for (let n = 1; n <= r.targetCount; n += 1) {
      const cell = cells[n - 1];
      let x =
        marginX + (cell.c + 0.5) * cellW + random(-cellW * 0.16, cellW * 0.16);
      let y =
        marginY + (cell.rr + 0.5) * cellH + random(-cellH * 0.18, cellH * 0.18);

      // UI 패널과 겹치면 경계 바깥으로 밀어내기 (최대 6회 반복)
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const zone = getPanelOverlap(x, y, zones, pad);
        if (!zone) break;
        if (zone === "hud") y = zones.hudTop + pad + random(4, 24);
        else if (zone === "npc") x = zones.npc.right + pad + random(4, 30);
        else if (zone === "rank") x = zones.rank.left - pad - random(4, 30);
      }
      // 뷰포트 바운드 재클램프
      x = Math.max(radius + 18, Math.min(viewW - radius - 18, x));
      y = Math.max(zones.hudTop + pad, Math.min(viewH - radius - 18, y));

      const angle = random(0, Math.PI * 2);
      out.push({
        number: n,
        x,
        y,
        r: radius,
        vx: Math.cos(angle) * random(r.speed * 0.5, r.speed),
        vy: Math.sin(angle) * random(r.speed * 0.5, r.speed),
        wobbleSeed: random(0, 1000),
        isDecoy: false,
        speedMultiplier: 1,
        isPopped: false,
        poppedAt: 0,
      });
    }
    return out;
  }, []);

  const pickRound2DecoyTarget = useCallback(
    (): number =>
      pickRound2DecoyTargetWeighted(
        rounds[1]?.decoyRange ?? [2, 3],
        Math.random,
      ),
    [],
  );

  const assignRound2FastBubbles = useCallback(() => {
    const s = stateRef.current;
    if (!isRound2(s.roundIdx)) return;
    assignFixedFastBubblesForRound2(s, rounds[1], randomInt, Math.random);
  }, []);

  const applyRound2Modifiers = useCallback((now: number) => {
    const { w, h } = canvasSizeRef.current;
    applyRound2DynamicModifiers(
      stateRef.current,
      rounds[1],
      now,
      { width: w, height: h },
      random,
      randomInt,
      Math.random,
    );
  }, []);

  const startRound = useCallback(
    (idx: number) => {
      if (autoStartTimerRef.current !== null) {
        window.clearTimeout(autoStartTimerRef.current);
        autoStartTimerRef.current = null;
      }
      // 정상 라운드 진입(특히 다음 라운드 자동 전환) 시 잠금 해제 — 새 라운드는 정상 점수.
      if (resyncLockedRoundRef.current !== null && resyncLockedRoundRef.current !== idx) {
        resyncLockedRoundRef.current = null;
        setResyncLockedRound(null);
      }

      const s = stateRef.current;
      s.roundIdx = idx;
      // 인트로 1.5초 동안은 일시정지 상태 유지 — 타이머·방울 업데이트 모두 멈춤
      s.running = false;
      s.nextNumber = 1;
      s.popped = 0;
      s.cleared = false;
      s.remainMs = rounds[idx].timeLimitSec * 1000;
      s.penaltyUntil = 0;
      s.shakeUntil = 0;
      s.lastShuffleAt = 0;
      s.correctStreak = 0;
      s.npcCooldownUntil = 0;
      s.tsunamiPendingUntil = 0;
      s.tsunamiUntil = 0;
      s.hazardLockUntil = 0;
      s.round2NextModifierAt = 0;
      s.round2DecoyTarget = 0;
      s.round2FastNumbers = [];
      s.round2FastSpeedByNumber = {};
      s.tsunamiPopupUntil = 0;
      s.tsunamiPopupText = "";
      s.missFlashUntil = 0;
      s.missShakeUntil = 0;
      s.missPopups = [];
      s.missSmokes = [];
      // 인트로 동안에는 방울 표시 안 함. 1.5초 뒤 스폰 + 게임 시작
      s.bubbles = [];

      setHint("");
      hideOverlay();
      setPhase("playing");

      // 인트로 배너: 중앙 크게 "N라운드 시작!" — 1.5초간 집중 노출
      const INTRO_MS = 1500;
      setRoundIntro(`${idx + 1}라운드 시작!`);
      if (roundIntroTimerRef.current !== null)
        window.clearTimeout(roundIntroTimerRef.current);
      roundIntroTimerRef.current = window.setTimeout(() => {
        setRoundIntro(null);
        roundIntroTimerRef.current = null;
      }, INTRO_MS);

      // 해마 선생(이벤트 NPC) 등장
      triggerEventNpc(isRound2(idx) ? "해일·가짜 방울 조심!" : "자, 시작이야!");

      // 1.5초 뒤 실제 방울 스폰 + 타이머 시작
      if (roundSpawnDelayRef.current !== null)
        window.clearTimeout(roundSpawnDelayRef.current);
      roundSpawnDelayRef.current = window.setTimeout(() => {
        const st = stateRef.current;
        // 라운드 중간에 게임이 재시작됐을 수 있으니 roundIdx 일치 확인
        if (st.roundIdx !== idx) return;
        st.bubbles = spawnBubbles(idx);
        st.roundStartMs = performance.now();
        st.remainMs = rounds[idx].timeLimitSec * 1000;
        if (isRound2(idx)) {
          const stabilizeUntil = st.roundStartMs + ROUND2_STABILIZE_MS;
          st.hazardLockUntil = stabilizeUntil;
          st.round2DecoyTarget = pickRound2DecoyTarget();
          assignRound2FastBubbles();
          st.round2NextModifierAt = stabilizeUntil + random(300, 900);
        }
        st.running = true;
        // NPC 말풍선 시작 대사는 실제 플레이 시작 시점에
        const startSide: NpcSpeaker = isRound1(idx) ? "left" : "right";
        // 중앙 인트로 배너가 이미 "N라운드 시작!"을 크게 보여주므로 NPC는 짧은 응원만
        npcSay(
          startSide,
          isRound2(idx)
            ? pickOne(npcLines.round2Entry)
            : pickOne(npcLines.roundStart),
        );
        syncHud();
        roundSpawnDelayRef.current = null;
      }, INTRO_MS);

      syncHud();
    },
    [
      assignRound2FastBubbles,
      hideOverlay,
      npcSay,
      pickRound2DecoyTarget,
      spawnBubbles,
      syncHud,
      triggerEventNpc,
    ],
  );

  const startGame = useCallback(() => {
    clearTutorialTimers();
    setIsTutorialPlaying(false);
    stateRef.current.started = true;
    stateRef.current.score = 0;
    setResultScore(0);
    setResultSuccess(false);
    startRound(0);
  }, [clearTutorialTimers, startRound]);

  // 단일 비주얼 튜토리얼: "방울 숫자 순서대로 클릭" 데모 + 5초 카운트다운 후 자동 시작
  const startTutorial = useCallback(() => {
    clearTutorialTimers();
    setIsTutorialPlaying(true);
    setPhase("tutorial");
    setTutorialCountdown(5);
    showOverlay("방울 숫자 순서대로 클릭!", "", "", "tutorial");
    npcSay("left", "마우스로 1번부터 순서대로 눌러봐! 5초 뒤 시작이야.");

    let remaining = 5;
    tutorialIntervalRef.current = window.setInterval(() => {
      remaining -= 1;
      setTutorialCountdown(remaining);
      if (remaining <= 0) {
        clearTutorialTimers();
        startGame();
      }
    }, 1000);
  }, [clearTutorialTimers, npcSay, showOverlay, startGame]);

  // 새로고침 재합류 — wall-clock 기준으로 현재 phase에 즉시 점프.
  // 정상 mount: 튜토리얼 5s → 라운드1 25s → between 3s → 라운드2 35s.
  // 재합류 시점 = scheduledStartAt 이후 elapsedMs로 어느 단계인지 결정.
  const TUTORIAL_MS = 5_000;
  const BETWEEN_MS = 3_000;
  const resyncToCurrentRound = useCallback(
    (idx: number, remainingRoundMs: number) => {
      // startRound와 동일한 init 패턴이지만 elapsedMs만큼 timer/roundStart를 앞당겨 둠.
      // 인트로 배너(1.5s)는 생략하고 즉시 방울 스폰 + running=true.
      const s = stateRef.current;
      s.roundIdx = idx;
      s.running = false;
      s.nextNumber = 1;
      s.popped = 0;
      s.cleared = false;
      s.remainMs = remainingRoundMs;
      s.penaltyUntil = 0;
      s.shakeUntil = 0;
      s.lastShuffleAt = 0;
      s.correctStreak = 0;
      s.npcCooldownUntil = 0;
      s.tsunamiPendingUntil = 0;
      s.tsunamiUntil = 0;
      s.hazardLockUntil = 0;
      s.round2NextModifierAt = 0;
      s.round2DecoyTarget = 0;
      s.round2FastNumbers = [];
      s.round2FastSpeedByNumber = {};
      s.tsunamiPopupUntil = 0;
      s.tsunamiPopupText = "";
      s.missFlashUntil = 0;
      s.missShakeUntil = 0;
      s.missPopups = [];
      s.missSmokes = [];
      s.bubbles = [];

      setHint("");
      hideOverlay();
      setPhase("playing");

      // 인트로 배너 짧게(0.5s)만 보여줌 — 어느 라운드인지 명확화.
      const INTRO_MS = 500;
      setRoundIntro(`${idx + 1}라운드 진행 중`);
      if (roundIntroTimerRef.current !== null)
        window.clearTimeout(roundIntroTimerRef.current);
      roundIntroTimerRef.current = window.setTimeout(() => {
        setRoundIntro(null);
        roundIntroTimerRef.current = null;
      }, INTRO_MS);

      // 즉시 방울 스폰 + 게임 진행. roundStartMs는 wall-clock 보정해서
      // shuffleEverySec 등 라운드 진행 이벤트가 올바른 시점에 발생하도록 함.
      if (roundSpawnDelayRef.current !== null)
        window.clearTimeout(roundSpawnDelayRef.current);
      const fullDurationMs = rounds[idx].timeLimitSec * 1000;
      const elapsedInRoundMs = Math.max(0, fullDurationMs - remainingRoundMs);
      const st = stateRef.current;
      st.bubbles = spawnBubbles(idx);
      st.roundStartMs = performance.now() - elapsedInRoundMs;
      st.remainMs = remainingRoundMs;
      if (isRound2(idx)) {
        const stabilizeUntil = st.roundStartMs + ROUND2_STABILIZE_MS;
        st.hazardLockUntil = Math.min(stabilizeUntil, performance.now());
        st.round2DecoyTarget = pickRound2DecoyTarget();
        assignRound2FastBubbles();
        st.round2NextModifierAt = performance.now() + random(300, 900);
      }
      st.running = true;
      syncHud();
    },
    [
      assignRound2FastBubbles,
      hideOverlay,
      pickRound2DecoyTarget,
      spawnBubbles,
      syncHud,
    ],
  );

  // fe 통합 환경: gate (matchInfo + flowStarted) 열린 뒤에야 튜토리얼 시작.
  // gate가 닫혀있을 때(WaitingForOthers 표시) 튜토리얼이 백그라운드에서 진행돼
  // canvas mount 전에 라운드가 시작되는 race를 방지.
  const autoStartedRef = useRef(false);
  useEffect(() => {
    if (autoStartedRef.current) return;
    if (!matchInfo || !flowStarted) return;
    autoStartedRef.current = true;

    // 새로고침 재합류 — wall-clock 기준으로 어느 단계인지 계산해서 즉시 점프.
    // 정상 mount(elapsed ~0)는 그대로 튜토리얼 진행.
    //
    // 클라 시계 보정: BE의 serverNow는 메시지 송신 시점 BE 절대시각이고 Date.now()는 FE
    // 로컬 시계. FE 시계가 BE보다 N초 앞서 있으면 Date.now() - scheduledStartAt이 N초
    // 부풀어 → remainingRoundMs가 N초 작아져 → 라운드가 N초 빨리 끝남.
    // serverNow 기반으로 BE 시각에 anchor해서 새로고침 사용자만 일찍 끝나는 문제 해결.
    // 정상 플레이 사용자도 같은 skew를 가지지만 그들은 elapsed를 직접 계산하지 않고
    // rAF dt로 remainMs를 줄이므로 시작점만 정확하면 됨.
    const beElapsed = matchInfo.serverNow - matchInfo.scheduledStartAt;
    const elapsed = beElapsed;
    const round1End = TUTORIAL_MS + rounds[0].timeLimitSec * 1000;
    const betweenEnd = round1End + BETWEEN_MS;
    const round2End = betweenEnd + rounds[1].timeLimitSec * 1000;

    if (elapsed < TUTORIAL_MS) {
      // 정상 — 튜토리얼부터
      startTutorial();
      return;
    }
    // 재합류 — startTutorial 건너뛰고 startGame 같은 init만 수행.
    clearTutorialTimers();
    setIsTutorialPlaying(false);
    // score는 localStorage hydrate effect가 이미 채워줬을 수 있어 0으로 안 덮어씀.
    stateRef.current.started = true;
    setResultSuccess(false);

    if (elapsed < round1End) {
      // 라운드1 진행 중 — 남은 시간 그대로. 단 점수 뻥튀기 방지 위해 라운드 점수 잠금.
      resyncLockedRoundRef.current = 0;
      setResyncLockedRound(0);
      resyncToCurrentRound(0, round1End - elapsed);
    } else if (elapsed < betweenEnd) {
      // 라운드1 종료 후 between(3s) 구간 — 라운드2까지 대기 후 정상 시작.
      // 짧은 사이 구간이라 그냥 라운드2를 약간 빨리 점프 (라운드1 시간 0으로 끝낸 효과).
      const waitMs = betweenEnd - elapsed;
      autoStartTimerRef.current = window.setTimeout(() => {
        resyncToCurrentRound(1, rounds[1].timeLimitSec * 1000);
      }, waitMs);
    } else if (elapsed < round2End) {
      // 라운드2 진행 중 — 남은 시간 그대로. 점수 잠금.
      resyncLockedRoundRef.current = 1;
      setResyncLockedRound(1);
      resyncToCurrentRound(1, round2End - elapsed);
    } else {
      // 이미 종료 시각 지남 — BE의 BUBBLE_END_MINIGAME가 곧 도착할 것으로 예상.
      // 안전망: 즉시 endGame 호출해서 결과 화면.
      setPhase("ended");
    }
  }, [
    matchInfo,
    flowStarted,
    startTutorial,
    resyncToCurrentRound,
    clearTutorialTimers,
  ]);

  // 라운드 timer 만료 또는 마지막 라운드 종료 시 호출.
  // success: 모든 방울 다 누른 상태에서 timer 만료 (s.cleared) 또는 마지막 라운드까지 완수
  // !success: timer 만료 시 cleared 아님 (시간 소진)
  const endGame = useCallback(
    (success: boolean, reason = "") => {
      const s = stateRef.current;
      s.running = false;

      // 라운드 남아있으면 게임 종료가 아니라 다음 라운드로 전환 (success/fail 모두)
      if (s.roundIdx < rounds.length - 1) {
        setPhase("between");
        const currentRound = s.roundIdx + 1;
        const nextRound = currentRound + 1;
        const goingToR2 = nextRound === 2;
        const warning = goingToR2
          ? " 2라운드부터 가짜 방울·빠른 방울 주의!"
          : "";
        showOverlay(
          success
            ? `${currentRound}라운드 클리어!`
            : `${currentRound}라운드 시간 종료`,
          `${nextRound}라운드는 3초 뒤 자동 시작됩니다.${warning}`,
          "",
          "default",
        );
        npcSay(
          success ? "right" : "left",
          success
            ? goingToR2
              ? `${pickOne(npcLines.roundClear)} 2라운드부터 가짜 방울과 빠른 방울이 나와, 조심해!`
              : `${pickOne(npcLines.roundClear)} ${nextRound}라운드 준비!`
            : goingToR2
              ? `시간 부족했지만 괜찮아! 2라운드부터 가짜 방울과 빠른 방울이 나와, 정신 차리자.`
              : `시간 부족했어. ${nextRound}라운드에서 만회하자!`,
        );
        if (autoStartTimerRef.current !== null)
          window.clearTimeout(autoStartTimerRef.current);
        autoStartTimerRef.current = window.setTimeout(() => {
          const latest = stateRef.current;
          if (!latest.started || latest.running) return;
          if (latest.roundIdx !== nextRound - 2) return;
          startRound(nextRound - 1);
        }, 3000);
        syncHud();
        return;
      }

      setPhase("ended");
      setResultSuccess(success);
      setResultScore(s.score);
      showOverlay(
        success ? "게임 클리어" : "게임 오버",
        success
          ? "모든 라운드를 완료했습니다. 최고 점수를 노려보세요."
          : `${reason || "시간이 모두 소진됐습니다."} 다시 도전해 기록을 갱신해보세요.`,
        "다시 시작",
        "result",
      );
      setHint("다음 숫자를 정확히 누르며 콤보를 유지하세요.");
      npcSay(
        success ? "right" : "left",
        success ? pickOne(npcLines.endSuccess) : pickOne(npcLines.endFail),
      );
      syncHud();
      sendGameEnd(s.score, s.correctStreak, success);
    },
    [npcSay, sendGameEnd, showOverlay, startRound, syncHud],
  );

  const separateOverlapping = useCallback(() => {
    const s = stateRef.current;
    const minDist = 82;
    const config = rounds[Math.max(0, s.roundIdx)] ?? rounds[0];
    const { w: cw, h: ch } = canvasSizeRef.current;
    const zones = computeUIExclusion(cw, ch);

    const clampVelocity = (bubble: Bubble) => {
      const speed = Math.hypot(bubble.vx, bubble.vy);
      if (speed <= 0.0001) return;

      const maxSpeed = bubble.isDecoy
        ? config.speed * 1.15
        : bubble.speedMultiplier > 1
          ? config.speed * 0.95
          : config.speed * 1.35;
      const minSpeed = bubble.isDecoy
        ? config.speed * 0.3
        : bubble.speedMultiplier > 1
          ? config.speed * 0.45
          : config.speed * 0.35;

      if (speed > maxSpeed) {
        const ratio = maxSpeed / speed;
        bubble.vx *= ratio;
        bubble.vy *= ratio;
        return;
      }

      if (speed < minSpeed) {
        const ratio = minSpeed / speed;
        bubble.vx *= ratio;
        bubble.vy *= ratio;
      }
    };

    // 방울을 UI 패널(HUD/NPC/랭킹) 밖으로 밀어내고 속도를 반사
    const pushOutOfPanels = (b: Bubble) => {
      const pad = b.r + 14;
      // 상단 HUD
      if (b.y < zones.hudTop + pad) {
        b.y = zones.hudTop + pad;
        b.vy = Math.abs(b.vy);
      }
      // 좌하단 NPC 패널
      if (b.x < zones.npc.right + pad && b.y > zones.npc.top - pad) {
        const pushRight = zones.npc.right + pad - b.x;
        const pushUp = b.y - (zones.npc.top - pad);
        if (pushRight < pushUp) {
          b.x = zones.npc.right + pad;
          b.vx = Math.abs(b.vx);
        } else {
          b.y = zones.npc.top - pad;
          b.vy = -Math.abs(b.vy);
        }
      }
      // 우하단 랭킹 패널
      if (b.x > zones.rank.left - pad && b.y > zones.rank.top - pad) {
        const pushLeft = b.x - (zones.rank.left - pad);
        const pushUp = b.y - (zones.rank.top - pad);
        if (pushLeft < pushUp) {
          b.x = zones.rank.left - pad;
          b.vx = -Math.abs(b.vx);
        } else {
          b.y = zones.rank.top - pad;
          b.vy = -Math.abs(b.vy);
        }
      }
    };

    for (let iteration = 0; iteration < 2; iteration += 1) {
      for (let i = 0; i < s.bubbles.length; i += 1) {
        const a = s.bubbles[i];
        if (a.isPopped) continue;

        for (let j = i + 1; j < s.bubbles.length; j += 1) {
          const b = s.bubbles[j];
          if (b.isPopped) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.0001;
          if (dist >= minDist) continue;

          const overlap = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          [a.vx, b.vx] = [b.vx, a.vx];
          [a.vy, b.vy] = [b.vy, a.vy];
          clampVelocity(a);
          clampVelocity(b);
        }

        a.x = Math.max(18 + a.r, Math.min(cw - 18 - a.r, a.x));
        a.y = Math.max(20 + a.r, Math.min(ch - 36 - a.r, a.y));
        pushOutOfPanels(a);
        clampVelocity(a);
      }
    }
  }, []);

  const handleCanvasClick = useCallback(
    (event: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const s = stateRef.current;
      if (!s.running) return;

      // 새로고침 재합류 시 그 라운드는 점수 잠금 — 다른 플레이어 대비 두 배 카운트 방지.
      // 다음 라운드부터는 정상.
      if (resyncLockedRoundRef.current === s.roundIdx) return;

      const now = performance.now();
      if (now < s.penaltyUntil) return;

      const rect = canvas.getBoundingClientRect();
      const { w: cw, h: ch } = canvasSizeRef.current;
      const mx = (event.clientX - rect.left) * (cw / rect.width);
      const my = (event.clientY - rect.top) * (ch / rect.height);

      let hit: Bubble | null = null;
      for (let i = s.bubbles.length - 1; i >= 0; i -= 1) {
        const b = s.bubbles[i];
        if (b.isPopped) continue;
        if (Math.hypot(mx - b.x, my - b.y) <= b.r + 12) {
          hit = b;
          break;
        }
      }
      if (!hit) return;

      if (hit.number !== s.nextNumber || hit.isDecoy) {
        playErrorSound();
        s.correctStreak = 0;
        s.penaltyUntil = now + rounds[s.roundIdx].penaltyMs;
        s.shakeUntil = now + 320;
        s.missFlashUntil = now + 100;
        s.missShakeUntil = now + 120;
        const lockSec = Math.max(1, Math.ceil((s.penaltyUntil - now) / 1000));

        s.floatingId += 1;
        s.missPopups.push({
          id: s.floatingId,
          x: mx + random(-8, 8),
          y: my - 12,
          text: `MISS! ${lockSec}s LOCK`,
          createdAt: now,
          ttl: 740,
        });

        for (let i = 0; i < 12; i += 1) {
          s.floatingId += 1;
          const radius = random(4, 18);
          const angle = random(0, Math.PI * 2);
          s.missSmokes.push({
            id: s.floatingId,
            x: mx + Math.cos(angle) * radius,
            y: my + Math.sin(angle) * radius,
            vx: Math.cos(angle) * random(6, 18),
            vy: Math.sin(angle) * random(-22, -7),
            radius: random(6, 13),
            createdAt: now,
            ttl: 520,
          });
        }

        setHint("");
        npcSay(
          "left",
          hit.isDecoy ? pickOne(npcLines.decoyHit) : pickOne(npcLines.bad),
        );
        return;
      }

      hit.isPopped = true;
      hit.poppedAt = now;
      playPopSound();
      s.nextNumber += 1;
      s.popped += 1;
      s.correctStreak += 1;

      const { gain } = calculateHitGain(s.roundIdx, s.correctStreak);
      const isFastBubble = isRound2(s.roundIdx) && hit.speedMultiplier >= 1.5;
      const gainedScore = isFastBubble ? gain * 2 : gain;
      s.score += gainedScore;
      sendScoreDelta(gainedScore);

      // 플로팅 점수: "+N"만 간결히 — 콤보 강조색은 청록 계열로 통일
      const comboColor =
        s.correctStreak >= 7
          ? "#7bf0ff"
          : s.correctStreak >= 4
            ? "#a7f3ff"
            : "#d9fbff";
      s.floatingId += 1;
      s.floatingScores.push({
        id: s.floatingId,
        x: hit.x,
        y: hit.y,
        value: `+${gainedScore}`,
        color: isFastBubble ? "#ffe28a" : comboColor,
        createdAt: now,
        ttl: isFastBubble ? 600 : 520,
      });

      if (isFastBubble || s.correctStreak >= 5) {
        npcSayMaybe("right", pickOne(npcLines.comboHigh), 1800);
      } else if (s.correctStreak >= 2) {
        npcSayMaybe("right", pickOne(npcLines.good), 1800);
      }

      if (s.popped >= rounds[s.roundIdx].targetCount && !s.cleared) {
        // 모든 방울 다 누름 — 보너스만 즉시 부여하고 라운드 종료는 timer 만료까지 대기.
        // 다른 참가자가 끝낼 때까지 기다리면서 ranking board 노출.
        const clearBonus = calculateClearBonus(s.roundIdx, s.remainMs);
        s.score += clearBonus;
        sendScoreDelta(clearBonus);
        s.cleared = true;
        npcSay("right", pickOne(npcLines.roundClear));
        syncHud();
        return;
      }

      syncHud();
    },
    [
      npcSay,
      npcSayMaybe,
      playErrorSound,
      playPopSound,
      sendScoreDelta,
      syncHud,
    ],
  );

  const handleCanvasHover = useCallback((event: MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const s = stateRef.current;
    if (!s.running) {
      s.hoveredBubbleNumber = null;
      canvas.style.cursor = "default";
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const { w: cw, h: ch } = canvasSizeRef.current;
    const mx = (event.clientX - rect.left) * (cw / rect.width);
    const my = (event.clientY - rect.top) * (ch / rect.height);
    let hoveredBubbleNumber: number | null = null;

    for (let i = s.bubbles.length - 1; i >= 0; i -= 1) {
      const bubble = s.bubbles[i];
      if (bubble.isPopped) continue;
      if (Math.hypot(mx - bubble.x, my - bubble.y) <= bubble.r + 12) {
        hoveredBubbleNumber = bubble.number;
        break;
      }
    }

    s.hoveredBubbleNumber = hoveredBubbleNumber;
    canvas.style.cursor = hoveredBubbleNumber !== null ? "pointer" : "default";
  }, []);

  const handleCanvasLeave = useCallback(() => {
    const canvas = canvasRef.current;
    stateRef.current.hoveredBubbleNumber = null;
    if (canvas) canvas.style.cursor = "default";
  }, []);

  useEffect(() => {
    // gate 닫힌 동안은 canvas가 DOM에 없어 첫 실행이 early return.
    // gate 열려 canvas가 mount되면 deps의 flowStarted 변화로 effect 재실행 → RAF 루프 시작.
    if (!flowStarted) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const update = (dt: number, now: number) => {
      const { w: cw, h: ch } = canvasSizeRef.current;
      updateGameEngineTick({
        state: stateRef.current,
        dt,
        now,
        rounds,
        npcLines,
        canvasW: cw,
        canvasH: ch,
        tsunamiPrepMs: TSUNAMI_PREP_MS,
        tsunamiDurationMs: TSUNAMI_DURATION_MS,
        round2EventLockAfterTsunamiMs: ROUND2_EVENT_LOCK_AFTER_TSUNAMI_MS,
        random,
        pickOne,
        isRound2,
        setHint,
        npcSay,
        npcSayMaybe,
        endGame,
        applyRound2Modifiers,
        separateOverlapping,
        syncHud,
      });
    };

    const render = (now: number) => {
      const { w: cw, h: ch } = canvasSizeRef.current;
      renderGameFrame({
        ctx,
        now,
        state: stateRef.current,
        assets,
        rounds,
        canvasW: cw,
        canvasH: ch,
        tsunamiDurationMs: TSUNAMI_DURATION_MS,
      });
    };

    // 탭 백그라운드에서는 requestAnimationFrame이 정지 → 복귀 시 raf가 큰 dt(수십초)를 들고 옴.
    // 정상 dt(<=40ms)는 그대로 처리하고, 백그라운드 gap은 고정 step(16ms)으로 누적 catch-up하여
    // 게임 상태를 wall-clock에 맞춤. 안 그러면 다른 클라이언트 대비 혼자 시간 안 흐른 효과 → 동기화 늦음.
    // 상한 90s — 가장 긴 게임 길이 + 여유. 1분짜리 게임도 풀 catch-up 가능.
    const FAST_FORWARD_GAP_MS = 100;
    const FAST_FORWARD_STEP_MS = 16;
    const FAST_FORWARD_MAX_MS = 90_000;

    const loop = (now: number) => {
      if (!lastFrameRef.current) lastFrameRef.current = now;
      const rawDt = now - lastFrameRef.current;

      if (rawDt > FAST_FORWARD_GAP_MS) {
        // 백그라운드 복귀 — fast-forward로 시간 보정
        let remaining = Math.min(rawDt, FAST_FORWARD_MAX_MS);
        let virtualNow = lastFrameRef.current;
        while (remaining > 0) {
          const step = Math.min(FAST_FORWARD_STEP_MS, remaining);
          virtualNow += step;
          update(step, virtualNow);
          remaining -= step;
        }
        lastFrameRef.current = now;
        render(now);
      } else {
        const dt = Math.min(40, rawDt);
        lastFrameRef.current = now;
        update(dt, now);
        render(now);
      }
      rafRef.current = requestAnimationFrame(loop);
    };

    canvas.addEventListener("click", handleCanvasClick);
    canvas.addEventListener("mousemove", handleCanvasHover);
    canvas.addEventListener("mouseleave", handleCanvasLeave);
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      canvas.removeEventListener("click", handleCanvasClick);
      canvas.removeEventListener("mousemove", handleCanvasHover);
      canvas.removeEventListener("mouseleave", handleCanvasLeave);
      if (autoStartTimerRef.current !== null)
        window.clearTimeout(autoStartTimerRef.current);
      if (npcToastTimerRef.current !== null)
        window.clearTimeout(npcToastTimerRef.current);
      if (roundIntroTimerRef.current !== null)
        window.clearTimeout(roundIntroTimerRef.current);
      if (roundSpawnDelayRef.current !== null)
        window.clearTimeout(roundSpawnDelayRef.current);
      if (eventNpcTimerRef.current !== null)
        window.clearTimeout(eventNpcTimerRef.current);
      clearTutorialTimers();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [
    flowStarted,
    applyRound2Modifiers,
    assets,
    clearTutorialTimers,
    endGame,
    handleCanvasClick,
    handleCanvasHover,
    handleCanvasLeave,
    npcSay,
    npcSayMaybe,
    separateOverlapping,
    syncHud,
  ]);

  const onMainButtonClick = useCallback(() => {
    if (isTutorialPlaying) return;

    const s = stateRef.current;
    if (!s.started) {
      startTutorial();
      return;
    }

    const next = s.roundIdx + 1;
    if (next < rounds.length) {
      startRound(next);
      return;
    }

    stateRef.current = initialState();
    setPhase("idle");
    startGame();
  }, [isTutorialPlaying, startGame, startRound, startTutorial]);

  // 시간 임계값: 5초 이하만 위험 강조 (숫자 커지고 붉게). 그 외엔 바가 정보를 주므로 숫자는 작게 유지.
  const timeCritical = phase === "playing" && timeDisplay <= 5;
  const safeNext =
    nextNumberDisplay <= targetDisplay ? nextNumberDisplay : targetDisplay;

  // 서버 BUBBLE_SCORE_UPDATE broadcast로 받은 실시간 참가자 점수
  const [liveParticipants, setLiveParticipants] = useState<LiveParticipant[]>(
    [],
  );
  useEffect(() => {
    const onEvent = (event: SocketEvent) => {
      if (event.eventType !== "BUBBLE_SCORE_UPDATE") return;
      const payload = event.payload as
        | { participants?: LiveParticipant[] }
        | undefined;
      if (!Array.isArray(payload?.participants)) return;
      setLiveParticipants(payload.participants);
    };
    registerRoomListener(onEvent);
    return () => unregisterRoomListener(onEvent);
  }, []);

  // 새로고침 재합류 — 본인 점수가 0으로 표시되는 버그 수정.
  // BE는 BUBBLE_SCORE_UPDATE에 누적 점수를 담아 broadcast하므로 liveParticipants에서 본인 점수를
  // 찾아 stateRef + scoreDisplay에 hydrate. localStorage도 이중 안전망으로 활용.
  const myScoreHydratedRef = useRef(false);
  useEffect(() => {
    if (myScoreHydratedRef.current) return;
    if (!matchInfo) return;
    const myKey = (myNickname ?? "").trim();
    if (!myKey) return;

    // 1. liveParticipants에서 본인 누적 점수 찾기
    let restored = 0;
    const me = liveParticipants.find((p) => p.nickname === myKey);
    if (me && typeof me.score === "number" && me.score > 0) {
      restored = me.score;
    }

    // 2. localStorage 보존본 — broadcast 도착 전 즉시 표시용
    if (restored === 0 && persistKey) {
      try {
        const saved = localStorage.getItem(persistKey);
        if (saved) {
          const n = parseInt(saved, 10);
          if (!isNaN(n) && n > 0) restored = n;
        }
      } catch {
        // silent
      }
    }

    if (restored > 0) {
      myScoreHydratedRef.current = true;
      stateRef.current.score = restored;
      setScoreDisplay(restored);
    }
  }, [liveParticipants, matchInfo, myNickname, persistKey]);

  // 점수 변경 시 localStorage에 보존. 라운드 종료 시 정리.
  useEffect(() => {
    if (!persistKey) return;
    if (phase === "ended") {
      try {
        localStorage.removeItem(persistKey);
      } catch {
        // silent
      }
      return;
    }
    if (scoreDisplay > 0) {
      try {
        localStorage.setItem(persistKey, String(scoreDisplay));
      } catch {
        // silent
      }
    }
  }, [persistKey, scoreDisplay, phase]);

  // 실시간 ranking: 서버가 보내온 참가자 + 본인은 내 점수(scoreDisplay)로 덮어 (서버 200~300ms 지연 보정)
  const ranking = useMemo<
    Array<{ name: string; score: number; isMe: boolean }>
  >(() => {
    const myKey = (myNickname ?? "").trim();
    const others = liveParticipants
      .filter((p) => p.nickname !== myKey)
      .map((p) => ({ name: p.nickname, score: p.score, isMe: false }));
    const me = { name: myKey || "나", score: scoreDisplay, isMe: true };
    return [...others, me].sort((a, b) => b.score - a.score);
  }, [liveParticipants, scoreDisplay, myNickname]);
  // 인게임 중에는 TOP 3만 노출 → 시선 분산 최소화
  const top3 = ranking.slice(0, 3);
  const myRank = ranking.findIndex((entry) => entry.isMe) + 1;
  const myInTop10 = myRank <= 10;

  const isRound2Active = roundDisplay >= 2;
  const activeRoundTag = isRound2Active ? 2 : 1;
  const activeRoundConfig =
    rounds[Math.max(0, Math.min(rounds.length - 1, activeRoundTag - 1))];
  const timeRatio = activeRoundConfig
    ? Math.max(0, Math.min(1, timeDisplay / activeRoundConfig.timeLimitSec))
    : 0;
  const progressRatio =
    targetDisplay > 0
      ? Math.max(0, Math.min(1, poppedDisplay / targetDisplay))
      : 0;

  // 상시 NPC는 항상 산호 요정(npc1). 해마 선생(npc2)은 이벤트 시만 등장
  const npcPortraitSrc = npc1ImgUrl;
  const npcName = "산호 요정";
  const npcRoleLine = isRound2Active
    ? "해일이 올지 몰라. 다음 숫자만 놓치지 마!"
    : "1부터 순서대로 눌러. 실수하면 내가 알려줄게!";

  if (!matchInfo || !flowStarted) {
    return (
      <div className="relative w-full h-full">
        <WaitingForOthers />
      </div>
    );
  }

  return (
    <>
      {/* ─── 배경 씬: 픽셀아트 수중 풍경 ─── */}
      <img
        className="scene-backdrop-img"
        src={scenePreviewUrl}
        alt=""
        aria-hidden
      />

      {/* ─── 게임 플레이 레이어: 화면 전체 = 방울이 노는 장 ─── */}
      <div className="canvas-shell">
        <div className="canvas-inner">
          <canvas
            ref={canvasRef}
            width={canvasSize.w}
            height={canvasSize.h}
            className="game-canvas"
            aria-label="버블 게임 캔버스"
          />
          <div className="canvas-vignette" />
        </div>

        {/* 라운드 시작 인트로 배너 */}
        {roundIntro ? (
          <div className="round-intro-banner" role="status">
            {roundIntro}
          </div>
        ) : null}

        {/* 새로고침 재합류 — 현재 라운드 점수 잠금 안내. 사용자가 화면 중앙에서 명확히 인식할 수 있게 큼지막하게. */}
        {resyncLockedRound !== null && phase === "playing" && (
          <div
            role="status"
            style={{
              position: "absolute",
              top: "30%",
              left: "50%",
              transform: "translate(-50%, -50%)",
              background:
                "linear-gradient(180deg, rgba(0,0,0,0.85), rgba(20,20,40,0.85))",
              padding: "28px 56px",
              borderRadius: 18,
              fontSize: 36,
              fontWeight: 800,
              color: "#ffe28a",
              border: "3px solid rgba(255,226,138,0.7)",
              boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
              letterSpacing: "0.5px",
              textAlign: "center",
              lineHeight: 1.3,
              zIndex: 50,
              pointerEvents: "none",
            }}
          >
            🔄 재접속됨
            <div style={{ fontSize: 20, fontWeight: 600, marginTop: 8, color: "#fff" }}>
              다음 라운드부터 점수 인정
            </div>
          </div>
        )}

        {hint && phase === "playing" ? (
          <div className="hint-toast">{hint}</div>
        ) : null}

        <GameOverlay
          overlay={overlay}
          resultSuccess={resultSuccess}
          resultScore={resultScore}
          onMainButtonClick={onMainButtonClick}
          isTutorialPlaying={isTutorialPlaying}
          tutorialCountdown={tutorialCountdown}
        />
      </div>

      {/* ─── 해일 경고: 얇은 상단 배너(붉은 톤 펄싱) ─── */}
      {tsunamiWarning ? (
        <div className="tsunami-banner" role="status" aria-label="해일 경고" />
      ) : null}

      {tsunamiPopup ? (
        <div key={tsunamiPopup.key} className="tsunami-popup" aria-hidden>
          {tsunamiPopup.text}
        </div>
      ) : null}

      {clearedDisplay && phase === "playing" ? (
        <div className="bubble-clear-banner" role="status" aria-live="polite">
          <div className="bubble-clear-banner-title">클리어!</div>
          <div className="bubble-clear-banner-sub">너무 빨리 끝냈는 걸?</div>
        </div>
      ) : null}

      {/* ─── 플로팅 HUD: 상단 좌측(라운드/진행) / 중앙(시간) / 우측(점수·콤보) ─── */}
      <section className="hud-floating" aria-label="게임 상태">
        <div className="hud-floating-dock hud-floating-dock-left">
          <div className="hud-sub-row">
            <span className="hud-sub-label">ROUND</span>
            <div className="hud-round-dots">
              <span
                className={`hud-round-dot ${roundDisplay >= 1 ? "is-active" : ""}`}
              />
              <span
                className={`hud-round-dot ${roundDisplay >= 2 ? "is-active" : ""}`}
              />
            </div>
          </div>
          <div className="hud-round-progress">
            <div
              className="hud-round-progress-fill"
              style={{ width: `${progressRatio * 100}%` }}
            />
          </div>
          <span className="hud-sub-caption">
            {poppedDisplay}/{targetDisplay}
          </span>
        </div>

        <div
          className={`hud-floating-dock hud-floating-dock-center hud-primary ${timeCritical ? "is-critical" : ""}`}
          aria-label="남은 시간"
        >
          <div className="hud-primary-bar">
            <div
              className="hud-primary-bar-fill"
              style={{ width: `${timeRatio * 100}%` }}
            />
          </div>
          <div className="hud-primary-value">
            <span className="hud-primary-number">{timeDisplay}</span>
            <span className="hud-primary-unit">초</span>
          </div>
        </div>

        <div className="hud-floating-dock hud-floating-dock-right">
          <div className="hud-score-block">
            <span className="hud-sub-label">SCORE</span>
            <span className={`hud-score-value ${scorePulse ? "is-pulse" : ""}`}>
              {scoreDisplay.toLocaleString()}
            </span>
          </div>
          <div
            className={`hud-combo-block ${comboDisplay >= 3 ? "is-hot" : ""}`}
          >
            <span className="hud-sub-label">COMBO</span>
            <span className="hud-combo-value">×{comboDisplay}</span>
          </div>
        </div>
      </section>

      {/* ─── NPC 모달: 좌측 하단 플로팅. 말풍선이 캐릭터에서 튀어나오는 구조 유지 ─── */}
      <aside
        className={`npc-floating npc-panel-round-${activeRoundTag} npc-mood-${npcMood}`}
      >
        <div className={`npc-speech ${npcToast ? "is-live" : ""}`}>
          <div className="npc-speech-next-row">
            <span className="npc-speech-next-label">다음은</span>
            <span className="npc-speech-next-value">{safeNext}</span>
            <span className="npc-speech-next-accent">!</span>
          </div>
          <div className="npc-speech-divider" />
          <p className="npc-speech-reaction">{npcToast || npcRoleLine}</p>
        </div>
        <div className="npc-portrait">
          <div className="npc-portrait-glow" aria-hidden />
          <img src={npcPortraitSrc} alt={npcName} />
        </div>
      </aside>

      {/* ─── 해마 선생 이벤트 NPC: 라운드 시작·콤보 달성 시만 등장 ─── */}
      {eventNpc ? (
        <div className="event-npc" key={eventNpc.id}>
          <div className="event-npc-bubble">{eventNpc.line}</div>
          <img src={npc2ImgUrl} alt="해마 선생" />
        </div>
      ) : null}

      {/* ─── 랭킹 모달: 우측 하단 플로팅, TOP3 + 내 순위 ─── */}
      <aside className="ranking-floating">
        <header className="ranking-compact-head">
          <span className="ranking-compact-icon" aria-hidden>
            🏆
          </span>
          <span className="ranking-compact-title">랭킹</span>
          <span className="ranking-compact-subtitle">TOP 3</span>
        </header>
        <ol className="ranking-compact-list">
          {top3.map((entry, idx) => (
            <li
              key={`${entry.name}-${idx}`}
              className={`ranking-compact-item ${entry.isMe ? "is-me" : ""} is-top${idx + 1}`}
            >
              <span className="ranking-compact-rank">{idx + 1}</span>
              <span className="ranking-compact-name">{entry.name}</span>
              <span className="ranking-compact-score">
                {entry.score.toLocaleString()}
              </span>
            </li>
          ))}
        </ol>
        <div className="ranking-compact-divider" />
        <div className={`ranking-compact-me ${myInTop10 ? "is-in-top" : ""}`}>
          <span className="ranking-compact-me-label">내 순위</span>
          <div className="ranking-compact-me-row">
            <span className="ranking-compact-rank">{myRank}</span>
            <span className="ranking-compact-name">나</span>
            <span className="ranking-compact-score">
              {scoreDisplay.toLocaleString()}
            </span>
          </div>
        </div>
      </aside>

      {showResultOverlay ? (
        <MinigameResultRanking
          participants={liveParticipants}
          myNickname={myNickname ?? ""}
          onComplete={handleResultComplete}
        />
      ) : null}
    </>
  );
}

export default BubbleBoomGame;
