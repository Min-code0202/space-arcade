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
 *
 * [Single-shot vs RTT-corrected]
 *   - recordServerNow(serverNow): broadcast 메시지에 박힌 serverNow로 offset 갱신.
 *     편도 latency만큼 편향됨 (회선 느린 사용자가 BE 시각을 더 늦은 것으로 인식 → scheduledStartAt
 *     점화 시점이 회선별로 어긋남). 빠르고 가볍지만 정확도는 ±RTT/2.
 *   - recordServerNowWithRtt(serverTime, clientSentAt, clientReceivedAt): NTP 스타일 PING/PONG 결과.
 *     RTT/2를 빼서 편도 편향 제거. 회선 차이 무관하게 ±수십ms 정확. 우선순위 높음.
 *
 * [우선순위]
 *   RTT 보정값 > broadcast serverNow. RTT 측정이 한 번이라도 성공한 후엔 broadcast의
 *   serverNow는 무시(편향 다시 섞일 수 있어). 자세한 건 markRttCalibrated 주석 참조.
 *
 * [언제 갱신]
 *   - broadcast: socketBoot의 STOMP 메시지 핸들러에서 envelope.payload.serverNow가 있을 때마다.
 *   - RTT: socketBoot의 sync round (connect 직후 + 30s 주기).
 */

let offsetMs = 0;
let initialized = false;
let rttCalibrated = false;

/**
 * WS 메시지 도착 시 호출 — 이 시점의 Date.now()를 기준으로 offset 캡처.
 * chunk loading / component mount 이후가 아니라 진짜 메시지 수신 순간이라야 정확.
 *
 * 단, RTT 보정이 한 번이라도 성공한 후엔 무시 — 단순 캡처는 편도 latency만큼 편향이라
 * 정확한 RTT 보정값을 덮어쓰면 안 됨.
 */
export function recordServerNow(serverNow: number): void {
  if (!Number.isFinite(serverNow)) return;
  if (rttCalibrated) return;
  offsetMs = serverNow - Date.now();
  initialized = true;
}

/**
 * NTP 스타일 RTT 보정 offset 갱신.
 *
 *   t0 = clientSentAt          (FE가 PING 송신한 시각, FE 시계 기준)
 *   t1 = serverTime            (BE가 PONG 만든 시각, BE 시계 기준)
 *   t3 = clientReceivedAt      (FE가 PONG 받은 시각, FE 시계 기준)
 *
 *   rtt        = t3 - t0        // 왕복 시간
 *   oneWay     = rtt / 2        // 편도 latency 추정 (대칭 가정)
 *   trueOffset = t1 - t0 - oneWay  // BE 시각 - FE 시각, 편도 latency 제거됨
 *
 * 일반 캡처(편향 +oneWay 포함)와 비교:
 *   simpleOffset = t1 - t3 = (t1 - t0) - rtt = trueOffset - oneWay
 *
 * 즉 단순 방식은 항상 oneWay만큼 BE 시각을 늦게 본다. 회선 빠른 A vs 느린 B는
 * oneWay가 다르므로 같은 scheduledStartAt에 점화 시점이 어긋남. RTT 보정으로 해결.
 *
 * @returns 측정한 RTT(ms) — 호출자가 outlier 거르거나 best-of-N 채택할 때 사용.
 */
export function recordServerNowWithRtt(
  serverTime: number,
  clientSentAt: number,
  clientReceivedAt: number,
): number {
  const rtt = clientReceivedAt - clientSentAt;
  const oneWay = rtt / 2;
  offsetMs = serverTime - clientSentAt - oneWay;
  initialized = true;
  rttCalibrated = true;
  return rtt;
}

/** offsetMs 직접 노출. localOffsetRef 초기화 시 -getServerClockOffset()로 사용. */
export function getServerClockOffset(): number {
  return offsetMs;
}

/** 한 번이라도 캡처된 적 있는지 — 아직이면 fallback (Date.now() 그대로) 유도. */
export function isServerClockInitialized(): boolean {
  return initialized;
}

/** RTT 보정 한 번이라도 성공했는지 — 디버깅/로그용. */
export function isRttCalibrated(): boolean {
  return rttCalibrated;
}

/** 현재 BE 시각 추정값 (epoch ms). */
export function estimateServerNow(): number {
  return Date.now() + offsetMs;
}
