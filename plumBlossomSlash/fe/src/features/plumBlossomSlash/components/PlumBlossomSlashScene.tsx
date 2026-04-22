import { memo, useEffect, useRef } from "react";
import type { CSSProperties, MutableRefObject, RefObject } from "react";
import { PLUM_BLOSSOM_ASSETS } from "../assets";
import { PLUM_BLOSSOM_WORLD } from "../config";
import type {
  ActivePlatformMotionState,
  DisciplePose,
  FloatingText,
  PetalParticle,
  PlatformEntity,
  PlumBlossomSlashSnapshot,
} from "../types";

function toScenePositionX(x: number) {
  return `${(x / PLUM_BLOSSOM_WORLD.width) * 100}%`;
}

function toScenePositionY(y: number) {
  return `${(y / PLUM_BLOSSOM_WORLD.height) * 100}%`;
}

function getPlayerFrame(disciple: DisciplePose, timeReference: number) {
  const elapsed = timeReference - disciple.stateSince;
  const readyCutoff = PLUM_BLOSSOM_WORLD.discipleSlashReadyDuration;
  const startCutoff = readyCutoff + PLUM_BLOSSOM_WORLD.discipleSlashStartDuration;
  if (disciple.state === "slash") {
    if (elapsed < readyCutoff) {
      return PLUM_BLOSSOM_ASSETS.slashReady;
    }
    if (elapsed < startCutoff) {
      return PLUM_BLOSSOM_ASSETS.slashStart;
    }
    return PLUM_BLOSSOM_ASSETS.slashMain;
  }
  if (disciple.state === "recover") {
    return PLUM_BLOSSOM_ASSETS.slashFinish;
  }
  if (disciple.state === "falling") {
    return PLUM_BLOSSOM_ASSETS.slashMain;
  }
  return PLUM_BLOSSOM_ASSETS.playerIdle;
}

function platformStyle(platform: PlatformEntity): CSSProperties {
  return {
    left: toScenePositionX(platform.centerX),
    bottom: toScenePositionY(platform.y),
    width: `${(platform.width / PLUM_BLOSSOM_WORLD.width) * 100}%`,
    height: `${(platform.height / PLUM_BLOSSOM_WORLD.height) * 100}%`,
  };
}

function floatingTextStyle(text: FloatingText): CSSProperties {
  const progress = Math.min((performance.now() - text.createdAt) / text.duration, 1);
  return {
    left: toScenePositionX(text.x),
    bottom: toScenePositionY(text.y),
    opacity: 1 - progress,
    transform: `translate(-50%, 0) scale(${1 - progress * 0.12})`,
  };
}

function petalStyle(petal: PetalParticle): CSSProperties {
  const progress = Math.min((performance.now() - petal.createdAt) / petal.duration, 1);
  return {
    left: toScenePositionX(petal.x),
    bottom: toScenePositionY(petal.y),
    width: `${(petal.size / PLUM_BLOSSOM_WORLD.width) * 100}%`,
    height: `${((petal.size / PLUM_BLOSSOM_WORLD.width) * 100) * 1.4}%`,
    opacity: 1 - progress,
    transform: `translate(-50%, 0) rotate(${petal.rotation}deg)`,
  };
}

function discipleStyle(disciple: DisciplePose): CSSProperties {
  return {
    left: toScenePositionX(disciple.x),
    bottom: toScenePositionY(disciple.y),
    width: `${(PLUM_BLOSSOM_WORLD.playerWidth / PLUM_BLOSSOM_WORLD.width) * 100}%`,
    height: `${(PLUM_BLOSSOM_WORLD.playerHeight / PLUM_BLOSSOM_WORLD.height) * 100}%`,
    transform: `translate(-50%, 0) rotate(${disciple.rotation}deg)`,
  };
}

function getPlatformImageStyle(textureOffset: number, textureSpan: number): CSSProperties {
  const safeSpan = Math.max(textureSpan, 0.0001);
  return {
    left: `${-(textureOffset / safeSpan) * 100}%`,
    width: `${100 / safeSpan}%`,
  };
}

