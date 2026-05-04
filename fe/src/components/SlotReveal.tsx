import { motion } from "framer-motion";
import { useCallback, useEffect, useRef } from "react";
import {
  unlock as unlockSlotSfx,
  tick as slotTick,
  stop as slotStopSfx,
  reveal as slotReveal,
} from "./slotSounds";
import { useVisibilityAwareTimeout } from "../lib/useVisibilityAwareTimeout";

// Vite는 public/* 경로를 그대로 서빙 → BASE_URL 접두 (sub-path 배포 호환).
// 1254×1254 PNG → 256×256 WebP lossless로 사전 변환됨 (scripts/optimize_slot_icons.mjs).
// variant: 'default'(원본 dark purple bg) | 'nuki'(투명 배경)
export type SlotIconVariant = "default" | "nuki";
export function slotIconUrl(
  name: string,
  variant: SlotIconVariant = "default",
): string {
  const suffix = variant === "nuki" ? "_nuki" : "";
  return `${import.meta.env.BASE_URL}slot_asset/${name}${suffix}.webp`;
}

// 게임별 메타 — GAME_LOAD payload의 gameType과 1:1.
// 게임 코드 → asset 파일명(lower_snake) 매핑. 새 게임 추가 시 동일 패턴으로 등록.
const GAME_FILES: Record<string, string> = {
  BULLET_DODGE: "bullet_dodge",
  MZ_TYPING: "mz_typing",
  WORD_MEMORY: "word_memory",
  CARROT_RAID: "carrot_raid",
  PLUM_BLOSSOM_SLASH: "plum_blossom_slash",
  DASH_DASH: "dash_dash",
  IN_THE_HEXAGON: "in_the_hexagon",
  BUBBLE_BOOM: "bubble_boom",
  MIRROR_TYPING: "mirror_typing",
  SPELL_CASTING: "spell_casting",
  PLAGUE_APOTHECARY: "plague_apothecary",
};

// 슬롯 결과물 제목/부제목/제작자 — 노션 게임 공식 명칭 + 한 줄 간단 설명 + 작성자.
// 영문 표기는 모두 한글로 통일.
const GAME_META: Record<
  string,
  { color: string; ko: string; desc: string; author: string }
> = {
  BULLET_DODGE: {
    color: "#ff6b6b",
    ko: "총알 피하기",
    desc: "사방에서 날아오는 총알을 피해 60초간 살아남기",
    author: "김민재",
  },
  MZ_TYPING: {
    color: "#a0d8f0",
    ko: "MZ 타자 배틀",
    desc: "제시된 MZ 문장을 빠르고 정확하게 따라치는 타자 배틀",
    author: "김채윤",
  },
  WORD_MEMORY: {
    color: "#c0a8ff",
    ko: "단어 외우기",
    desc: "비석에 새겨진 30개 단어를 외우고 양피지에 쓰기",
    author: "김민재",
  },
  CARROT_RAID: {
    color: "#ffa040",
    ko: "당근을 지켜라!",
    desc: "당근 훔치는 토끼를 잡는 뿅망치 게임",
    author: "이효은",
  },
  PLUM_BLOSSOM_SLASH: {
    color: "#ff80c0",
    ko: "매화일섬",
    desc: "이십사수매화검법으로 수련목을 정확히 베어 쌓아 올리기",
    author: "이효은",
  },
  DASH_DASH: {
    color: "#ffe080",
    ko: "대쉬 대쉬",
    desc: "우주복 입은 오리너구리가 UFO로 60초 버티는 리듬 액션",
    author: "배재유",
  },
  IN_THE_HEXAGON: {
    color: "#80b0ff",
    ko: "인 더 헥사곤",
    desc: "회전하는 다각형 벽을 피해 60초 동안 생존하는 음악 서바이벌",
    author: "배재유",
  },
  BUBBLE_BOOM: {
    color: "#80ffd0",
    ko: "버블 붐",
    desc: "바닷속에서 숫자 방울을 1번부터 순서대로 클릭해 터뜨리기",
    author: "정재민",
  },
  MIRROR_TYPING: {
    color: "#d0d0d0",
    ko: "미러 타자",
    desc: "거울에 비친 단어를 정/역순으로 입력. 마지막은 거울이 깨진다",
    author: "정재민",
  },
  SPELL_CASTING: {
    color: "#a070ff",
    ko: "스펠 캐스팅",
    desc: "4원소 룬(D/F/J/K) 시퀀스를 정확히 입력해 마법사가 영창하는 게임",
    author: "김민재",
  },
  PLAGUE_APOTHECARY: {
    color: "#8a1818",
    ko: "역병 약제사",
    desc: "1665 런던 대역병 약방 — 20초마다 바뀌는 TARGET dram 합에 맞춰 약병 묶음을 골라 처방전을 완성하라",
    author: "배재유",
  },
};

