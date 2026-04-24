import { GAME_DURATION_SEC, PHASE_DURATION_SEC } from '../constants';

/**
 * 게임 진행 페이즈를 관리.
 *
 * - 페이즈는 1부터 시작 (UI 표시 편의).
 * - GAME_DURATION_SEC / PHASE_DURATION_SEC 가 최대 페이즈.
 *   기본값 기준: 60 / 10 = 6페이즈.
 *
 * [전환 감지]
 * update()는 매 틱 호출되고, 페이즈가 방금 바뀐 경우에만 새 페이즈 번호를 반환.
 * 바뀌지 않았다면 null. 이를 이용해 "페이즈 업!" 이펙트를 1회만 트리거할 수 있다.
 *
 * [왜 이 로직이 필요한가]
 * 그냥 경과시간으로 phase = floor(t / 10) + 1 계산하는 건 매 틱 가능하지만,
 * "방금 바뀌었는지"를 감지하려면 직전 값을 기억해야 한다.
 * 호출자가 매번 "이전 페이즈"를 보관하는 대신 여기서 한 번에 처리.
 */
export class PhaseSystem {
  private currentPhase = 1;

  /** 매 틱 호출. 페이즈가 방금 바뀌었다면 새 페이즈를, 아니면 null. */
  update(elapsedSec: number): number | null {
    const newPhase = this.computePhase(elapsedSec);
    if (newPhase !== this.currentPhase) {
      this.currentPhase = newPhase;
      return newPhase;
    }
    return null;
  }

  getCurrentPhase(): number {
    return this.currentPhase;
  }

  getMaxPhase(): number {
    return Math.ceil(GAME_DURATION_SEC / PHASE_DURATION_SEC);
  }

  /** 게임 재시작 시 호출. */
  reset(): void {
    this.currentPhase = 1;
  }

  private computePhase(elapsedSec: number): number {
    const raw = Math.floor(elapsedSec / PHASE_DURATION_SEC) + 1;
    // 최대 페이즈에서 클램핑. 끝자락에서 숫자가 넘어가는 것 방지.
    return Math.min(raw, this.getMaxPhase());
  }
}