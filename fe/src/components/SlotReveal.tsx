import { motion } from "framer-motion";
import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import {
  unlock as unlockSlotSfx,
  tick as slotTick,
  stop as slotStopSfx,
  reveal as slotReveal,
} from "./slotSounds";
import { useVisibilityAwareTimeout } from "../lib/useVisibilityAwareTimeout";
import { GAME_META } from "./gameMeta";
import "./SlotReveal.css";

// 슬롯 아이콘은 CloudFront(common/slot_asset/)에서 서빙.
// 1254×1254 PNG → 256×256 WebP lossless로 사전 변환됨 (scripts/optimize_slot_icons.mjs).
// variant: 'default'(원본 dark purple bg) | 'nuki'(투명 배경)
//
// 예외: ELEMENT_CLASH는 common/slot_asset이 아닌 element/ 폴더에 PNG 1종만 업로드됨.
//   variant 분기 없이 동일 이미지 반환.
export type SlotIconVariant = "default" | "nuki";
export function slotIconUrl(
  name: string,
  variant: SlotIconVariant = "default",
): string {
  if (name === "element_clash") {
    return "https://d2org2i71ujebd.cloudfront.net/element/slot-logo.png";
  }
  const suffix = variant === "nuki" ? "_nuki" : "";
  return `https://d2org2i71ujebd.cloudfront.net/common/slot_asset/${name}${suffix}.webp`;
}


// gameAssetPreload에서 slot icon preload용으로 import. 같은 매핑 두 군데서 유지하지 않기 위해 export.
export const GAME_FILES: Record<string, string> = {
// DRAWING은 예외적으로 camelCase 파일명 (drawAI) — S3에 그 이름으로 업로드됨.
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
  FROG_HOP: "frog_hop",
  RA_FALL: "ra_fall",
  ELEMENT_CLASH: "element_clash",
  DRAWING: "drawAI",
  DRILL_DOWN: "drill_down",
};

