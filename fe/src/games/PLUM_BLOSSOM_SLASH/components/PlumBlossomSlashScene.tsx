import { memo, useEffect, useRef } from "react";
import type { CSSProperties, MutableRefObject, RefObject } from "react";
import { PLUM_BLOSSOM_ASSETS } from "../assets";
import { PLUM_BLOSSOM_WORLD } from "../config";
import type {
  ActivePlatformMotionState,
  DiscipleMotionState,
  DisciplePose,
  FloatingText,
  PlatformEntity,
  PlumBlossomSlashSnapshot,
} from "../types";

function toScenePositionX(x: number) {
  return `${(x / PLUM_BLOSSOM_WORLD.width) * 100}%`;
}

function toScenePositionYRelative(y: number, focusY: number) {
  return `${((y - focusY) / PLUM_BLOSSOM_WORLD.height) * 100}%`;
}

function platformStyle(
  platform: PlatformEntity,
  focusY: number,
): CSSProperties {
  return {
    left: toScenePositionX(platform.centerX),
    bottom: toScenePositionYRelative(platform.y, focusY),
    width: `${(platform.width / PLUM_BLOSSOM_WORLD.width) * 100}%`,
    height: `${(platform.height / PLUM_BLOSSOM_WORLD.height) * 100}%`,
  };
}

function floatingTextStyle(text: FloatingText, focusY: number): CSSProperties {
  const progress = Math.min(
    (performance.now() - text.createdAt) / text.duration,
    1,
  );
  return {
    left: toScenePositionX(text.x),
    bottom: toScenePositionYRelative(text.y, focusY),
    opacity: 1 - progress,
    transform: `translate(-50%, 0) scale(${1 - progress * 0.12})`,
  };
}

function BambooPlatform({
  platform,
  focusY,
  style,
}: {
  platform: PlatformEntity;
  focusY: number;
  style?: CSSProperties;
}) {
  const span = platform.textureSpan > 0 ? platform.textureSpan : 1;
  const sizeX = (100 / span).toFixed(3);
  const positionX =
    span < 1 ? ((platform.textureOffset / (1 - span)) * 100).toFixed(3) : "0";

  return (
    <div
      className="absolute -translate-x-1/2"
      style={{
        ...platformStyle(platform, focusY),
        backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
        backgroundSize: `${sizeX}% 100%`,
        backgroundPosition: `${positionX}% center`,
        backgroundRepeat: "no-repeat",
        ...style,
      }}
    />
  );
}

function resolveDiscipleFrame(motion: DisciplePose, now: number) {
  const elapsed = now - motion.stateSince;
  if (motion.state === "slash") {
    if (elapsed < PLUM_BLOSSOM_WORLD.discipleSlashReadyDuration) {
      return PLUM_BLOSSOM_ASSETS.slashReady;
    }
    if (
      elapsed <
      PLUM_BLOSSOM_WORLD.discipleSlashReadyDuration +
        PLUM_BLOSSOM_WORLD.discipleSlashStartDuration
    ) {
      return PLUM_BLOSSOM_ASSETS.slashStart;
    }
    return PLUM_BLOSSOM_ASSETS.slashMain;
  }
  if (motion.state === "recover") {
    return PLUM_BLOSSOM_ASSETS.slashFinish;
  }
  if (motion.state === "falling") {
    return PLUM_BLOSSOM_ASSETS.slashMain;
  }
  return PLUM_BLOSSOM_ASSETS.playerIdle;
}

