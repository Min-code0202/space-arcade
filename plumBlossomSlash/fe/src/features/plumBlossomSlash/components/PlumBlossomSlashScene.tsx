import { memo, useEffect, useRef } from "react";
import type { CSSProperties, MutableRefObject, RefObject } from "react";
import { PLUM_BLOSSOM_ASSETS } from "../assets";
import { PLUM_BLOSSOM_WORLD } from "../config";
import type {
  ActivePlatformMotionState,
  CutPieceEntity,
  DisciplePose,
  FloatingText,
  PetalParticle,
  PlatformEntity,
  PlumBlossomSlashSnapshot,
} from "../types";

function toScenePositionX(x: number) {
  return `${(x / PLUM_BLOSSOM_WORLD.width) * 100}%`;
}

function toScenePositionY(y: number, focusY: number) {
  return `${((y - focusY) / PLUM_BLOSSOM_WORLD.height) * 100}%`;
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

function platformStyle(platform: PlatformEntity, focusY: number): CSSProperties {
  return {
    left: toScenePositionX(platform.centerX),
    bottom: toScenePositionY(platform.y, focusY),
    width: `${(platform.width / PLUM_BLOSSOM_WORLD.width) * 100}%`,
    height: `${(platform.height / PLUM_BLOSSOM_WORLD.height) * 100}%`,
  };
}

function cutPieceStyle(piece: CutPieceEntity, focusY: number): CSSProperties {
  return {
    ...platformStyle(piece, focusY),
    transform: `translateX(-50%) rotate(${piece.rotation}deg)`,
  };
}

function floatingTextStyle(text: FloatingText, focusY: number): CSSProperties {
  const progress = Math.min((performance.now() - text.createdAt) / text.duration, 1);
  return {
    left: toScenePositionX(text.x),
    bottom: toScenePositionY(text.y, focusY),
    opacity: 1 - progress,
    transform: `translate(-50%, 0) scale(${1 - progress * 0.12})`,
  };
}

function petalStyle(petal: PetalParticle, focusY: number): CSSProperties {
  const progress = Math.min((performance.now() - petal.createdAt) / petal.duration, 1);
  return {
    left: toScenePositionX(petal.x),
    bottom: toScenePositionY(petal.y, focusY),
    width: `${(petal.size / PLUM_BLOSSOM_WORLD.width) * 100}%`,
    height: `${(petal.size / PLUM_BLOSSOM_WORLD.width) * 100 * 1.4}%`,
    opacity: 1 - progress,
    transform: `translate(-50%, 0) rotate(${petal.rotation}deg)`,
  };
}

function discipleStyle(disciple: DisciplePose, focusY: number): CSSProperties {
  return {
    left: toScenePositionX(disciple.x),
    bottom: toScenePositionY(disciple.y, focusY),
    width: `${(PLUM_BLOSSOM_WORLD.playerWidth / PLUM_BLOSSOM_WORLD.width) * 100}%`,
    height: `${(PLUM_BLOSSOM_WORLD.playerHeight / PLUM_BLOSSOM_WORLD.height) * 100}%`,
    transform: `translate(-50%, 0) rotate(${disciple.rotation}deg)`,
  };
}

function BambooPlatform({
  platform,
  focusY,
  highlight = false,
  style,
}: {
  platform: PlatformEntity;
  focusY: number;
  highlight?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div
      className={[
        "absolute -translate-x-1/2 overflow-hidden rounded-full",
        "bg-[linear-gradient(180deg,rgba(220,255,165,0.9),rgba(111,149,62,0.95)),linear-gradient(90deg,rgba(32,53,20,0.55),rgba(255,255,255,0.1),rgba(35,64,20,0.7))]",
        highlight
          ? "shadow-[inset_0_0_0_1px_rgba(255,249,213,0.68),inset_0_-8px_16px_rgba(40,106,38,0.34),0_0_32px_rgba(249,255,193,0.24)]"
          : "shadow-[inset_0_0_0_1px_rgba(225,255,182,0.42),inset_0_-8px_16px_rgba(32,76,24,0.34),0_12px_26px_rgba(6,12,5,0.35)]",
      ].join(" ")}
      style={{
        ...platformStyle(platform, focusY),
        ...style,
      }}
    >
      <span className="absolute inset-y-[18%] left-[24%] w-px bg-[rgba(28,78,25,0.34)]" />
      <span className="absolute inset-y-[18%] left-[58%] w-px bg-[rgba(28,78,25,0.34)]" />
      <span className="absolute inset-y-[18%] left-[78%] w-px bg-[rgba(28,78,25,0.34)]" />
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

  useEffect(() => {
    let animationFrame = 0;

    const update = () => {
      const platformNode = platformRef.current;
      const viewportNode = viewportRef.current;
      const motion = motionRef.current;

      if (!platformNode || !viewportNode || !motion) {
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
      const bottom = ((motion.y - motion.focusY) / PLUM_BLOSSOM_WORLD.height) * height;
      const y = height - bottom - platformHeight + (motion.state === "spawning" ? 18 : 0);

      platformNode.style.width = `${platformWidth}px`;
      platformNode.style.height = `${platformHeight}px`;
      platformNode.style.opacity = motion.state === "spawning" ? "0" : "1";
      platformNode.style.transform = `translate3d(${x}px, ${y}px, 0)`;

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
      className="pointer-events-none absolute left-0 top-0 overflow-hidden rounded-full bg-[linear-gradient(180deg,rgba(220,255,165,0.94),rgba(111,149,62,0.98)),linear-gradient(90deg,rgba(32,53,20,0.55),rgba(255,255,255,0.1),rgba(35,64,20,0.7))] shadow-[inset_0_0_0_1px_rgba(255,249,213,0.68),inset_0_-8px_16px_rgba(40,106,38,0.34),0_0_32px_rgba(249,255,193,0.24)] [will-change:transform] motion-safe:animate-pulse"
      style={{
        opacity: 0,
        transform: "translate3d(-9999px, -9999px, 0)",
        transition: "opacity 120ms ease-out",
      }}
    >
      <span className="absolute inset-y-[18%] left-[24%] w-px bg-[rgba(28,78,25,0.34)]" />
      <span className="absolute inset-y-[18%] left-[58%] w-px bg-[rgba(28,78,25,0.34)]" />
      <span className="absolute inset-y-[18%] left-[78%] w-px bg-[rgba(28,78,25,0.34)]" />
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

  return (
    <button
      className="relative aspect-video w-full overflow-hidden rounded-[24px] border border-white/15 text-left shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] outline-none sm:rounded-[30px]"
      type="button"
      onPointerDown={onSlash}
      aria-label="매화일섬 플레이 영역"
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
      <div className="pointer-events-none absolute left-6 top-4 z-10 flex flex-col gap-1">
        <span className="text-base font-bold text-rose-50">{snapshot.statusLine}</span>
        <span className="text-sm text-rose-50/76">{snapshot.subtitle}</span>
      </div>

      <div ref={viewportRef} className="absolute inset-0">
        {snapshot.platforms.map((platform) => (
          <BambooPlatform key={platform.id} platform={platform} focusY={snapshot.focusY} />
        ))}

        <ImperativeActivePlatform motionRef={activePlatformMotionRef} viewportRef={viewportRef} />

        {snapshot.cutPieces.map((piece) => (
          <div
            key={piece.id}
            className="absolute overflow-hidden rounded-full bg-[linear-gradient(180deg,rgba(220,255,165,0.84),rgba(111,149,62,0.88))] opacity-90 saturate-75 shadow-[inset_0_0_0_1px_rgba(225,255,182,0.34),0_12px_26px_rgba(6,12,5,0.3)]"
            style={cutPieceStyle(piece, snapshot.focusY)}
          >
            <span className="absolute inset-y-[18%] left-[24%] w-px bg-[rgba(28,78,25,0.34)]" />
            <span className="absolute inset-y-[18%] left-[58%] w-px bg-[rgba(28,78,25,0.34)]" />
          </div>
        ))}

        {snapshot.petals.map((petal) => (
          <span
            key={petal.id}
            className="absolute block rounded-[999px_999px_999px_0] bg-[linear-gradient(180deg,rgba(255,240,247,0.98),rgba(255,130,181,0.95))] shadow-[0_0_8px_rgba(255,185,210,0.26)]"
            style={petalStyle(petal, snapshot.focusY)}
          />
        ))}

        {snapshot.floatingTexts.map((text) => (
          <div
            key={text.id}
            className={[
              "pointer-events-none absolute z-[6] flex flex-col items-center gap-0.5 text-center [text-shadow:0_4px_10px_rgba(23,10,20,0.45)]",
              text.tone === "score"
                ? "text-[#fff7d3]"
                : text.tone === "failure"
                  ? "text-[#ffd0d0]"
                  : text.tone === "realm"
                    ? "text-white"
                    : "text-[#ffd9ea]",
            ].join(" ")}
            style={floatingTextStyle(text, snapshot.focusY)}
          >
            <strong className="text-[1.1rem] leading-none">{text.title}</strong>
            {text.subtitle ? <span className="text-[0.86rem]">{text.subtitle}</span> : null}
          </div>
        ))}

        <div
          className={[
            "pointer-events-none absolute z-[5] origin-bottom [filter:drop-shadow(0_12px_18px_rgba(13,7,12,0.42))]",
            snapshot.disciple.state === "slash"
              ? "[filter:drop-shadow(0_0_14px_rgba(255,255,255,0.26))_drop-shadow(0_0_24px_rgba(255,153,206,0.34))]"
              : "",
          ].join(" ")}
          style={discipleStyle(snapshot.disciple, snapshot.focusY)}
        >
          <img className="h-full w-full select-none object-contain" src={playerFrame} alt="" draggable={false} />
        </div>
      </div>
    </button>
  );
}