const POOL_TYPES = Object.keys(GAME_FILES);
const FALLBACK_ICON = ""; // 등록 안 된 gameType은 빈 셀로 표시

interface SlotRevealProps {
  gameType: string; // 최종 착지 게임 타입
  /** @deprecated BE의 gameTitle은 더 이상 사용 안 함. SlotReveal은 GAME_META의 desc만 표시. */
  gameTitle?: string;
  onComplete?: () => void; // 애니 종료 콜백 (선택)
  durationMs?: number; // 회전 시간 (기본 2800)
  iconVariant?: SlotIconVariant; // 'default' (원본 bg) | 'nuki' (투명)
  /**
   * 게임 시작 절대 epoch ms (BE의 scheduledStartAt). 도달 시점이 자체 duration보다
   * 빠르면 그 시점에 즉시 onComplete 발화 (슬롯 회전 중이어도 컷). 카운트다운/intro가
   * 잘리지 않게 하기 위함. null/undefined면 deadline 미적용.
   */
  deadlineMs?: number | null;
}

export default function SlotReveal({
  gameType,
  // gameTitle은 호환을 위해 받기만 하고 무시 (props rest로 흡수)
  onComplete,
  durationMs = 2800,
  iconVariant = "default",
  deadlineMs = null,
}: SlotRevealProps) {
  const meta = GAME_META[gameType] ?? {
    color: "#ffffff",
    ko: gameType,
    desc: "",
    author: "",
  };
  const finalFile = GAME_FILES[gameType];
  const finalIcon = finalFile
    ? slotIconUrl(finalFile, iconVariant)
    : FALLBACK_ICON;
  const poolIcons = POOL_TYPES.map((t) =>
    slotIconUrl(GAME_FILES[t], iconVariant),
  );

  // SFX 스케줄링 — 회전 tick / 각 릴 stop / 최종 reveal.
  // 각 릴의 (delay + duration) 시점에 stop SFX, 마지막 릴 종료 후 reveal.
  // 회전 동안은 80ms 간격으로 tick. unlock은 mount 직후 (브라우저 autoplay 정책 우회).
  useEffect(() => {
    unlockSlotSfx();

    // 릴 3개의 종료 시각 (REEL_DELAYS / REEL_DURATIONS와 동일하게 유지 필요)
    const reelEnds = [
      durationMs, // delay 0   + dur 0
      durationMs + 450, // delay 250 + (dur+200)
      durationMs + 900, // delay 500 + (dur+400)
    ];

    const timers: number[] = [];
    // 릴 stop SFX × 3
    reelEnds.forEach((t) => {
      timers.push(window.setTimeout(slotStopSfx, t));
    });
    // 회전 tick (마지막 릴 stop 직전까지)
    const tickInterval = window.setInterval(slotTick, 80);
    timers.push(
      window.setTimeout(() => clearInterval(tickInterval), reelEnds[2] - 60),
    );
    // reveal SFX — 마지막 릴 멈춘 직후
    timers.push(window.setTimeout(slotReveal, reelEnds[2] + 80));

    return () => {
      timers.forEach((id) => clearTimeout(id));
      clearInterval(tickInterval);
    };
  }, [durationMs]);

  // 마지막 릴 착지 = durationMs + 900ms. 그 후 3s 동안 결정된 게임 노출 (anticipation hold).
  // 탭 백그라운드 throttling 회피: wall-clock 기반 + visibilitychange catch-up.
  // deadlineMs가 자체 duration보다 빠르면 두 timer 중 먼저 발화하는 쪽이 onComplete 트리거.
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);
  const firedRef = useRef(false);
  const fireOnce = useCallback(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    onCompleteRef.current?.();
  }, []);
  useVisibilityAwareTimeout(fireOnce, durationMs + 900 + 3000);
  // deadline 별도 timer — scheduledStartAt 도달 시 슬롯 컷오프.
  // 백그라운드 탭이어도 visibilitychange 복귀 시점에 즉시 발화.
  useEffect(() => {
    if (deadlineMs == null) return;
    const compute = () => Math.max(0, deadlineMs - Date.now());
    let timeoutId = window.setTimeout(tryFire, compute());
    function tryFire() {
      if (firedRef.current) return;
      const remaining = compute();
      if (remaining <= 0) {
        fireOnce();
        return;
      }
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(tryFire, remaining);
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") tryFire();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [deadlineMs, fireOnce]);

  return (
    // viewport 전체에서 정중앙 — GamePage가 absolute로 띄우는 selecting motion.div와 협력.
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-10">
      <p className="text-white/50 tracking-[0.4em] text-base uppercase">
        다음 게임
      </p>

      <div className="flex gap-6">
        <Reel
          finalIcon={finalIcon}
          poolIcons={poolIcons}
          delayMs={0}
          durationMs={durationMs}
        />
        <Reel
          finalIcon={finalIcon}
          poolIcons={poolIcons}
          delayMs={250}
          durationMs={durationMs + 200}
        />
        <Reel
          finalIcon={finalIcon}
          poolIcons={poolIcons}
          delayMs={500}
          durationMs={durationMs + 400}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: (durationMs + 600) / 1000, duration: 0.4 }}
        className="flex flex-col items-center gap-3"
      >
        <p className="text-6xl font-bold" style={{ color: meta.color }}>
          {meta.ko}
        </p>
        {/* 부제목 = 게임 한 줄 설명. 가능한 한 줄에 보이도록 max-w 넓히고, 좁아지면 word-break: keep-all로
            한국어 어절 단위 줄바꿈 (글자 중간에 끊기지 않도록). */}
        {meta.desc && (
          <p
            className="text-white/65 text-base text-center max-w-2xl px-4 leading-relaxed"
            style={{ wordBreak: 'keep-all' }}
          >
            {meta.desc}
          </p>
        )}
        {/* 제작자 — 노션 작성자 표기 통일 */}
        {meta.author && (
          <p className="text-white/35 text-xs tracking-widest uppercase mt-1">
            by {meta.author}
          </p>
        )}
      </motion.div>
    </div>
  );
}

