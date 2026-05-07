// "우주 차원이동 웜홀" 전환 효과 — CSS only.
//
// 설계: 기존 SpaceBackground는 건드리지 않고 그 위에 부드러운 보라 portal만 띄움.
//   - atmospheric haze (외곽 보라 대기)
//   - twinkling 별 80개 + zoom wrapper (forward dolly perspective)
//   - 동심원 ring tunnel
//   - 동심원 halo (concentric, blackhole 둘러싼 보라/시안 ring)
//   - soft singularity (점진 페이드, 단절감 없음)
//   - final darken (다음 phase swap)
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useVisibilityAwareTimeout } from "../lib/useVisibilityAwareTimeout";

const WARP_SFX =
  "https://d2org2i71ujebd.cloudfront.net/common/portal_assets/warp.mp3";

interface PortalTransitionProps {
  durationMs?: number;
  onComplete?: () => void;
  /**
   * 게임 시작 절대 epoch ms (BE의 scheduledStartAt). 도달 시점이 자체 duration보다
   * 빠르면 그 시점에 즉시 onComplete 발화. null/undefined면 미적용.
   */
  deadlineMs?: number | null;
}

export default function PortalTransition({
  durationMs = 3000,
  onComplete,
  deadlineMs = null,
}: PortalTransitionProps) {
  // 흘러가는 별 — 별은 우주에 정지, 우리(카메라)가 앞으로 가속하며 별이 외곽으로 지나감.
  //   - 시작 위치를 viewport 곳곳에 분산 (중심 가까이부터 외곽까지) → 한 점에서 발사 X
  //   - 자기 자리에서 자기 각도 외곽으로 perspective 직선 이동
  //   - stagger로 끊임없이 새 별 등장 → 멀리서 새 별이 다가와 곁을 지나가는 인상
  const flyingStars = useMemo(() => {
    const starsCount = 130;
    const travelMin = 800;
    const travelMax = 1300;
    return Array.from({ length: starsCount }, () => ({
      angle: Math.random() * 360,
      // 12 ~ 60vmin 범위 — viewport 곳곳에 분산. 중심 근처 발사 인상 회피.
      startDistVmin: 12 + Math.random() * 48,
      delayMs: Math.random() * Math.max(0, durationMs - travelMin),
      travelMs: travelMin + Math.random() * (travelMax - travelMin),
      sizePx: 1 + Math.random() * 2.5,
    }));
  }, [durationMs]);

  // 희미한 둥근 빛 — 멀리 보이는 우주의 glow blob 6~8개. 매우 낮은 opacity로 subtle.
  const softLights = useMemo(
    () =>
      Array.from({ length: 7 }, () => {
        const colors = [
          "rgba(216, 180, 254, 0.18)", // 라벤더
          "rgba(168, 85, 247, 0.16)", // 보라
          "rgba(103, 232, 249, 0.14)", // 시안
          "rgba(255, 220, 200, 0.13)", // 따뜻한 흰
        ];
        return {
          leftPct: 8 + Math.random() * 84,
          topPct: 8 + Math.random() * 84,
          sizeVmin: 6 + Math.random() * 10,
          color: colors[Math.floor(Math.random() * colors.length)],
          fadeDelayMs: Math.random() * (durationMs * 0.3),
        };
      }),
    [durationMs],
  );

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
  useVisibilityAwareTimeout(fireOnce, durationMs);

  const mountTimeRef = useRef(Date.now());
  useEffect(() => {
    if (deadlineMs == null) return;
    const minEndAt = mountTimeRef.current + durationMs;
    const effectiveDeadline = Math.max(deadlineMs, minEndAt);
    const compute = () => Math.max(0, effectiveDeadline - Date.now());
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
  }, [deadlineMs, fireOnce, durationMs]);

  useEffect(() => {
    const a = new Audio(WARP_SFX);
    a.preload = "auto";
    a.volume = 0.5;
    const onError = () => {
      console.error(
        "[warp] audio error",
        a.error?.code,
        a.error?.message,
        WARP_SFX,
      );
    };
    a.addEventListener("error", onError);
    let cleanedUp = false;
    const retryHandlers: Array<() => void> = [];
    const tryPlay = () => {
      a.play().catch((e) => {
        console.warn("[warp] play() blocked/failed:", e?.name, e?.message);
        const retry = () => {
          if (cleanedUp) return;
          a.play().catch((err) =>
            console.warn("[warp] retry failed:", err?.name, err?.message),
          );
        };
        window.addEventListener("pointerdown", retry, { once: true });
        window.addEventListener("keydown", retry, { once: true });
        retryHandlers.push(
          () => window.removeEventListener("pointerdown", retry),
          () => window.removeEventListener("keydown", retry),
        );
      });
    };
    tryPlay();
    return () => {
      cleanedUp = true;
      retryHandlers.forEach((off) => off());
      a.removeEventListener("error", onError);
      a.pause();
      a.src = "";
    };
  }, []);

  return (
    <div className="absolute inset-0 z-50 pointer-events-none overflow-hidden">
      {/* (1) 외곽 atmospheric haze — 부드러운 보라 대기빛. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at center, rgba(140, 90, 220, 0.4) 0%, rgba(80, 45, 150, 0.32) 22%, rgba(40, 20, 90, 0.25) 38%, transparent 65%)",
          filter: "blur(40px)",
          animation: `wormhole-haze ${durationMs}ms ease-out forwards`,
          transformOrigin: "center",
        }}
      />

      {/* 희미한 둥근 빛 — 멀리 보이는 우주의 glow blob들. 매우 낮은 opacity로 subtle.
          반짝이듯 페이드 in/out. */}
      {softLights.map((g, i) => (
        <div
          key={`soft-${i}`}
          style={{
            position: "absolute",
            left: `${g.leftPct}%`,
            top: `${g.topPct}%`,
            width: `${g.sizeVmin}vmin`,
            height: `${g.sizeVmin}vmin`,
            borderRadius: "50%",
            background: `radial-gradient(circle at center, ${g.color} 0%, transparent 70%)`,
            filter: "blur(18px)",
            mixBlendMode: "screen",
            transform: "translate(-50%, -50%)",
            opacity: 0,
            animation: `soft-glow ${durationMs}ms ${g.fadeDelayMs}ms ease-in-out forwards`,
            willChange: "opacity",
          }}
        />
      ))}

      {/* 흘러가는 별 — 각자 자기 각도로 중심 → 외곽 viewport 너머까지 직선 이동.
          stagger된 delay로 끊임없이 새 별이 등장 → 연속적인 별 흐름. */}
      {flyingStars.map((s, i) => (
        <div
          key={`fly-${i}`}
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: 0,
            height: 0,
            transform: `rotate(${s.angle}deg)`,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: `${-s.sizePx / 2}px`,
              top: `${s.startDistVmin}vmin`,
              width: `${s.sizePx}px`,
              height: `${s.sizePx}px`,
              borderRadius: "50%",
              background: "rgba(255, 255, 255, 0.95)",
              boxShadow: "0 0 5px 1px rgba(255, 255, 255, 0.5)",
              opacity: 0,
              animation: `star-fly ${s.travelMs}ms ${s.delayMs}ms cubic-bezier(0.4, 0, 0.85, 0.4) forwards`,
              willChange: "transform, opacity",
            }}
          />
        </div>
      ))}

      {/* (2) 동심원 ring tunnel — 보라/시안 ring 여러 겹. screen blend + blur. */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: "120vmin",
          height: "120vmin",
          borderRadius: "50%",
          background:
            "radial-gradient(circle at center, transparent 0%, transparent 8%, rgba(168, 85, 247, 0.45) 14%, rgba(168, 85, 247, 0) 19%, rgba(103, 232, 249, 0.32) 24%, rgba(103, 232, 249, 0) 30%, rgba(168, 85, 247, 0.22) 38%, transparent 55%)",
          filter: "blur(14px)",
          mixBlendMode: "screen",
          transform: "translate(-50%, -50%)",
          animation: `wormhole-rings ${durationMs}ms cubic-bezier(0.45, 0, 0.95, 0.45) forwards`,
          transformOrigin: "center",
        }}
      />

      {/* 검정 vignette — 정의된 "hole"이 아니라 zoom 진행 중에 자연스럽게 emerge하는 부드러운 어둠.
          작은 점에서 시작 → viewport를 가득 채우도록 grow → "저 멀리 검정 한 점으로 빨려간다" 인상.
          edge가 sharp하지 않게 heavy blur + 점진 alpha gradient로 어둠이 스며들듯 표현. */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: "70vmin",
          height: "70vmin",
          borderRadius: "50%",
          background:
            "radial-gradient(circle at center, rgba(0,0,0,0.92) 0%, rgba(0,0,0,0.7) 30%, rgba(0,0,0,0.4) 55%, rgba(15,8,35,0.18) 75%, transparent 100%)",
          filter: "blur(24px)",
          transform: "translate(-50%, -50%) scale(0.04)",
          animation: `dark-approach ${durationMs}ms cubic-bezier(0.45, 0, 0.95, 0.45) forwards`,
          transformOrigin: "center",
        }}
      />

      {/* 마지막 darken — 다음 phase로 완전 검정 swap. */}
      <div
        className="absolute inset-0 bg-black"
        style={{
          animation: `wormhole-darken ${durationMs}ms ease-in forwards`,
        }}
      />

      <style>{`
        @keyframes wormhole-haze {
          0%   { opacity: 0; transform: scale(0.35); }
          100% { opacity: 1; transform: scale(1.4); }
        }
        /* 빠르게 — 모든 핵심 motion이 60~70% 시점에 폭발적으로 완료, 끝부분은 후속 처리 + fade.
           대형 끝값으로 격렬한 차원이동 가속감. */
        @keyframes wormhole-rings {
          0%   { transform: translate(-50%, -50%) scale(0.1); opacity: 0; }
          65%  { transform: translate(-50%, -50%) scale(4.5); opacity: 1; }
          100% { transform: translate(-50%, -50%) scale(6); opacity: 1; }
        }
        @keyframes dark-approach {
          0%   { transform: translate(-50%, -50%) scale(0.04); opacity: 0; }
          10%  { opacity: 0.75; }
          60%  { transform: translate(-50%, -50%) scale(7); opacity: 1; }
          100% { transform: translate(-50%, -50%) scale(11); opacity: 1; }
        }
        @keyframes wormhole-darken {
          0%, 70% { opacity: 0; }
          100%    { opacity: 1; }
        }
        /* 별 — 자기 각도로 중심 가까운 시작 위치(top: startDistVmin)에서 viewport 밖(translateY 130vmax)까지 직선 이동.
           ease-in으로 후반 가속 → 우주선이 다가갈수록 별이 더 빠르게 지나가는 perspective.
           opacity는 짧게 fade in → 길게 유지 → 화면 밖 직전 fade out. */
        @keyframes star-fly {
          0%   { transform: translateY(0); opacity: 0; }
          15%  { opacity: 1; }
          85%  { opacity: 1; }
          100% { transform: translateY(130vmax); opacity: 0; }
        }
        /* 희미한 빛 — 부드럽게 fade in 후 거의 그대로 유지하다 마지막에 fade out. */
        @keyframes soft-glow {
          0%   { opacity: 0; }
          25%  { opacity: 0.85; }
          70%  { opacity: 1; }
          100% { opacity: 0; }
        }
        @keyframes warp-twinkle {
          0%, 100% { opacity: 0.35; }
          50%      { opacity: 1; }
        }
      `}</style>
    </div>
  );
}
