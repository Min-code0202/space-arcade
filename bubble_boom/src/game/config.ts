import type { NpcLines, RoundConfig, TutorialPage } from "./types";

export const CANVAS_W = 1024;
export const CANVAS_H = 576;
export const TSUNAMI_PREP_MS = 550;
export const TSUNAMI_DURATION_MS = 1800;
export const ROUND2_EVENT_LOCK_AFTER_TSUNAMI_MS = 1600;
export const ROUND2_STABILIZE_MS = 2000;
export const TUTORIAL_STEP_MS = 2200;
export const TUTORIAL_START_DELAY_MS = 700;

export const rounds: RoundConfig[] = [
  { timeLimitSec: 25, targetCount: 20, speed: 58, wobble: 0.22, penaltyMs: 500, shuffleEverySec: 12 },
  { timeLimitSec: 35, targetCount: 20, speed: 72, wobble: 0.28, penaltyMs: 700, shuffleEverySec: 10, decoyRange: [2, 3], fastRange: [2, 4] }
];

export const npcLines: NpcLines = {
  guideStart: [
    "방울 숫자를 1부터 순서대로 눌러.",
    "순서를 틀리면 잠깐 멈춰. 가짜 방울도 조심!",
    "노란 방울은 빠르지만 맞추면 점수가 2배야.",
    "2라운드에선 가짜·빠른 방울과 해일까지 더해져."
  ],
  // 인트로 배너가 이미 "N라운드 시작!"을 크게 보여주므로 짧은 응원 위주
  roundStart: [
    "집중해서 가보자!",
    "차분하게, 순서만 지켜!",
    "리듬 유지!",
    "좋아, 간다!"
  ],
  progress: ["흐름 좋다!", "속도 유지!", "페이스 아주 좋아!", "조금만 더!"],
  good: ["정확해!", "좋아!", "완벽해!", "나이스!"],
  comboHigh: ["콤보 불붙었어!", "감각 최고야!", "이대로 이어가!"],
  bad: ["앗, 순서가 아니야!", "실수했어, 침착하게!", "다음엔 잘 보고 눌러!"],
  decoyHit: [
    "가짜 방울이야! 속지 마!",
    "채도 낮은 건 가짜야.",
    "진짜 숫자만 노려!"
  ],
  // R2는 가짜·빠른 방울·해일 3종 모두 등장 — 한 줄로 압축해서 안내
  round2Entry: [
    "2라운드! 가짜·빠른 방울과 해일을 조심해.",
    "이제부턴 변수가 많아. 숫자에만 집중!"
  ],
  // 라운드2 진행 중 랜덤 힌트 — 해일 관련 문구는 tsunamiAfter로 옮기고 여기선 제거
  round2Pressure: [
    "가짜 방울 속지 마!",
    "침착하게 순서만 지켜!",
    "다음 숫자만 보고 가자!"
  ],
  fastCatch: ["빠른 방울 캐치!", "고난도 득점!", "반응 속도 최고야!"],
  tsunamiWarning: ["해일이 온다! 곧 뒤섞일 거야!", "큰 물결이 몰려와! 주의!"],
  tsunamiAfter: ["배치가 바뀌었어. 다음 숫자부터 다시!", "흐름 다시 잡고 가자!"],
  tension: ["시간이 얼마 없어!", "지금이 막판이야!"],
  roundClear: ["라운드 클리어!", "완벽한 마무리!", "좋아, 다음으로!"],
  endSuccess: ["모든 라운드 성공!", "정말 훌륭했어!", "완벽한 플레이였어!"],
  endFail: ["다음 판에서 만회하자!", "한 번 더 하면 훨씬 나아질 거야!", "리듬만 잡으면 돼!"],
  idleLeft: "집중해보자.",
  idleRight: "좋아, 가보자!"
};

export const tutorialPages: TutorialPage[] = [
  {
    title: "튜토리얼 1/4",
    text: "방울은 1부터 차례대로 눌러야 해. 순서를 지키는 게 가장 중요해.",
    side: "left",
    line: "먼저 1번 방울부터 찾아 눌러봐."
  },
  {
    title: "튜토리얼 2/4",
    text: "1라운드는 20개를 25초 안에 처리해야 해. 빠르되 정확하게 누르자.",
    side: "right",
    line: "실수보다 정확도가 더 중요해."
  },
  {
    title: "튜토리얼 3/4",
    text: "2라운드에는 가짜 방울과 해일 이벤트가 등장해. 시선은 다음 숫자에 고정해.",
    side: "left",
    line: "가짜 방울은 유혹용이야. 속지 마!"
  },
  {
    title: "튜토리얼 4/4",
    text: "콤보를 유지하면 점수가 크게 오른다. 다음 숫자만 빠르게 추적하면 돼.",
    side: "right",
    line: "준비됐으면 바로 시작하자!"
  }
];
