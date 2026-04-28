import { useEffect, useRef } from 'react';
import type { GamePhase, InputFeedback } from '../types';
import { useSoundManager } from './useSoundManager';

/**
 * 단어 외우기 게임 사운드 트리거 훅.
 *
 * [책임]
 *   phase, feedback 변화를 감지해서 적절한 사운드를 자동 재생.
 *   컴포넌트는 이 훅만 호출하면 됨 → 게임 컴포넌트는 사운드 로직 없음.
 *
 * [트리거 시퀀스]
 *
 *   MEMORIZE 시작
 *     ├─ BGM 재생 시작
 *     │
 *     ├─ ... 30초 경과 ...
 *     │
 *   INPUT 진입 (phase: MEMORIZE → INPUT)
 *     ├─ rockbroke + paper 동시 재생 (비석 임팩트와 종이 등장이 한 박자로 어우러짐)
 *     │
 *     ├─ INPUT 단계 동안:
 *     │   - 정답 입력 → correct 재생
 *     │   - 오답 입력 → wrong 재생
 *     │   - 중복 입력 → 사운드 없음 (시각 피드백만)
 *     │
 *   DONE 진입
 *     └─ BGM 정지 (모든 사운드 정지)
 *
 * [중요 원칙]
 *   - phase 전환 시점이 사운드 시퀀스 트리거. 시각 애니메이션과 분리됨.
 *   - feedback이 같은 kind로 연속 발생해도 모두 재생되도록 처리 (객체 reference 비교)
 */

interface UseWordMemorySoundsParams {
  phase: GamePhase;
  feedback: InputFeedback;
}

interface UseWordMemorySoundsReturn {
  isMuted: boolean;
  toggleMute: () => void;
}

export function useWordMemorySounds(
  params: UseWordMemorySoundsParams,
): UseWordMemorySoundsReturn {
  const { phase, feedback } = params;
  const { isMuted, toggleMute, play, stopAll } = useSoundManager();

  // --- phase 변화 감지 ---
  //   prev를 useRef에 저장해 "변화 시점"만 트리거 (매 렌더 X)
  const prevPhaseRef = useRef<GamePhase | null>(null);

  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;

    // 같은 phase면 아무것도 안 함 (리렌더는 무시)
    if (prev === phase) return;

    // --- 진입 처리 ---
    if (phase === 'MEMORIZE') {
      // 게임 시작 = BGM 시작
      // 자동재생 정책: 사용자가 "시작" 버튼 클릭한 흐름이라 보통 통과
      play('bgm');
    } else if (phase === 'INPUT') {
      // 비석 임팩트와 종이 등장 사운드를 한 박자로 동시 발화
      play('rockbroke');
      play('paper');
    } else if (phase === 'DONE') {
      // 게임 종료 - 모든 사운드 정지 (BGM 포함)
      stopAll();
    }
  }, [phase, play, stopAll]);

  // --- 입력 피드백 사운드 ---
  //   feedback은 800ms 후 null로 리셋되지만, 같은 단어 연속 입력 시
  //   다른 객체 인스턴스가 들어옴 → useEffect가 재실행됨.
  //   correct/wrong만 사운드 트리거. duplicate는 시각 피드백만.
  useEffect(() => {
    if (!feedback) return;

    if (feedback.kind === 'correct') {
      play('correct');
    } else if (feedback.kind === 'wrong') {
      play('wrong');
    }
    // duplicate는 의도적으로 사운드 없음 - 짜증 유발 방지
  }, [feedback, play]);

  // --- 언마운트 시 모든 사운드 정지 ---
  //   게임 도중 컴포넌트 unmount(예: 방 나가기) 되면 BGM이 계속 재생되는 사고 방지
  useEffect(() => {
    return () => {
      stopAll();
    };
  }, [stopAll]);

  return { isMuted, toggleMute };
}
