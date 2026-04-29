import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { SpriteAnimSpec } from '../assetRegistry';

interface SpriteAnimatorProps {
  /** 스프라이트시트 URL (assetRegistry.ASSETS 의 sheet). */
  sheet: string;
  frameW: number;
  frameH: number;
  /** 화면에 표시할 크기 (CSS px). 시트 frame 크기와 다르면 scale 적용 (pixelated). */
  displayW: number;
  displayH: number;
  /** 어떤 모션을 재생할지. spec이 바뀌면 frame=0부터 다시 시작. */
  spec: SpriteAnimSpec;
  /** 이미지 좌우 반전 (캐스터가 적을 바라보게 하려면 false, 반대 방향이면 true). */
  flipX?: boolean;
  /** 한 번 재생(loop=false) 끝났을 때 호출. */
  onAnimationEnd?: () => void;
}

/**
 * 스프라이트시트 한 row를 frame 단위로 순차 표시.
 *
 * - background-image + background-position 으로 frame 잘라 표시
 * - imageRendering: pixelated 로 픽셀 아트 sharp 유지
 * - spec이 바뀌면 frame=0부터 재시작 (key 리셋 효과)
 */
export function SpriteAnimator({
  sheet,
  frameW,
  frameH,
  displayW,
  displayH,
  spec,
  flipX = false,
  onAnimationEnd,
}: SpriteAnimatorProps): ReactElement {
  const [frame, setFrame] = useState(0);

  // 콜백을 ref로 보관 — 부모가 인라인 함수를 넘겨도 effect가 매 렌더마다
  // cancel/restart되지 않게. (이 deps에 onAnimationEnd를 넣으면 무한 루프)
  const onEndRef = useRef(onAnimationEnd);
  onEndRef.current = onAnimationEnd;

  // spec이 바뀌면 frame 리셋
  useEffect(() => {
    setFrame(0);
  }, [spec]);

  useEffect(() => {
    let cancelled = false;
    let timeoutId: number | null = null;
    let currentFrame = 0;

    const tick = () => {
      if (cancelled) return;
      const next = currentFrame + 1;
      if (next >= spec.frameCount) {
        if (spec.loop) {
          currentFrame = 0;
          setFrame(0);
        } else {
          // 마지막 frame에 머물고 종료
          onEndRef.current?.();
          return;
        }
      } else {
        currentFrame = next;
        setFrame(next);
      }
      timeoutId = window.setTimeout(tick, spec.frameDurationMs);
    };

    timeoutId = window.setTimeout(tick, spec.frameDurationMs);

    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [spec]);

  const col = spec.startCol + frame;
  const bgX = -col * frameW;
  const bgY = -spec.row * frameH;

  // 표시 크기와 frame 원본 크기가 다르면 wrapper 안 sprite를 transform: scale 로 확대.
  // 픽셀 아트 sharp 유지를 위해 imageRendering: pixelated.
  const scale = displayW / frameW;

  return (
    <div
      style={{
        width: displayW,
        height: displayH,
        overflow: 'hidden',
        transform: flipX ? 'scaleX(-1)' : undefined,
      }}
    >
      <div
        style={{
          width: frameW,
          height: frameH,
          backgroundImage: `url(${sheet})`,
          backgroundRepeat: 'no-repeat',
          backgroundPosition: `${bgX}px ${bgY}px`,
          imageRendering: 'pixelated',
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      />
    </div>
  );
}