function BambooPlatform({
  platform,
  highlight = false,
  style,
}: {
  platform: PlatformEntity;
  highlight?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div
      className={[
        "absolute -translate-x-1/2 overflow-hidden rounded-full",
        highlight
          ? "shadow-[0_0_14px_rgba(249,255,193,0.14),0_8px_14px_rgba(6,12,5,0.16)]"
          : "shadow-[0_6px_12px_rgba(6,12,5,0.14)]",
      ].join(" ")}
      style={{
        ...platformStyle(platform),
        ...style,
      }}
    >
      <img
        className="pointer-events-none absolute top-0 h-full select-none object-fill"
        src={PLUM_BLOSSOM_ASSETS.platform}
        alt=""
        draggable={false}
        style={getPlatformImageStyle(platform.textureOffset, platform.textureSpan)}
      />
    </div>
  );
}

const ImperativeActivePlatform = memo(function ImperativeActivePlatform({
  motionRef,
  viewportRef,
}: {
  motionRef: MutableRefObject<ActivePlatformMotionState | null>;
  viewportRef: RefObject<HTMLDivElement | null>;
}) {
  const platformRef = useRef<HTMLDivElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    let animationFrame = 0;

    const update = () => {
      const platformNode = platformRef.current;
      const imageNode = imageRef.current;
      const viewportNode = viewportRef.current;
      const motion = motionRef.current;

      if (!platformNode || !imageNode || !viewportNode || !motion) {
        if (platformNode) {
          platformNode.style.opacity = "0";
        }
        animationFrame = window.requestAnimationFrame(update);
        return;
      }

      const width = viewportNode.clientWidth;
      const height = viewportNode.clientHeight;
      const platformWidth = (motion.width / PLUM_BLOSSOM_WORLD.width) * width;
      const platformHeight = (motion.height / PLUM_BLOSSOM_WORLD.height) * height;
      const x = (motion.centerX / PLUM_BLOSSOM_WORLD.width) * width - platformWidth / 2;
      const bottom = (motion.y / PLUM_BLOSSOM_WORLD.height) * height;
      const y = height - bottom - platformHeight + (motion.state === "spawning" ? 18 : 0);

      platformNode.style.width = `${platformWidth}px`;
      platformNode.style.height = `${platformHeight}px`;
      platformNode.style.opacity = motion.state === "spawning" ? "0" : "1";
      platformNode.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      imageNode.style.left = `${-(motion.textureOffset / Math.max(motion.textureSpan, 0.0001)) * 100}%`;
      imageNode.style.width = `${100 / Math.max(motion.textureSpan, 0.0001)}%`;

      animationFrame = window.requestAnimationFrame(update);
    };

    animationFrame = window.requestAnimationFrame(update);
    return () => {
      window.cancelAnimationFrame(animationFrame);
    };
  }, [motionRef, viewportRef]);

  return (
    <div
      ref={platformRef}
      className="pointer-events-none absolute left-0 top-0 overflow-hidden rounded-full shadow-[0_0_14px_rgba(249,255,193,0.14),0_8px_14px_rgba(6,12,5,0.16)] [will-change:transform]"
      style={{
        opacity: 0,
        transform: "translate3d(-9999px, -9999px, 0)",
        transition: "opacity 120ms ease-out",
      }}
    >
      <img
        ref={imageRef}
        className="pointer-events-none absolute top-0 h-full select-none object-fill"
        src={PLUM_BLOSSOM_ASSETS.platform}
        alt=""
        draggable={false}
        style={{ left: "0%", width: "100%" }}
      />
    </div>
  );
});

interface PlumBlossomSlashSceneProps {
  snapshot: PlumBlossomSlashSnapshot;
  onSlash: () => void;
  activePlatformMotionRef: MutableRefObject<ActivePlatformMotionState | null>;
}

