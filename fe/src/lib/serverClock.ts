/**
 * 글로벌 BE 시계 오프셋.
 *
 * [왜 별도 모듈?]
 *   useServerClock / GameScreen 내부에서 `Date.now() - serverNow`로 offset을 계산하면
 *   chunk lazy load 지연(3-7초)이 통째로 offset에 들어가 timer가 그만큼 어긋난다.
 *
 *   해결: WS 메시지가 도착하는 즉시(소켓 핸들러에서) offset을 캡처하면 chunk 지연이 빠진다.
 *   이 모듈은 그 "도착 시각 기준 offset"을 보관하고 모든 게임이 공유한다.
 *
 * [수식]
 *   offsetMs = serverNow - Date.now()  (BE clock 기준 - FE clock 기준)
 *
 *   현재 BE 시각 추정 = Date.now() + offsetMs
 *   FE wall clock으로 환산한 BE 시각 비교: localOffset = -offsetMs
 *
 * [언제 갱신]
 *   socketBoot의 STOMP 메시지 핸들러에서 envelope.payload.serverNow가 있을 때마다.
 *   여러 메시지가 짧은 간격으로 오면 가장 최신 값으로 덮어쓴다.
 */

let offsetMs = 0;
let initialized = false;

/**
 * WS 메시지 도착 시 호출 — 이 시점의 Date.now()를 기준으로 offset 캡처.
 * chunk loading / component mount 이후가 아니라 진짜 메시지 수신 순간이라야 정확.
 */
export function recordServerNow(serverNow: number): void {
  if (!Number.isFinite(serverNow)) return;
  offsetMs = serverNow - Date.now();
  initialized = true;
}

/** offsetMs 직접 노출. localOffsetRef 초기화 시 -getServerClockOffset()로 사용. */
export function getServerClockOffset(): number {
  return offsetMs;
}

/** 한 번이라도 캡처된 적 있는지 — 아직이면 fallback (Date.now() 그대로) 유도. */
export function isServerClockInitialized(): boolean {
  return initialized;
}

/** 현재 BE 시각 추정값 (epoch ms). */
export function estimateServerNow(): number {
  return Date.now() + offsetMs;
}