// GAME_META는 별도 파일(gameMeta.ts)로 분리되어 다른 컴포넌트에서도 재사용.
// (별도 import 위쪽으로 옮김)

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
  durationMs = 2400,
  iconVariant = "default",
  deadlineMs = null,
}: SlotRevealProps) {
  const meta = GAME_META[gameType] ?? {
    color: "#ffffff",
    ko: gameType,
    desc: "",
    author: "",
  };
  // poolIcons / finalIcon은 iconVariant·gameType이 안 바뀌면 동일.
  // useMemo로 안정 참조 → Reel 자식이 React.memo로 props referential equality 통과해 재렌더 차단.
  const finalIcon = useMemo(() => {
    const file = GAME_FILES[gameType];
    return file ? slotIconUrl(file, iconVariant) : FALLBACK_ICON;
  }, [gameType, iconVariant]);
  const poolIcons = useMemo(
    () => POOL_TYPES.map((t) => slotIconUrl(GAME_FILES[t], iconVariant)),
    [iconVariant],
  );

  // 디코드 프리워밍 — preload(HTTP)는 이미 GAME_LOAD 시점에 했지만 디코드된 비트맵은 캐시 안 됨.
  // mount 직후 Image.decode() Promise를 모든 아이콘에 동시 요청하면 디코더 thread가 백그라운드에서
  // 미리 처리. 첫 reel paint 시 main thread는 디코드 큐 backlog 없이 즉시 합성 가능.
  // 실패는 무해(이미지 자체는 어차피 기본 path로 로드됨).
  useEffect(() => {
    const all = [...poolIcons, finalIcon].filter(Boolean);
    const promises = all.map((src) => {
      const img = new Image();
      img.src = src;
      return img.decode().catch(() => undefined);
    });
    void Promise.all(promises);
  }, [poolIcons, finalIcon]);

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

  // 마지막 릴 착지 = durationMs + 900ms. 그 후 7s 동안 결정된 게임 노출 (anticipation hold).
  // 피드백: 결과창 너무 빨리 넘어감 → hold 3s → 5.5s → 7s로 확장. portal duration 1.5s 단축 분량을
  // 슬롯에 흡수해 총 wait 동일 (사용자에게 게임명/설명 인지 시간 더 길게 제공).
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
  useVisibilityAwareTimeout(fireOnce, durationMs + 900 + 7000);
  // deadline 별도 timer — scheduledStartAt 도달 시 슬롯 컷오프.
  // ⚠ 최소 보호 시간 — 마지막 릴 착지(durationMs+900) + 결과 인지 시간(4300ms) = 안 끝났으면 deadline도 대기.
  // 피드백 반영: 결과 인지 시간 800ms → 2800ms → 4300ms (portal 단축분 흡수, BE deadline 타이트해도 결과 안 잘림).
  const mountAtRef = useRef(Date.now());
  const MIN_REVEAL_MS = durationMs + 900 + 4300;
  useEffect(() => {
    if (deadlineMs == null) return;
    const dl = deadlineMs;  // narrow non-null
    const minFireAt = mountAtRef.current + MIN_REVEAL_MS;
    const compute = () => Math.max(0, Math.max(dl, minFireAt) - Date.now());
    let timeoutId = window.setTimeout(tryFire, compute());
    function tryFire() {
      if (firedRef.current) return;
      const now = Date.now();
      // deadline + 최소 reveal 둘 다 지나야 fire
      if (now >= dl && now >= minFireAt) {
        fireOnce();
        return;
      }
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(tryFire, compute());
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") tryFire();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [deadlineMs, fireOnce, MIN_REVEAL_MS]);

  // 마지막 릴 착지 직후 reveal 글로우/스파클 폭발 타이밍 (motion delay에 사용)
  const revealDelaySec = (durationMs + 900) / 1000;

  return (
    // viewport 전체에서 정중앙 — GamePage가 absolute로 띄우는 selecting motion.div와 협력.
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-10 overflow-hidden">
      {/* 우주 배경 별 트윙클 — 12개 랜덤 위치에 작은 점이 깜빡임 */}
      <CosmicTwinkles />

      {/* 상단 라벨 — 양쪽 별 (CSS spin) */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="flex items-center gap-4"
      >
        <span className="slot-label-star">✦</span>
        <p className="text-purple-200/70 tracking-[0.5em] text-sm uppercase font-medium">
          다음 차원은...
        </p>
        <span className="slot-label-star" style={{ animationDelay: "-2s" }}>
          ✦
        </span>
      </motion.div>

      {/* 슬롯 프레임: 보라 글로우 후광 + 슬롯 머신 LED 스트립 (CSS-only) */}
      <div className="relative">
        {/* 정적 후광 — opacity 호흡만 */}
        <div className="slot-halo" />
        {/* 슬롯 머신 LED 스트립 — 위/아래 LED 라이트가 좌→우로 흘러가는 마키 */}
        <div className="slot-led-strip slot-led-strip--top" aria-hidden />
        <div className="slot-led-strip slot-led-strip--bottom" aria-hidden />
        {/* 코인 쏟아짐 — ✦이 슬롯 영역 위에서 떨어지듯 흘러내림 (10개, 랜덤 위치/딜레이) */}
        {[
          { left: "8%", delay: "-0.3s" },
          { left: "20%", delay: "-1.5s" },
          { left: "32%", delay: "-2.7s" },
          { left: "45%", delay: "-0.9s" },
          { left: "55%", delay: "-3.6s" },
          { left: "65%", delay: "-2.1s" },
          { left: "75%", delay: "-0.6s" },
          { left: "88%", delay: "-3s" },
          { left: "15%", delay: "-4.2s" },
          { left: "70%", delay: "-1.2s" },
        ].map((coin, i) => (
          <span
            key={`coin-${i}`}
            className="slot-coin"
            style={{
              left: coin.left,
              top: "-12px",
              animationDelay: coin.delay,
            }}
          >
            ✦
          </span>
        ))}
        {/* 4모서리 ✦ 마크 — stagger 펄스 */}
        <span
          className="slot-corner-mark"
          style={{ left: -10, top: -10, animationDelay: "0s" }}
        >
          ✦
        </span>
        <span
          className="slot-corner-mark"
          style={{ right: -10, top: -10, animationDelay: "-0.6s" }}
        >
          ✦
        </span>
        <span
          className="slot-corner-mark"
          style={{ left: -10, bottom: -10, animationDelay: "-1.2s" }}
        >
          ✦
        </span>
        <span
          className="slot-corner-mark"
          style={{ right: -10, bottom: -10, animationDelay: "-1.8s" }}
        >
          ✦
        </span>
        {/* 하단 라이트 바 — 호흡 */}
        <div className="slot-underline" />
        {/* 슬롯 주변 떠다니는 별가루 8개 (translate-only, GPU) */}
        <span
          className="slot-stardust"
          style={{ left: "-30px", top: "60%", animationDelay: "0s" }}
        />
        <span
          className="slot-stardust"
          style={{ left: "-50px", top: "30%", animationDelay: "-2.5s" }}
        />
        <span
          className="slot-stardust"
          style={{ left: "10%", top: "-30px", animationDelay: "-1s" }}
        />
        <span
          className="slot-stardust"
          style={{ left: "60%", top: "-50px", animationDelay: "-4s" }}
        />
        <span
          className="slot-stardust"
          style={{ right: "-40px", top: "20%", animationDelay: "-3s" }}
        />
        <span
          className="slot-stardust"
          style={{ right: "-30px", top: "70%", animationDelay: "-5.5s" }}
        />
        <span
          className="slot-stardust"
          style={{ left: "30%", bottom: "-40px", animationDelay: "-2s" }}
        />
        <span
          className="slot-stardust"
          style={{ left: "70%", bottom: "-30px", animationDelay: "-6s" }}
        />
        <div className="relative flex gap-6 p-4 rounded-[24px] bg-black/40 border border-purple-300/20">
          <Reel
            finalIcon={finalIcon}
            poolIcons={poolIcons}
            delayMs={0}
            durationMs={durationMs}
            landDelaySec={durationMs / 1000}
          />
          <Reel
            finalIcon={finalIcon}
            poolIcons={poolIcons}
            delayMs={250}
            durationMs={durationMs + 200}
            landDelaySec={(250 + durationMs + 200) / 1000}
          />
          <Reel
            finalIcon={finalIcon}
            poolIcons={poolIcons}
            delayMs={500}
            durationMs={durationMs + 400}
            landDelaySec={(500 + durationMs + 400) / 1000}
          />
        </div>
      </div>

      {/* 결과 패널 reveal — 큰 스파클 펄스 + 글로우 텍스트 */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: revealDelaySec, duration: 0.4 }}
        className="relative flex flex-col items-center gap-3"
      >
        {/* 타이틀 뒤 스파클 — 4방향 작은 ✦ 펄스 */}
        <SparkleBurst delaySec={revealDelaySec + 0.05} color={meta.color} />
        <p
          className="text-6xl font-bold relative"
          style={{
            color: meta.color,
            textShadow: `0 0 24px ${meta.color}80, 0 0 48px ${meta.color}40, 0 2px 4px rgba(0,0,0,0.5)`,
          }}
        >
          {meta.ko}
        </p>
        {/* 그라디언트 underline — 양쪽 페이드 */}
        <motion.div
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ delay: revealDelaySec + 0.15, duration: 0.5 }}
          className="h-px w-64 origin-center"
          style={{
            background: `linear-gradient(to right, transparent 0%, ${meta.color} 50%, transparent 100%)`,
            boxShadow: `0 0 8px ${meta.color}80`,
          }}
        />
        {/* 부제목 = 게임 한 줄 설명. 가능한 한 줄에 보이도록 max-w 넓히고, 좁아지면 word-break: keep-all로
            한국어 어절 단위 줄바꿈 (글자 중간에 끊기지 않도록). */}
        {meta.desc && (
          <p
            className="text-white/65 text-base text-center max-w-2xl px-4 leading-relaxed"
            style={{ wordBreak: "keep-all" }}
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

// ── 우주 트윙클 + 큰 ✦ 스파클 — 모두 CSS @keyframes (transform/opacity만, paint 없음) ─────
// 작은 점 16개 (트윙클) + 중간 ✦ 별 6개 (큰 회전 스파클).
// framer-motion 미사용 — 100명 동시 시청에도 부담 없음.
const TWINKLE_POSITIONS: Array<{ left: string; top: string; delay: string }> = [
  { left: "8%", top: "12%", delay: "0s" },
  { left: "18%", top: "78%", delay: "-0.4s" },
  { left: "28%", top: "32%", delay: "-0.8s" },
  { left: "12%", top: "55%", delay: "-1.2s" },
  { left: "76%", top: "18%", delay: "-0.2s" },
  { left: "88%", top: "62%", delay: "-0.6s" },
  { left: "82%", top: "38%", delay: "-1.0s" },
  { left: "92%", top: "82%", delay: "-0.3s" },
  { left: "5%", top: "88%", delay: "-0.9s" },
  { left: "70%", top: "88%", delay: "-1.3s" },
  { left: "52%", top: "8%", delay: "-0.5s" },
  { left: "48%", top: "92%", delay: "-1.1s" },
  { left: "32%", top: "65%", delay: "-1.5s" },
  { left: "62%", top: "30%", delay: "-1.7s" },
  { left: "20%", top: "20%", delay: "-2.0s" },
  { left: "80%", top: "75%", delay: "-2.2s" },
];
const BIG_SPARKLE_POSITIONS: Array<{
  left: string;
  top: string;
  delay: string;
  size: number;
}> = [
  { left: "10%", top: "20%", delay: "0s", size: 18 },
  { left: "85%", top: "15%", delay: "-1.2s", size: 22 },
  { left: "92%", top: "55%", delay: "-2.0s", size: 16 },
  { left: "6%", top: "70%", delay: "-0.8s", size: 20 },
  { left: "78%", top: "85%", delay: "-2.6s", size: 18 },
  { left: "22%", top: "88%", delay: "-1.6s", size: 14 },
];

// 모든 위치/딜레이가 상수라 props 없음 → memo로 한 번 렌더 후 영구 캐시.
const CosmicTwinkles = memo(function CosmicTwinkles() {
  return (
    <div aria-hidden className="slot-twinkles">
      {TWINKLE_POSITIONS.map((pos, i) => (
        <span
          key={`tw-${i}`}
          className="slot-twinkle"
          style={{ left: pos.left, top: pos.top, animationDelay: pos.delay }}
        />
      ))}
      {BIG_SPARKLE_POSITIONS.map((pos, i) => (
        <span
          key={`sp-${i}`}
          className="slot-sparkle"
          style={{
            left: pos.left,
            top: pos.top,
            fontSize: pos.size,
            animationDelay: pos.delay,
          }}
        >
          ✦
        </span>
      ))}
    </div>
  );
});

// ── 타이틀 reveal 시 4방향 ✦ 폭발 — CSS @keyframes (1회만 실행) ─────────
const SparkleBurst = memo(function SparkleBurst({
  delaySec,
  color,
}: {
  delaySec: number;
  color: string;
}) {
  const positions: Array<React.CSSProperties & { id: string }> = [
    { id: "tl", left: "-8%", top: "10%" },
    { id: "tr", right: "-8%", top: "10%" },
    { id: "bl", left: "-4%", bottom: "10%" },
    { id: "br", right: "-4%", bottom: "10%" },
    { id: "top", left: "50%", top: "-30%", transform: "translateX(-50%)" },
  ];
  return (
    <>
      {positions.map((pos, i) => {
        const { id, ...style } = pos;
        return (
          <span
            key={id}
            className="slot-burst"
            style={
              {
                ...style,
                "--burst-color": color,
                animationDelay: `${delaySec + i * 0.06}s`,
              } as React.CSSProperties
            }
          >
            ✦
          </span>
        );
      })}
    </>
  );
});

// ── 단일 릴 (수직 strip 회전) ─────────────────────────────
// 전체 슬롯이 화면 중앙에서 큼직하게 보이도록 셀 크기를 1.6배(96 → 160).
const ITEM_HEIGHT = 160;
const ICON_SIZE = 132; // 셀 160px 내부 132px (14px 패딩)
// 14 → 8: viewport는 1셀(160px)만 보이고 ease-out 후반부에 거의 정지해 있어
// 시각 차이 없음. DOM 노드 약 50% 감소 → mount layout/decode 비용 절반.
const STRIP_REPEAT = 8;

const ReelImpl = ({
  finalIcon,
  poolIcons,
  delayMs,
  durationMs,
  landDelaySec,
}: {
  finalIcon: string;
  poolIcons: string[];
  delayMs: number;
  durationMs: number;
  landDelaySec: number;
}) => {
  // strip은 props 안 바뀌면 동일 — useMemo로 동일 참조 유지해 motion.div 자식 키 안정.
  // 부모(SlotReveal)가 finalIcon/poolIcons를 useMemo로 안정시켰으므로 여기 useMemo도 hit률 높음.
  const strip = useMemo(
    () =>
      Array.from({ length: STRIP_REPEAT })
        .flatMap(() => poolIcons)
        .concat([finalIcon]),
    [poolIcons, finalIcon],
  );

  const targetY = -(strip.length - 1) * ITEM_HEIGHT;

  return (
    <div
      style={{
        width: 160,
        height: ITEM_HEIGHT,
        overflow: "hidden",
        // 단색 우주 보라 — 그라디언트 다단 제거해서 아이콘이 깔끔하게 떠 보이게.
        background: "rgba(28,18,52,0.92)",
        border: "1px solid rgba(196,181,253,0.35)",
        borderRadius: 26,
        // 외부 글로우만 부드럽게 — 안쪽 inset 그림자/하이라이트는 빛이 잘려 보이는 원인이라 제거.
        boxShadow:
          "0 0 24px rgba(168,140,255,0.28), 0 4px 12px rgba(20,12,40,0.5)",
        position: "relative",
      }}
    >
      {/* 릴 stop 시점 글로우 펄스 — radial-gradient + opacity 0→1→0 (CSS 1회) */}
      <div
        aria-hidden
        className="slot-reel-landing-flash"
        style={{ animationDelay: `${landDelaySec}s` }}
      />
      {/* 릴 stop 시점 ✦ 튀어오름 — CSS 1회 */}
      <span
        aria-hidden
        className="slot-reel-pop"
        style={{ animationDelay: `${landDelaySec}s` }}
      >
        ✦
      </span>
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
                // decoding=async: 디코드를 다른 thread로 위임해 mount 시 main thread block 최소화.
                // loading=eager: lazy 추론 차단 — strip 셀은 transform으로 이동해 viewport에 들어오므로
                //                lazy로 두면 회전 중 첫 진입 프레임에 디코드 spike 발생.
                decoding="async"
                loading="eager"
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

      {/* 가운데 강조 — 위/아래는 부드럽게 어둡고 정중앙은 살짝 라일락 빛 (슬롯 윈도우 + 코스믹 비뇨트) */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(20,12,40,0.55) 0%, transparent 28%, transparent 72%, rgba(20,12,40,0.55) 100%), " +
            "radial-gradient(ellipse at center, rgba(196,181,253,0.08) 0%, transparent 55%)",
          pointerEvents: "none",
          borderRadius: 26,
        }}
      />
    </div>
  );
};

// React.memo: 부모 SlotReveal이 re-render돼도 props(finalIcon/poolIcons는 useMemo 안정,
// delayMs/durationMs/landDelaySec은 상수성)가 동일하면 Reel 자체 + strip 224개 자식 재렌더 차단.
// poolIcons array reference 바뀜 = iconVariant 변경 시뿐 → 실질적으로 mount 후 재렌더 0회.
const Reel = memo(ReelImpl);
