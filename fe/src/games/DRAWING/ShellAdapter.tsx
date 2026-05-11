import { useEffect, useMemo, useRef } from "react";
import type { GameModuleProps, RankEntry } from "../../types/game";
import { DrawingGame } from "./DrawingGame";
import type { LiveParticipant, RoundResult } from "./game/types";

/**
 * 셸이 마운트하는 진입점.
 *
 * 16:9 박스(GamePage 부모)에 1280×720 디자인 박스를 transform: scale로 가둠.
 * BUBBLE_BOOM / MIRROR_TYPING 패턴.
 */
export default function DrawingShellAdapter(props: GameModuleProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const designRef = useRef<HTMLDivElement>(null);

  // 1280×720 디자인 박스를 부모 크기에 맞춰 scale (transform-origin: center).
  useEffect(() => {
    const root = rootRef.current;
    const design = designRef.current;
    if (!root || !design) return;
    const update = () => {
      const scale = Math.min(root.clientWidth / 1280, root.clientHeight / 720, 1);
      design.style.transform = `scale(${scale})`;
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  // liveRanking(셸 표준) → DRAWING의 LiveParticipant 변환.
  // 셸은 누적 점수를 score 필드로 내려주므로 그대로 매핑.
  const liveRanking = useMemo<LiveParticipant[]>(
    () =>
      props.liveRanking.map((e: RankEntry) => ({
        nickname: e.nickname,
        totalScore: e.score,
      })),
    [props.liveRanking],
  );

  const handleEnd = (totalScore: number, _perRound: RoundResult[]) => {
    // 셸에 정수 점수 제출 (BE 통합 시 RankBasedScoreCalculator가 N-rank+1로 변환).
    // perRound는 셸이 사용하지 않음 — 게임 내부 결과 화면에서만 사용.
    props.onEnd(Math.round(totalScore));
  };

  return (
    <div
      ref={rootRef}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div
        ref={designRef}
        style={{
          position: "relative",
          width: 1280,
          height: 720,
          flexShrink: 0,
          transformOrigin: "center center",
        }}
      >
        <DrawingGame
          myNickname={props.myNickname}
          liveRanking={liveRanking}
          onEnd={handleEnd}
        />
      </div>
    </div>
  );
}
