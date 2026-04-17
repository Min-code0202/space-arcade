import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Bubble = {
  number: number;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  wobbleSeed: number;
  isPopped: boolean;
  poppedAt: number;
};

type FloatingScore = {
  id: number;
  x: number;
  y: number;
  value: string;
  color: string;
  createdAt: number;
  ttl: number;
};

type ComboPopup = {
  id: number;
  x: number;
  y: number;
  combo: number;
  createdAt: number;
  ttl: number;
};

type RoundConfig = {
  timeLimitSec: number;
  targetCount: number;
  speed: number;
  wobble: number;
  penaltyMs: number;
  shuffleEverySec: number;
};

type NpcSpeaker = "left" | "right";

type OverlayState = {
  visible: boolean;
  title: string;
  text: string;
  button: string;
  kind: "default" | "tutorial" | "result";
};

type GameState = {
  started: boolean;
  running: boolean;
  roundIdx: number;
  bubbles: Bubble[];
  nextNumber: number;
  popped: number;
  score: number;
  remainMs: number;
  penaltyUntil: number;
  shakeUntil: number;
  roundStartMs: number;
  lastShuffleAt: number;
  correctStreak: number;
  npcCooldownUntil: number;
  bgScroll: number;
  fgScroll: number;
  tsunamiPendingUntil: number;
  tsunamiUntil: number;
  floatingScores: FloatingScore[];
  comboPopups: ComboPopup[];
  floatingId: number;
};

const CANVAS_W = 1024;
const CANVAS_H = 576;
const TSUNAMI_PREP_MS = 550;
const TSUNAMI_DURATION_MS = 1800;
const TUTORIAL_STEP_MS = 2200;
const TUTORIAL_START_DELAY_MS = 700;

const rounds: RoundConfig[] = [
  { timeLimitSec: 30, targetCount: 20, speed: 20, wobble: 0.15, penaltyMs: 500, shuffleEverySec: 0 },
  { timeLimitSec: 40, targetCount: 25, speed: 26, wobble: 0.23, penaltyMs: 700, shuffleEverySec: 10 }
];

const npcLines = {
  guideStart: [
    "바닷속 방울 터뜨리기 규칙을 설명할게.",
    "1라운드는 20개, 2라운드는 25개를 순서대로 눌러.",
    "숫자 순서가 틀리면 잠깐 못 누르게 돼.",
    "2라운드에서는 해일이 와서 방울이 섞일 수 있어!"
  ],
  roundStart: ["준비됐지?", "집중해서 시작하자!", "정확한 순서로 눌러줘.", "좋아, 간다!"],
  progress: ["아주 좋아!", "페이스 좋다!", "집중력 유지하고 있어!", "좋아, 계속 가자!"],
  good: ["잘했어!!", "좋아!", "잘하는데!", "완벽해!"],
  comboHigh: ["콤보 감각 최고야!", "속도까지 완벽해!", "리듬을 탔는데?"],
  bad: ["아이구!", "저런..", "숫자 순서를 다시 봐줘!"],
  tsunamiWarning: ["으악 해일이 발생했어! 곧 방울이 섞여!", "해일 경보! 방울 위치가 바뀔 거야!"],
  tsunamiAfter: ["섞였어! 번호를 다시 찾아!", "흐름 유지해, 당황하지 마!"],
  tension: ["시간이 얼마 안 남았어!", "끝까지 집중!"],
  roundClear: ["라운드 클리어!", "완벽한 진행이야!", "좋아, 다음 라운드로!"],
  endSuccess: ["모든 라운드 성공!", "정말 잘했어!", "최고 기록이야!"],
  endFail: ["아쉬워, 다시 도전하자!", "다음엔 더 잘할 수 있어!", "호흡 가다듬고 재도전!"],
  idleLeft: "...",
  idleRight: "좋아!"
};

const tutorialPages: Array<{ title: string; text: string; side: NpcSpeaker; line: string }> = [
  {
    title: "튜토리얼 1/4",
    text: "1부터 보이는 숫자를 순서대로 눌러서 방울을 터뜨려.",
    side: "left",
    line: "숫자는 반드시 순서대로 눌러야 해!"
  },
  {
    title: "튜토리얼 2/4",
    text: "1라운드는 20개, 제한 시간은 30초야.",
    side: "right",
    line: "빠르게 누르되 순서를 놓치지 마."
  },
  {
    title: "튜토리얼 3/4",
    text: "2라운드는 25개, 제한 시간은 40초고 더 빨라져.",
    side: "left",
    line: "2라운드부터 10초마다 해일이 와서 방울이 섞여!"
  },
  {
    title: "튜토리얼 4/4",
    text: "연속 정답으로 콤보를 만들면 더 유리해. 잠시 후 자동 시작!",
    side: "right",
    line: "좋아, 설명 끝! 바로 시작한다!"
  }
];