const ImperativeMotionLayer = memo(function ImperativeMotionLayer({
  activeMotionRef,
  discipleMotionRef,
  viewportRef,
  renderTickRef,
}: {
  activeMotionRef: MutableRefObject<ActivePlatformMotionState | null>;
  discipleMotionRef: MutableRefObject<DiscipleMotionState>;
  viewportRef: RefObject<HTMLDivElement | null>;
  renderTickRef: MutableRefObject<(() => void) | null>;
}) {
  const platformWrapperRef = useRef<HTMLDivElement | null>(null);
  const platformRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const preloadedFramesRef = useRef<HTMLImageElement[] | null>(null);
  const viewportSizeRef = useRef({ width: 0, height: 0 });

  // disciple 5프레임을 mount 시 preload + decode → 첫 슬래시부터 깜빡임 없이 즉시 표시.
  // 콘텐츠 해시 URL이라 production에선 immutable 캐시 적중, dev에선 304 conditional GET이지만
  // 미리 해당 요청을 다 끝내놓으므로 슬래시 도중 추가 네트워크 호출 안 일어남.
  useEffect(() => {
    const urls = [
      PLUM_BLOSSOM_ASSETS.playerIdle,
      PLUM_BLOSSOM_ASSETS.slashReady,
      PLUM_BLOSSOM_ASSETS.slashStart,
      PLUM_BLOSSOM_ASSETS.slashMain,
      PLUM_BLOSSOM_ASSETS.slashFinish,
    ];
    const imgs = urls.map((url) => {
      const img = new Image();
      img.src = url;
      void img.decode().catch(() => undefined);
      return img;
    });
    preloadedFramesRef.current = imgs;
    return () => {
      preloadedFramesRef.current = null;
    };
  }, []);

  useEffect(() => {
    const viewportNode = viewportRef.current;
    if (!viewportNode) {
      return;
    }

    const updateViewportSize = () => {
      viewportSizeRef.current = {
        width: viewportNode.clientWidth,
        height: viewportNode.clientHeight,
      };
    };

    updateViewportSize();

    const observer = new ResizeObserver(() => {
      updateViewportSize();
    });
    observer.observe(viewportNode);

    return () => {
      observer.disconnect();
    };
  }, [viewportRef]);

  useEffect(() => {
    let lastPlatformWidth = -1;
    let lastPlatformHeight = -1;
    let lastPlatformOpacity = "";
    let lastWrapperTransform = "";
    let lastPlayerWidth = -1;
    let lastPlayerHeight = -1;
    let lastDiscipleTransform = "";
    let lastDiscipleSrc = "";

    let currentAnimation: Animation | null = null;
    let animatedPlatformId: string | null = null;
    let animatedViewportWidth = 0;

    const update = () => {
      const wrapperNode = platformWrapperRef.current;
      const platformNode = platformRef.current;
      const discipleNode = containerRef.current;
      const imageNode = imageRef.current;
      const activeMotion = activeMotionRef.current;
      const discipleMotion = discipleMotionRef.current;
      const { width, height } = viewportSizeRef.current;

      if (
        !wrapperNode ||
        !platformNode ||
        !discipleNode ||
        !imageNode ||
        width <= 0 ||
        height <= 0
      ) {
        return;
      }

      if (activeMotion) {
        const platformWidth =
          (activeMotion.width / PLUM_BLOSSOM_WORLD.width) * width;
        const platformHeight =
          (activeMotion.height / PLUM_BLOSSOM_WORLD.height) * height;
        const minXPx =
          (activeMotion.boundsMinX / PLUM_BLOSSOM_WORLD.width) * width -
          platformWidth / 2;
        const maxXPx =
          (activeMotion.boundsMaxX / PLUM_BLOSSOM_WORLD.width) * width -
          platformWidth / 2;
        const bottom =
          ((activeMotion.y - activeMotion.focusY) / PLUM_BLOSSOM_WORLD.height) *
          height;
        const wrapperY =
          height -
          bottom -
          platformHeight +
          (activeMotion.state === "spawning" ? 18 : 0);

        if (platformWidth !== lastPlatformWidth) {
          platformNode.style.width = `${platformWidth}px`;
          lastPlatformWidth = platformWidth;
        }
        if (platformHeight !== lastPlatformHeight) {
          platformNode.style.height = `${platformHeight}px`;
          lastPlatformHeight = platformHeight;
        }

        const opacity = activeMotion.state === "spawning" ? "0" : "1";
        if (opacity !== lastPlatformOpacity) {
          platformNode.style.opacity = opacity;
          lastPlatformOpacity = opacity;
        }

        const wrapperTransform = `translate3d(0, ${wrapperY}px, 0)`;
        if (wrapperTransform !== lastWrapperTransform) {
          wrapperNode.style.transform = wrapperTransform;
          lastWrapperTransform = wrapperTransform;
        }

        const needsNewAnimation =
          activeMotion.id !== animatedPlatformId ||
          width !== animatedViewportWidth;

        if (needsNewAnimation) {
          currentAnimation?.cancel();

          const textureSpan =
            activeMotion.textureSpan > 0 ? activeMotion.textureSpan : 1;
          const bgSizeX = (100 / textureSpan).toFixed(3);
          const bgPositionX =
            textureSpan < 1
              ? (
                  (activeMotion.textureOffset / (1 - textureSpan)) *
                  100
                ).toFixed(3)
              : "0";
          platformNode.style.backgroundSize = `${bgSizeX}% 100%`;
          platformNode.style.backgroundPosition = `${bgPositionX}% center`;

          const speed = Math.abs(activeMotion.velocityX);
          const spanWorld = activeMotion.boundsMaxX - activeMotion.boundsMinX;

          if (speed > 0 && spanWorld > 0) {
            const halfDurationMs = (spanWorld / speed) * 1000;
            const startsAtMinX = activeMotion.velocityX > 0;

            currentAnimation = platformNode.animate(
              [
                { transform: `translate3d(${minXPx}px, 0, 0)` },
                { transform: `translate3d(${maxXPx}px, 0, 0)` },
              ],
              {
                duration: halfDurationMs,
                iterations: Infinity,
                direction: startsAtMinX ? "alternate" : "alternate-reverse",
                easing: "linear",
              },
            );

            const elapsed = performance.now() - activeMotion.createdAt;
            if (elapsed > 0 && currentAnimation) {
              currentAnimation.currentTime = elapsed;
            }
          }

          animatedPlatformId = activeMotion.id;
          animatedViewportWidth = width;
        }
      } else {
        if (currentAnimation) {
          currentAnimation.cancel();
          currentAnimation = null;
          animatedPlatformId = null;
        }
        if (lastPlatformOpacity !== "0") {
          platformNode.style.opacity = "0";
          lastPlatformOpacity = "0";
        }
      }

      const playerWidth =
        (PLUM_BLOSSOM_WORLD.playerWidth / PLUM_BLOSSOM_WORLD.width) * width;
      const playerHeight =
        (PLUM_BLOSSOM_WORLD.playerHeight / PLUM_BLOSSOM_WORLD.height) * height;
      const discipleX =
        (discipleMotion.x / PLUM_BLOSSOM_WORLD.width) * width - playerWidth / 2;
      const discipleBottom =
        ((discipleMotion.y - discipleMotion.focusY) /
          PLUM_BLOSSOM_WORLD.height) *
        height;
      const discipleY = height - discipleBottom - playerHeight;

      if (playerWidth !== lastPlayerWidth) {
        discipleNode.style.width = `${playerWidth}px`;
        lastPlayerWidth = playerWidth;
      }
      if (playerHeight !== lastPlayerHeight) {
        discipleNode.style.height = `${playerHeight}px`;
        lastPlayerHeight = playerHeight;
      }
      const discipleTransform = `translate3d(${discipleX}px, ${discipleY}px, 0) rotate(${discipleMotion.rotation}deg)`;
      if (discipleTransform !== lastDiscipleTransform) {
        discipleNode.style.transform = discipleTransform;
        lastDiscipleTransform = discipleTransform;
      }
      const nextSrc = resolveDiscipleFrame(discipleMotion, performance.now());
      if (nextSrc !== lastDiscipleSrc) {
        imageNode.src = nextSrc;
        lastDiscipleSrc = nextSrc;
      }
    };

    renderTickRef.current = update;
    return () => {
      if (renderTickRef.current === update) {
        renderTickRef.current = null;
      }
    };
  }, [activeMotionRef, discipleMotionRef, renderTickRef]);

  return (
    <>
      <div
        ref={platformWrapperRef}
        className="pointer-events-none absolute left-0 top-0 z-3 will-change-transform"
        style={{
          transform: "translate3d(0, -9999px, 0)",
        }}
      >
        <div
          ref={platformRef}
          className="absolute left-0 top-0 will-change-transform"
          style={{
            opacity: 0,
            transform: "translate3d(0, 0, 0)",
            backgroundImage: `url(${PLUM_BLOSSOM_ASSETS.platform})`,
            backgroundSize: "100% 100%",
            backgroundRepeat: "no-repeat",
          }}
        />
      </div>
      <div
        ref={containerRef}
        className="pointer-events-none absolute left-0 top-0 z-5 origin-bottom"
        style={{
          transform: "translate3d(-9999px, -9999px, 0)",
        }}
      >
        <img
          ref={imageRef}
          className="h-full w-full select-none object-contain"
          src={PLUM_BLOSSOM_ASSETS.playerIdle}
          alt=""
          draggable={false}
        />
      </div>
    </>
  );
});