// ── 단일 릴 (수직 strip 회전) ─────────────────────────────
// 전체 슬롯이 화면 중앙에서 큼직하게 보이도록 셀 크기를 1.6배(96 → 160).
const ITEM_HEIGHT = 160;
const ICON_SIZE = 132; // 셀 160px 내부 132px (14px 패딩)
const STRIP_REPEAT = 14;

function Reel({
  finalIcon,
  poolIcons,
  delayMs,
  durationMs,
}: {
  finalIcon: string;
  poolIcons: string[];
  delayMs: number;
  durationMs: number;
}) {
  // 충분히 긴 strip + 마지막 칸을 finalIcon으로
  const strip = Array.from({ length: STRIP_REPEAT })
    .flatMap(() => poolIcons)
    .concat([finalIcon]);

  const targetY = -(strip.length - 1) * ITEM_HEIGHT;

  return (
    <div
      style={{
        width: 160,
        height: ITEM_HEIGHT,
        overflow: "hidden",
        background:
          "linear-gradient(180deg, rgba(40,30,60,0.95), rgba(20,16,32,0.98))",
        border: "3px solid rgba(170,140,255,0.5)",
        borderRadius: 18,
        boxShadow:
          "inset 0 0 36px rgba(0,0,0,0.7), 0 0 32px rgba(120,80,255,0.45)",
        position: "relative",
      }}
    >
      <motion.div
        initial={{ y: 0 }}
        animate={{ y: targetY }}
        transition={{
          delay: delayMs / 1000,
          duration: durationMs / 1000,
          ease: [0.18, 0.95, 0.22, 1], // 강한 ease-out
        }}
        style={{ display: "flex", flexDirection: "column" }}
      >
        {strip.map((icon, i) => (
          <div
            key={i}
            style={{
              height: ITEM_HEIGHT,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {icon ? (
              <img
                src={icon}
                alt=""
                width={ICON_SIZE}
                height={ICON_SIZE}
                draggable={false}
                style={{
                  width: ICON_SIZE,
                  height: ICON_SIZE,
                  imageRendering: "pixelated", // 도트 정합성 — bilinear 보간 차단
                  objectFit: "contain",
                  userSelect: "none",
                }}
              />
            ) : null}
          </div>
        ))}
      </motion.div>

      {/* 가운데 강조 라인 (slot 윈도우 표시) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.5) 0%, transparent 30%, transparent 70%, rgba(0,0,0,0.5) 100%)",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}