const random = (min: number, max: number): number => Math.random() * (max - min) + min;
const pickOne = (arr: string[]): string => arr[Math.floor(Math.random() * arr.length)] ?? "";

const img = (src: string): HTMLImageElement => {
  const i = new Image();
  i.src = src;
  return i;
};

const initialState = (): GameState => ({
  started: false,
  running: false,
  roundIdx: -1,
  bubbles: [],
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
  floatingScores: [],
  comboPopups: [],
  floatingId: 0
});

function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const autoStartTimerRef = useRef<number | null>(null);
  const tutorialIntervalRef = useRef<number | null>(null);
  const tutorialStartRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const stateRef = useRef<GameState>(initialState());

  const assets = useMemo(
    () => ({
      far: img("/img/underwater-fantasy-files/far.png"),
      sand: img("/img/underwater-fantasy-files/sand.png"),
      fg1: img("/img/underwater-fantasy-files/foreground-1.png"),
      fg2: img("/img/underwater-fantasy-files/foreground-2.png"),
      bubble: img("/img/Bubble/bubble.png")
    }),
    []
  );

  const [roundDisplay, setRoundDisplay] = useState(0);
  const [poppedDisplay, setPoppedDisplay] = useState(0);
  const [targetDisplay, setTargetDisplay] = useState(rounds[0].targetCount);
  const [timeDisplay, setTimeDisplay] = useState(rounds[0].timeLimitSec);
  const [scoreDisplay, setScoreDisplay] = useState(0);
  const [scorePulse, setScorePulse] = useState(false);
  const [hint, setHint] = useState("");
  const [isTutorialPlaying, setIsTutorialPlaying] = useState(false);
  const [tutorialIndex, setTutorialIndex] = useState(-1);
  const [phase, setPhase] = useState<"idle" | "tutorial" | "playing" | "between" | "ended">("idle");
  const [resultScore, setResultScore] = useState(0);
  const [resultSuccess, setResultSuccess] = useState(false);

  const [overlay, setOverlay] = useState<OverlayState>({
    visible: true,
    title: "방울 터뜨리기",
    text: "NPC 설명을 듣고 시작 버튼을 눌러줘.",
    button: "시작",
    kind: "default"
  });

  const [npc, setNpc] = useState<{ side: NpcSpeaker; name: string; line: string }>({
    side: "left",
    name: "산호 요정",
    line: `${npcLines.guideStart[0]} ${npcLines.guideStart[1]}`
  });

  const syncHud = useCallback(() => {
    const s = stateRef.current;
    setRoundDisplay(Math.max(0, s.roundIdx + 1));
    setPoppedDisplay(s.popped);
    const safeRound = Math.max(0, s.roundIdx);
    setTargetDisplay(rounds[safeRound]?.targetCount ?? rounds[0].targetCount);
    setScoreDisplay(s.score);
    const remainSec = s.roundIdx >= 0 ? Math.max(0, Math.ceil(s.remainMs / 1000)) : rounds[0].timeLimitSec;
    setTimeDisplay(remainSec);
  }, []);

  const npcSay = useCallback((side: NpcSpeaker, line: string) => {
    const compact = line
      .split(/[.!?]/)[0]
      .trim()
      .slice(0, 24);
    setNpc({ side, name: side === "left" ? "산호 요정" : "해마 선생", line: compact || line });
  }, []);

  const npcSayMaybe = useCallback(
    (side: NpcSpeaker, line: string, gapMs = 1200) => {
      const s = stateRef.current;
      const now = performance.now();
      if (now < s.npcCooldownUntil) return;
      s.npcCooldownUntil = now + gapMs;
      npcSay(side, line);
    },
    [npcSay]
  );

  const showOverlay = useCallback((title: string, text: string, button: string, kind: OverlayState["kind"] = "default") => {
    setOverlay({ visible: true, title, text, button, kind });
  }, []);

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

  const spawnBubbles = useCallback((roundIdx: number): Bubble[] => {
    const r = rounds[roundIdx];
    const out: Bubble[] = [];
    const radius = 26;
    const cols = Math.ceil(Math.sqrt((r.targetCount * CANVAS_W) / CANVAS_H));
    const rows = Math.ceil(r.targetCount / cols);
    const marginX = 60;
    const marginY = 42;
    const areaW = CANVAS_W - marginX * 2;
    const areaH = CANVAS_H - marginY * 2;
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

    for (let n = 1; n <= r.targetCount; n += 1) {
      const cell = cells[n - 1];
      const x = marginX + (cell.c + 0.5) * cellW + random(-cellW * 0.2, cellW * 0.2);
      const y = marginY + (cell.rr + 0.5) * cellH + random(-cellH * 0.2, cellH * 0.2);
      const angle = random(0, Math.PI * 2);
      out.push({
        number: n,
        x,
        y,
        r: radius,
        vx: Math.cos(angle) * random(r.speed * 0.5, r.speed),
        vy: Math.sin(angle) * random(r.speed * 0.5, r.speed),
        wobbleSeed: random(0, 1000),
        isPopped: false,
        poppedAt: 0
      });
    }
    return out;
  }, []);

  const startRound = useCallback(
    (idx: number) => {
      if (autoStartTimerRef.current !== null) {
        window.clearTimeout(autoStartTimerRef.current);
        autoStartTimerRef.current = null;
      }

      const s = stateRef.current;
      s.roundIdx = idx;
      s.running = true;
      s.nextNumber = 1;
      s.popped = 0;
      s.remainMs = rounds[idx].timeLimitSec * 1000;
      s.penaltyUntil = 0;
      s.shakeUntil = 0;
      s.roundStartMs = performance.now();
      s.lastShuffleAt = 0;
      s.correctStreak = 0;
      s.npcCooldownUntil = 0;
      s.tsunamiPendingUntil = 0;
      s.tsunamiUntil = 0;
      s.bubbles = spawnBubbles(idx);

      setHint("");
      hideOverlay();
      setPhase("playing");
      npcSay("left", `${idx + 1}라운드 시작! ${pickOne(npcLines.roundStart)}`);
      syncHud();
    },
    [hideOverlay, npcSay, spawnBubbles, syncHud]
  );

  const startGame = useCallback(() => {
    clearTutorialTimers();
    setIsTutorialPlaying(false);
    setTutorialIndex(-1);
    stateRef.current.started = true;
    stateRef.current.score = 0;
    setResultScore(0);
    setResultSuccess(false);
    startRound(0);
  }, [clearTutorialTimers, startRound]);

  const showTutorialPage = useCallback(
    (idx: number) => {
      const page = tutorialPages[idx];
      setTutorialIndex(idx);
      showOverlay(page.title, page.text, "", "tutorial");
      npcSay(page.side, page.line);
    },
    [npcSay, showOverlay]
  );

  const startTutorial = useCallback(() => {
    clearTutorialTimers();
    setIsTutorialPlaying(true);
    setPhase("tutorial");
    showTutorialPage(0);

    let idx = 0;
    tutorialIntervalRef.current = window.setInterval(() => {
      idx += 1;
      if (idx >= tutorialPages.length) {
        clearTutorialTimers();
        tutorialStartRef.current = window.setTimeout(() => {
          startGame();
        }, TUTORIAL_START_DELAY_MS);
        return;
      }
      showTutorialPage(idx);
    }, TUTORIAL_STEP_MS);
  }, [clearTutorialTimers, showTutorialPage, startGame]);

  const endGame = useCallback(
    (success: boolean, reason = "") => {
      const s = stateRef.current;
      s.running = false;
      setPhase("ended");
      setResultSuccess(success);
      setResultScore(s.score);
      showOverlay(
        success ? "게임 성공" : "게임 오버",
        success ? "완벽한 플레이였어. 바로 한 판 더 갈까?" : `${reason || "시간 종료"} 다시 도전해보자!`,
        "다시 하기",
        "result"
      );
      setHint("Tip: 숫자 순서를 다시 확인하면 실수가 줄어들어.");
      npcSay(success ? "right" : "left", success ? pickOne(npcLines.endSuccess) : pickOne(npcLines.endFail));
      syncHud();
    },
    [npcSay, showOverlay, syncHud]
  );

  const clearRound = useCallback(() => {
    const s = stateRef.current;
    if (s.roundIdx >= rounds.length - 1) {
      endGame(true);
      return;
    }

    s.running = false;
    setPhase("between");
    const nextRound = s.roundIdx + 2;
    showOverlay(
      `${s.roundIdx + 1}라운드 클리어`,
      `${nextRound}라운드는 3초 뒤 자동으로 시작돼.`,
      ""
    );
    npcSay("right", `${pickOne(npcLines.roundClear)} ${nextRound}라운드 준비!`);

    autoStartTimerRef.current = window.setTimeout(() => {
      const latest = stateRef.current;
      if (!latest.started || latest.running) return;
      if (latest.roundIdx !== nextRound - 2) return;
      startRound(nextRound - 1);
    }, 3000);

    syncHud();
  }, [endGame, npcSay, showOverlay, startRound, syncHud]);

  const separateOverlapping = useCallback(() => {
    const s = stateRef.current;
    const minDist = 62;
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
        }

        a.x = Math.max(18 + a.r, Math.min(CANVAS_W - 18 - a.r, a.x));
        a.y = Math.max(20 + a.r, Math.min(CANVAS_H - 36 - a.r, a.y));
      }
    }
  }, []);

  const handleCanvasClick = useCallback(
    (event: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const s = stateRef.current;
      if (!s.running) return;

      const now = performance.now();
      if (now < s.penaltyUntil) return;

      const rect = canvas.getBoundingClientRect();
      const mx = (event.clientX - rect.left) * (CANVAS_W / rect.width);
      const my = (event.clientY - rect.top) * (CANVAS_H / rect.height);

      let hit: Bubble | null = null;
      for (let i = s.bubbles.length - 1; i >= 0; i -= 1) {
        const b = s.bubbles[i];
        if (b.isPopped) continue;
        if (Math.hypot(mx - b.x, my - b.y) <= b.r) {
          hit = b;
          break;
        }
      }
      if (!hit) return;

      if (hit.number !== s.nextNumber) {
        s.correctStreak = 0;
        s.penaltyUntil = now + rounds[s.roundIdx].penaltyMs;
        s.shakeUntil = now + 320;
        setHint(`실수야! ${Math.ceil((s.penaltyUntil - now) / 1000)}초 동안 클릭 불가`);
        npcSay("left", pickOne(npcLines.bad));
        return;
      }

      hit.isPopped = true;
      hit.poppedAt = now;
      s.nextNumber += 1;
      s.popped += 1;
      s.correctStreak += 1;
      const baseGain = 10 + s.roundIdx * 2;
      let gain = baseGain;
      if (s.correctStreak >= 3) gain += 4;
      if (s.correctStreak > 0 && s.correctStreak % 5 === 0) gain += 8;
      s.score += gain;
      s.floatingId += 1;
      s.floatingScores.push({
        id: s.floatingId,
        x: hit.x,
        y: hit.y,
        value: `+${gain}`,
        color: gain > baseGain ? "#ffd978" : "#9cf5ff",
        createdAt: now,
        ttl: 680
      });
      setHint("");

      if (s.correctStreak >= 2) {
        s.floatingId += 1;
        s.comboPopups.push({
          id: s.floatingId,
          x: hit.x,
          y: hit.y - 30,
          combo: s.correctStreak,
          createdAt: now,
          ttl: 620
        });

        if (s.correctStreak >= 4) npcSayMaybe("right", pickOne(npcLines.comboHigh), 900);
        else npcSayMaybe("right", pickOne(npcLines.good), 1100);
      } else if (s.popped > 0 && s.popped % 5 === 0) {
        npcSayMaybe("right", `${pickOne(npcLines.progress)} (${s.popped}/${rounds[s.roundIdx].targetCount})`, 1600);
      }

      if (s.popped >= rounds[s.roundIdx].targetCount) {
        s.score += Math.ceil(s.remainMs / 1000) * (4 + s.roundIdx);
        syncHud();
        clearRound();
        return;
      }

      syncHud();
    },
    [clearRound, npcSay, npcSayMaybe, syncHud]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const drawTiled = (image: HTMLImageElement, y: number, alpha: number, scroll: number, scale: number) => {
      if (!image.complete || image.naturalWidth === 0) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const w = image.naturalWidth * scale;
      const h = image.naturalHeight * scale;
      const offset = -((scroll % w + w) % w);
      for (let x = offset - w; x < CANVAS_W + w; x += w) {
        ctx.drawImage(image, x, y, w, h);
      }
      ctx.restore();
    };

    const applyChaoticShuffle = (s: GameState, config: RoundConfig, now: number) => {
      const active = s.bubbles.filter((b) => !b.isPopped);
      for (const b of active) {
        b.x = Math.max(40, Math.min(CANVAS_W - 40, b.x + random(-230, 230)));
        b.y = Math.max(40, Math.min(CANVAS_H - 70, b.y + random(-170, 170)));
        const angle = random(0, Math.PI * 2);
        const burst = random(config.speed * 2.0, config.speed * 3.4);
        b.vx = Math.cos(angle) * burst;
        b.vy = Math.sin(angle) * burst;
      }
      s.shakeUntil = now + 700;
      s.tsunamiUntil = now + TSUNAMI_DURATION_MS;
      setHint("해일 발생! 방울이 크게 섞였어!");
      npcSay("left", pickOne(npcLines.tsunamiAfter));
    };

    const update = (dt: number, now: number) => {
      const s = stateRef.current;
      if (!s.running) return;

      s.remainMs -= dt;
      if (s.remainMs <= 0) {
        s.remainMs = 0;
        endGame(false, "시간 종료");
        return;
      }

      const config = rounds[s.roundIdx];
      const shouldStartTsunami =
        s.roundIdx >= 1 &&
        s.tsunamiPendingUntil === 0 &&
        config.shuffleEverySec > 0 &&
        now - s.roundStartMs - s.lastShuffleAt >= config.shuffleEverySec * 1000;

      if (shouldStartTsunami) {
        s.lastShuffleAt = now - s.roundStartMs;
        s.tsunamiPendingUntil = now + TSUNAMI_PREP_MS;
        s.shakeUntil = now + 240;
        setHint("으악 해일이 발생했어. 방울이 곧 섞일 거야!");
        npcSay("left", pickOne(npcLines.tsunamiWarning));
      }

      if (s.tsunamiPendingUntil > 0 && now >= s.tsunamiPendingUntil) {
        s.tsunamiPendingUntil = 0;
        applyChaoticShuffle(s, config, now);
      }

      for (const b of s.bubbles) {
        if (b.isPopped) continue;

        const t = now * 0.001 + b.wobbleSeed;
        const tsunamiActive = now < s.tsunamiUntil;
        const tsunamiFactor = tsunamiActive ? (s.tsunamiUntil - now) / TSUNAMI_DURATION_MS : 0;
        const sideWave = tsunamiActive ? Math.sin(now * 0.022 + b.y * 0.045) * 24 * tsunamiFactor : 0;

        b.x += b.vx * dt * 0.001 + sideWave * dt * 0.015;
        b.y += b.vy * dt * 0.001 + Math.sin(t) * config.wobble;

        if (tsunamiActive) {
          b.vx *= 0.987;
          b.vy *= 0.987;
        }

        if (b.x - b.r < 18) {
          b.x = 18 + b.r;
          b.vx *= -1;
        }
        if (b.x + b.r > CANVAS_W - 18) {
          b.x = CANVAS_W - 18 - b.r;
          b.vx *= -1;
        }
        if (b.y - b.r < 20) {
          b.y = 20 + b.r;
          b.vy *= -1;
        }
        if (b.y + b.r > CANVAS_H - 36) {
          b.y = CANVAS_H - 36 - b.r;
          b.vy *= -1;
        }
      }

      separateOverlapping();
      s.floatingScores = s.floatingScores.filter((popup) => now - popup.createdAt < popup.ttl);
      s.comboPopups = s.comboPopups.filter((popup) => now - popup.createdAt < popup.ttl);
      if (s.remainMs <= 10000 && s.remainMs > 0) npcSayMaybe("left", pickOne(npcLines.tension), 4200);

      s.bgScroll += dt * 0.006;
      s.fgScroll += dt * 0.02;
      syncHud();
    };

    const render = (now: number) => {
      const s = stateRef.current;
      const shakeX = now < s.shakeUntil ? Math.sin(now * 0.2) * 6 : 0;
      const tsunamiActive = now < s.tsunamiUntil;
      const tsunamiFactor = tsunamiActive ? (s.tsunamiUntil - now) / TSUNAMI_DURATION_MS : 0;

      ctx.save();
      ctx.translate(shakeX, 0);
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

      drawTiled(assets.far, 0, 1, s.bgScroll, 4);
      drawTiled(assets.sand, CANVAS_H - 230, 0.75, s.bgScroll * 1.2, 4);

      for (const b of s.bubbles) {
        if (b.isPopped) {
          const age = now - b.poppedAt;
          if (age > 210) continue;
          const progress = age / 210;
          const burstScale = 1 + progress * 0.32;
          ctx.save();
          ctx.globalAlpha = 1 - progress;
          if (assets.bubble.complete && assets.bubble.naturalWidth > 0) {
            const rr = b.r * burstScale;
            ctx.drawImage(assets.bubble, b.x - rr, b.y - rr, rr * 2, rr * 2);
          }
          ctx.strokeStyle = "rgba(210, 244, 255, 0.8)";
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r + progress * 20, 0, Math.PI * 2);
          ctx.stroke();
          for (let i = 0; i < 6; i += 1) {
            const a = (Math.PI * 2 * i) / 6 + progress * 0.9;
            const px = b.x + Math.cos(a) * (10 + progress * 24);
            const py = b.y + Math.sin(a) * (10 + progress * 24);
            ctx.fillStyle = "rgba(201, 246, 255, 0.8)";
            ctx.beginPath();
            ctx.arc(px, py, 1.6 + (1 - progress) * 1.6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          continue;
        }

        const waveDx = tsunamiActive ? Math.sin(now * 0.03 + b.y * 0.06) * 8 * tsunamiFactor : 0;
        const waveDy = tsunamiActive ? Math.cos(now * 0.024 + b.x * 0.04) * 5 * tsunamiFactor : 0;
        const drawX = b.x + waveDx;
        const drawY = b.y + waveDy;
        const drawR = b.r;

        if (assets.bubble.complete && assets.bubble.naturalWidth > 0) {
          ctx.drawImage(assets.bubble, drawX - drawR, drawY - drawR, drawR * 2, drawR * 2);
        } else {
          ctx.fillStyle = "rgba(158, 232, 255, 0.8)";
          ctx.beginPath();
          ctx.arc(drawX, drawY, drawR, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.strokeStyle = "rgba(203, 245, 255, 0.78)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(drawX, drawY, drawR - 1, 0, Math.PI * 2);
        ctx.stroke();

        ctx.font = b.number < 10 ? "900 22px Segoe UI" : "900 20px Segoe UI";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = "rgba(2, 20, 36, 0.98)";
        ctx.lineWidth = 5;
        ctx.strokeText(String(b.number), drawX, drawY + 0.5);
        ctx.fillStyle = "#f7fcff";
        ctx.fillText(String(b.number), drawX, drawY + 0.5);
      }

      for (const popup of s.floatingScores) {
        const age = now - popup.createdAt;
        const progress = age / popup.ttl;
        const y = popup.y - progress * 48;
        const scale = 0.86 + Math.min(1, progress * 2.2) * 0.3;
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        ctx.translate(popup.x, y);
        ctx.scale(scale, scale);
        ctx.font = "900 28px Segoe UI";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(3, 30, 48, 0.95)";
        ctx.strokeText(popup.value, 0, 0);
        ctx.fillStyle = popup.color;
        ctx.fillText(popup.value, 0, 0);
        ctx.restore();
      }

      for (const popup of s.comboPopups) {
        const age = now - popup.createdAt;
        const progress = age / popup.ttl;
        const y = popup.y - progress * 24;
        const scale = 0.84 + (1 - Math.abs(progress - 0.35) / 0.35) * 0.25;
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        ctx.translate(popup.x, y);
        ctx.scale(scale, scale);
        ctx.font = `900 ${popup.combo >= 5 ? 34 : 30}px Segoe UI`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 5;
        ctx.strokeStyle = "rgba(4, 27, 45, 0.95)";
        ctx.strokeText(`콤보 x${popup.combo}`, 0, 0);
        ctx.fillStyle = popup.combo >= 5 ? "#ffd58f" : "#baf3ff";
        ctx.fillText(`콤보 x${popup.combo}`, 0, 0);
        ctx.restore();
      }

      drawTiled(assets.fg1, CANVAS_H - 246, 0.28, s.fgScroll, 4);
      drawTiled(assets.fg2, CANVAS_H - 242, 0.32, s.fgScroll * 1.3, 4);

      if (tsunamiActive) {
        ctx.save();
        ctx.globalAlpha = 0.22 + tsunamiFactor * 0.18;
        ctx.fillStyle = "rgba(121, 231, 255, 0.35)";
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        ctx.globalAlpha = 0.55;
        for (let i = 0; i < 5; i += 1) {
          const yBase = 80 + i * 95;
          ctx.strokeStyle = `rgba(199, 248, 255, ${0.25 + 0.09 * i})`;
          ctx.lineWidth = 2 + i * 0.2;
          ctx.beginPath();
          for (let x = 0; x <= CANVAS_W; x += 16) {
            const y = yBase + Math.sin(x * 0.028 + now * 0.018 + i) * (16 + i * 2) * (0.6 + tsunamiFactor);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      if (now < s.penaltyUntil && s.roundIdx >= 0) {
        const remain = (s.penaltyUntil - now) / rounds[s.roundIdx].penaltyMs;
        ctx.fillStyle = `rgba(255, 74, 74, ${0.14 + remain * 0.2})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      ctx.restore();
    };

    const loop = (now: number) => {
      if (!lastFrameRef.current) lastFrameRef.current = now;
      const dt = Math.min(40, now - lastFrameRef.current);
      lastFrameRef.current = now;
      update(dt, now);
      render(now);
      rafRef.current = requestAnimationFrame(loop);
    };

    canvas.addEventListener("click", handleCanvasClick);
    rafRef.current = requestAnimationFrame(loop);

    return () => {
      canvas.removeEventListener("click", handleCanvasClick);
      if (autoStartTimerRef.current !== null) window.clearTimeout(autoStartTimerRef.current);
      clearTutorialTimers();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [assets, clearTutorialTimers, endGame, handleCanvasClick, npcSay, npcSayMaybe, separateOverlapping, syncHud]);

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

  const onTopStartClick = useCallback(() => {
    if (stateRef.current.running) return;
    startTutorial();
  }, [startTutorial]);

  const currentRoundLimit = rounds[Math.max(0, roundDisplay - 1)]?.timeLimitSec ?? rounds[0].timeLimitSec;
  const timeRatio = Math.max(0, Math.min(1, timeDisplay / currentRoundLimit));
  const clearRatio = targetDisplay > 0 ? Math.max(0, Math.min(1, poppedDisplay / targetDisplay)) : 0;
  const timeUrgent = phase === "playing" && timeDisplay <= 10;
  const timeCritical = phase === "playing" && timeDisplay <= 5;

  const getIdleNpcLine = useCallback(
    (side: NpcSpeaker): string => {
      if (phase === "tutorial") {
        return side === "left" ? "설명 중이야." : `${Math.max(1, tutorialIndex + 1)}/${tutorialPages.length} 단계`;
      }
      if (phase === "playing") {
        if (timeCritical) return side === "left" ? "시간 거의 끝이야!" : "침착하게 속도 유지!";
        if (timeUrgent) return side === "left" ? "집중, 막판이야!" : "리듬 유지하면 돼!";
        return side === "left" ? `진행 ${poppedDisplay}/${targetDisplay}` : `점수 ${scoreDisplay}점`;
      }
      if (phase === "between") {
        return side === "left" ? "잠깐 숨 고르자." : "곧 다음 라운드 시작!";
      }
      if (phase === "ended") {
        return resultSuccess ? "완벽했어!" : "다시 하면 더 좋아질 거야!";
      }
      return side === "left" ? "준비되면 시작해!" : "버튼 누르면 바로 진행!";
    },
    [phase, poppedDisplay, resultSuccess, scoreDisplay, targetDisplay, timeCritical, timeUrgent, tutorialIndex]
  );

  return (
    <>
      <main className="mx-auto flex min-h-screen w-full max-w-[1240px] flex-col gap-3 p-4">
        <section className="flex min-w-0 flex-col gap-3">
          <section className="rounded-2xl border border-sky-100/20 bg-slate-950/68 p-4 backdrop-blur-sm">
            <div className="grid gap-3 md:grid-cols-[1.15fr_1.1fr_1fr]">
              <div className="rounded-xl border border-cyan-200/20 bg-[#06263f]/75 p-3">
                <div className="text-xs font-bold tracking-wide text-cyan-100/80">라운드 진행</div>
                <div className="mt-1 text-2xl font-extrabold text-white">{roundDisplay}/2 라운드</div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-blue-300 transition-all duration-300" style={{ width: `${clearRatio * 100}%` }} />
                </div>
                <div className="mt-1 text-sm font-semibold text-cyan-100">성공 {poppedDisplay}/{targetDisplay}</div>
              </div>

              <div className={`rounded-xl border p-3 ${timeUrgent ? "border-rose-300/60 bg-rose-900/30" : "border-cyan-200/20 bg-[#06263f]/75"}`}>
                <div className="text-xs font-bold tracking-wide text-cyan-100/80">남은 시간</div>
                <div className={`mt-1 text-4xl font-black ${timeUrgent ? "text-rose-200" : "text-cyan-100"} ${timeCritical ? "hud-time-critical" : ""}`}>{timeDisplay}s</div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${timeUrgent ? "bg-gradient-to-r from-rose-300 to-amber-300" : "bg-gradient-to-r from-cyan-300 to-emerald-300"}`}
                    style={{ width: `${timeRatio * 100}%` }}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-cyan-200/20 bg-[#06263f]/75 p-3">
                <div className="text-xs font-bold tracking-wide text-cyan-100/80">점수</div>
                <div className={`mt-1 text-4xl font-black text-amber-300 drop-shadow-[0_0_14px_rgba(255,212,125,0.45)] ${scorePulse ? "hud-score-pop" : ""}`}>{scoreDisplay}</div>
                {phase === "idle" || phase === "tutorial" ? (
                  <button
                    type="button"
                    onClick={onTopStartClick}
                    className="mt-2 w-full rounded-lg bg-cyan-300 px-3 py-2 text-sm font-semibold text-cyan-950 hover:brightness-105"
                  >
                    튜토리얼 시작
                  </button>
                ) : (
                  <div className="mt-2 text-sm font-semibold text-cyan-100/85">{hint || "숫자 순서를 유지해 콤보를 이어가!"}</div>
                )}
              </div>
            </div>
          </section>

          <section className="relative overflow-hidden rounded-2xl border border-sky-200/35 bg-[#021827]/95 shadow-2xl">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="block w-full"
              aria-label="방울 터뜨리기 게임 화면"
            />

            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(3,29,49,0)_42%,rgba(3,29,49,0.34)_100%)]" />

            {overlay.visible ? (
              <div className={`absolute inset-0 z-10 grid place-items-center p-3 ${overlay.kind === "result" ? "bg-slate-950/55 backdrop-blur-[2px]" : "bg-slate-950/40 backdrop-blur-[1px]"}`}>
                {overlay.kind === "result" ? (
                  <div className={`result-card relative w-full max-w-[520px] overflow-hidden rounded-2xl border p-6 text-center ${resultSuccess ? "border-emerald-200/60 bg-[#06273d]/96" : "border-rose-200/50 bg-[#2a1121]/94"}`}>
                    {resultSuccess ? (
                      <div className="pointer-events-none absolute inset-0 overflow-hidden">
                        {Array.from({ length: 10 }).map((_, idx) => (
                          <span
                            key={`confetti-${idx}`}
                            className="confetti-dot"
                            style={{ left: `${8 + idx * 8}%`, animationDelay: `${(idx % 5) * 0.11}s` }}
                          />
                        ))}
                      </div>
                    ) : null}
                    <div className={`relative text-4xl font-black tracking-tight ${resultSuccess ? "text-emerald-200" : "text-rose-200"}`}>{overlay.title}</div>
                    <div className="relative mt-4 text-sm font-bold text-cyan-100/85">최종 점수</div>
                    <div className={`relative mt-1 text-6xl font-black ${resultSuccess ? "text-amber-300" : "text-rose-200"}`}>{resultScore}</div>
                    <p className="relative mt-3 text-sm font-semibold text-sky-100/90">{overlay.text}</p>
                    <button type="button" onClick={onMainButtonClick} className="relative mt-6 rounded-lg bg-cyan-300 px-6 py-2 font-bold text-cyan-950 hover:brightness-105">
                      {overlay.button}
                    </button>
                  </div>
                ) : (
                  <div className="w-full max-w-[470px] rounded-xl border border-sky-200/25 bg-[#071c2d]/95 p-5 text-center">
                    <h1 className="mb-2 text-3xl font-black">{overlay.title}</h1>
                    <p className="mb-3 text-sm leading-relaxed text-sky-100/90">{overlay.text}</p>
                    {isTutorialPlaying ? (
                      <div className="mb-1 text-sm font-semibold text-cyan-200">
                        자동 진행 중... ({tutorialIndex + 1}/{tutorialPages.length})
                      </div>
                    ) : null}
                    {overlay.button ? (
                      <button type="button" onClick={onMainButtonClick} className="rounded-lg bg-cyan-300 px-3 py-2 font-semibold text-cyan-950 hover:brightness-105">
                        {overlay.button}
                      </button>
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}
          </section>
        </section>
      </main>

      <NpcPanel
        side="left"
        active={npc.side === "left"}
        name="산호 요정"
        line={npc.side === "left" ? npc.line : getIdleNpcLine("left")}
        imgSrc="/img/npc/npc1.gif"
        floatingClassName="pointer-events-none fixed bottom-2 left-5 z-30 hidden w-[290px] xl:flex 2xl:left-8"
      />

      <NpcPanel
        side="right"
        active={npc.side === "right"}
        name="해마 선생"
        line={npc.side === "right" ? npc.line : getIdleNpcLine("right")}
        imgSrc="/img/npc/npc2.gif"
        floatingClassName="pointer-events-none fixed bottom-2 right-5 z-30 hidden w-[290px] xl:flex 2xl:right-8"
      />
    </>
  );
}

type NpcPanelProps = {
  side: NpcSpeaker;
  active: boolean;
  name: string;
  line: string;
  imgSrc: string;
  floatingClassName?: string;
};

function NpcPanel({ side, active, name, line, imgSrc, floatingClassName }: NpcPanelProps) {
  const isImportant = /해일|시간|실수|성공|오버|클리어|라운드|콤보/.test(line);
  return (
    <aside className={`flex flex-col gap-2 ${side === "left" ? "items-start" : "items-end"} ${floatingClassName ?? ""}`}>
      <div
        className={`${isImportant ? "w-[250px]" : "w-[220px]"} rounded-2xl border border-cyan-100/45 bg-[#07233b]/72 p-3 backdrop-blur-[2px] transition-all duration-300 ${
          active
            ? "scale-[1.03] shadow-[0_0_26px_rgba(72,213,255,0.34)]"
            : "scale-100 shadow-[0_0_12px_rgba(72,213,255,0.16)]"
        }`}
      >
        <div className="mb-2 text-sm font-extrabold tracking-wide text-cyan-100">{name}</div>
        <div className={`${isImportant ? "min-h-[72px] text-[16px]" : "min-h-[54px] text-[14px]"} font-semibold leading-snug text-sky-50`}>{line}</div>
      </div>
      <div className={`mt-1 flex w-full overflow-visible ${side === "left" ? "justify-start" : "justify-end"}`}>
        <img
          src={imgSrc}
          alt={`${name} NPC`}
          className={`h-[250px] w-auto object-contain drop-shadow-[0_20px_35px_rgba(0,0,0,0.45)] transition-all duration-300 ${
            active ? "scale-[1.48] opacity-100 translate-y-0" : "scale-[1.4] opacity-86 translate-y-1"
          } ${side === "left" ? "origin-bottom-left" : "origin-bottom-right"}`}
        />
      </div>
    </aside>
  );
}

export default App;