export function PlumBlossomSlashScene({
  snapshot,
  onSlash,
  activePlatformMotionRef,
}: PlumBlossomSlashSceneProps) {
  const timeReference = performance.now();
  const playerFrame = getPlayerFrame(snapshot.disciple, timeReference);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const flashClass =
    snapshot.flashTone === "perfect"
      ? "bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.78),rgba(255,184,213,0.32),transparent_60%)]"
      : snapshot.flashTone === "failure"
        ? "bg-[linear-gradient(180deg,rgba(255,118,118,0.18),rgba(35,4,4,0.52))]"
        : "";
  const worldTransform = `translate3d(0, ${(snapshot.focusY / PLUM_BLOSSOM_WORLD.height) * 100}%, 0)`;
  const visiblePlatformFloor = snapshot.focusY - PLUM_BLOSSOM_WORLD.platformHeight * 6;
  const visiblePlatforms = snapshot.platforms.filter(
    (platform) => platform.y + platform.height >= visiblePlatformFloor,
  );

  return (
    <button
      className="relative aspect-video w-full overflow-hidden rounded-[24px] border border-white/15 text-left shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] outline-none sm:rounded-[30px]"
      type="button"
      onPointerDown={onSlash}
      aria-label="ï§ã…½ì†•?ì‡±ê½Ÿ ?ëš®ì …???ê³¸ë¿­"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(18, 10, 18, 0.08), rgba(11, 7, 10, 0.55)), url(${PLUM_BLOSSOM_ASSETS.background})`,
        backgroundPosition: "center",
        backgroundSize: "cover",
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_22%,rgba(255,233,243,0.38),transparent_26%),linear-gradient(180deg,rgba(12,8,18,0.04),rgba(16,8,16,0.3)_60%,rgba(10,7,10,0.7))]" />
      <div
        className={`pointer-events-none absolute inset-0 transition-opacity duration-150 ${flashClass}`}
        style={{ opacity: snapshot.flashProgress }}
      />
      <div ref={viewportRef} className="absolute inset-0">
        <div
          className="absolute inset-0 [will-change:transform]"
          style={{ transform: worldTransform }}
        >
          {visiblePlatforms.map((platform) => (
            <BambooPlatform key={platform.id} platform={platform} />
          ))}

          <ImperativeActivePlatform motionRef={activePlatformMotionRef} viewportRef={viewportRef} />

          {snapshot.petals.map((petal) => (
            <span
              key={petal.id}
              className="absolute block rounded-[999px_999px_999px_0] bg-[linear-gradient(180deg,rgba(255,240,247,0.98),rgba(255,130,181,0.95))] shadow-[0_0_8px_rgba(255,185,210,0.26)]"
              style={petalStyle(petal)}
            />
          ))}

          {snapshot.floatingTexts.map((text) => (
            <div
              key={text.id}
              className={[
                "pointer-events-none absolute z-[6] flex flex-col items-center gap-0.5 text-center [text-shadow:0_4px_10px_rgba(23,10,20,0.45)]",
                text.accent === "perfect"
                  ? "text-[#ff4f9f]"
                  : text.accent === "great"
                    ? "text-[#ff7eb8]"
                    : text.accent === "good"
                      ? "text-[#ffb8da]"
                      : text.accent === "normal"
                        ? "text-[#ffe0ef]"
                        : text.tone === "score"
                ? "text-[#fff7d3]"
                : text.tone === "failure"
                  ? "text-[#ffd0d0]"
                  : text.tone === "realm"
                    ? "text-white"
                    : "text-[#ffd9ea]",
              ].join(" ")}
              style={floatingTextStyle(text)}
            >
              <strong
                className={[
                  "leading-none",
                  text.tone === "accuracy" || text.tone === "realm"
                    ? "text-[clamp(1.85rem,2.5vw,2.8rem)] font-semibold tracking-[-0.03em]"
                    : "text-[1.1rem]",
                ].join(" ")}
              >
                {text.title}
              </strong>
              {text.subtitle ? (
                <span
                  className={
                    text.tone === "accuracy" || text.tone === "realm"
                      ? "text-[1.02rem] font-semibold"
                      : "text-[0.86rem]"
                  }
                >
                  {text.subtitle}
                </span>
              ) : null}
            </div>
          ))}

          <div
            className={[
              "pointer-events-none absolute z-[5] origin-bottom [filter:drop-shadow(0_12px_18px_rgba(13,7,12,0.42))]",
              snapshot.disciple.state === "slash"
                ? "[filter:drop-shadow(0_0_14px_rgba(255,255,255,0.26))_drop-shadow(0_0_24px_rgba(255,153,206,0.34))]"
                : "",
            ].join(" ")}
            style={discipleStyle(snapshot.disciple)}
          >
            <img className="h-full w-full select-none object-contain" src={playerFrame} alt="" draggable={false} />
          </div>
        </div>
      </div>
    </button>
  );
}