interface PlumBlossomSlashSceneProps {
  snapshot: PlumBlossomSlashSnapshot;
  onSlash: () => void;
  activePlatformMotionRef: MutableRefObject<ActivePlatformMotionState | null>;
  discipleMotionRef: MutableRefObject<DiscipleMotionState>;
  renderTickRef: MutableRefObject<(() => void) | null>;
}

export function PlumBlossomSlashScene({
  snapshot,
  onSlash,
  activePlatformMotionRef,
  discipleMotionRef,
  renderTickRef,
}: PlumBlossomSlashSceneProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const flashClass =
    snapshot.flashTone === "perfect"
      ? "bg-[radial-gradient(circle_at_50%_35%,rgba(255,200,228,0.85),rgba(255,140,190,0.5),rgba(255,100,160,0.18),transparent_70%)]"
      : snapshot.flashTone === "realm"
        ? "bg-[radial-gradient(circle_at_50%_30%,rgba(180,220,255,0.75),rgba(120,180,230,0.45),rgba(60,120,200,0.18),transparent_75%)]"
        : snapshot.flashTone === "failure"
          ? "bg-[linear-gradient(180deg,rgba(255,118,118,0.18),rgba(35,4,4,0.52))]"
          : "";
  // 카메라 transform 제거 — 자식들이 focusY 상대 위치로 직접 렌더링하므로 이중 변환 불필요.
  // 절대 y에 비례한 큰 transform이 GPU 컴포지터 텍스처 한계를 넘는 문제를 회피.
  const visiblePlatformFloor =
    snapshot.focusY - PLUM_BLOSSOM_WORLD.platformHeight * 6;
  const visiblePlatforms = snapshot.platforms.filter(
    (platform) => platform.y + platform.height >= visiblePlatformFloor,
  );
  return (
    <button
      className="relative aspect-video w-full overflow-hidden rounded-3xl border border-white/15 text-left shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] outline-none sm:rounded-[30px]"
      type="button"
      onPointerDown={onSlash}
      aria-label="ï§ã…½ì†•?ì‡±ê½Ÿ ?ëš®ì …???ê³¸ë¿­"
    >
      <picture className="pointer-events-none absolute inset-0 z-0">
        <source srcSet={PLUM_BLOSSOM_ASSETS.backgroundWebp} type="image/webp" />
        <img
          src={PLUM_BLOSSOM_ASSETS.background}
          alt=""
          className="h-full w-full object-cover"
          draggable={false}
        />
      </picture>
      <div className="pointer-events-none absolute inset-0 z-0 bg-[linear-gradient(180deg,rgba(18,10,18,0.08),rgba(11,7,10,0.55))]" />
      <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_18%_22%,rgba(255,233,243,0.38),transparent_26%),linear-gradient(180deg,rgba(12,8,18,0.04),rgba(16,8,16,0.3)_60%,rgba(10,7,10,0.7))]" />
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-150 ${flashClass}`}
        style={{ opacity: snapshot.flashProgress }}
      />
      <div ref={viewportRef} className="absolute inset-0">
        <div className="absolute inset-0">
          {visiblePlatforms.map((platform) => (
            <BambooPlatform
              key={platform.id}
              platform={platform}
              focusY={snapshot.focusY}
            />
          ))}

          {snapshot.floatingTexts.map((text) => (
            <div
              key={text.id}
              className={[
                "pointer-events-none absolute z-6 flex flex-col items-center gap-0.5 text-center [text-shadow:0_4px_10px_rgba(23,10,20,0.45)]",
                text.accent === "manrihyang"
                  ? "text-[#d4537a]"
                  : text.accent === "bunbun"
                    ? "text-[#e88aac]"
                    : text.accent === "jeomjeom"
                      ? "text-[#f0a8c2]"
                      : text.accent === "mangae"
                        ? "text-[#f6c4d6]"
                        : text.accent === "rakrak"
                          ? "text-[#fbdfeb]"
                          : text.accent === "normal"
                            ? "text-[#cbb88e]"
                            : text.tone === "score"
                              ? "text-[#fff7d3]"
                              : text.tone === "failure"
                                ? "text-[#ffd0d0]"
                                : text.tone === "realm"
                                  ? "text-white"
                                  : "text-[#ffd9ea]",
              ].join(" ")}
              style={floatingTextStyle(text, snapshot.focusY)}
            >
              <strong
                className={[
                  "leading-none",
                  text.tone === "accuracy" || text.tone === "realm"
                    ? "text-[clamp(1.85rem,2.5cqw,2.8rem)] font-semibold tracking-[-0.03em]"
                    : "text-[1.75rem] font-bold",
                ].join(" ")}
              >
                {text.title}
              </strong>
              {text.subtitle ? (
                <span
                  className={
                    text.tone === "accuracy" || text.tone === "realm"
                      ? "text-[1.7rem] font-bold"
                      : "text-[1.4rem] font-bold"
                  }
                >
                  {text.subtitle}
                </span>
              ) : null}
            </div>
          ))}
        </div>
        <ImperativeMotionLayer
          activeMotionRef={activePlatformMotionRef}
          discipleMotionRef={discipleMotionRef}
          viewportRef={viewportRef}
          renderTickRef={renderTickRef}
        />
      </div>
    </button>
  );
}
