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
    "방울 숫자를 1부터 순서대로 눌러야 해.",
    "순서를 틀리거나 가짜 방울을 누르면 잠깐 멈춰.",
    "빠른 노란 방울은 어렵지만 점수가 2배야.",
    "2라운드에서는 해일과 가짜 방울이 같이 나와."
  ],
  roundStart: ["좋아, 집중해서 시작하자!", "리듬 유지하면서 차분하게!", "순서만 지키면 돼!", "준비됐지? 간다!"],
  progress: ["좋아, 흐름 좋다!", "속도 유지해!", "지금 페이스 아주 좋아!", "조금만 더 밀어붙여!"],
  good: ["정확해!", "좋아!", "완벽해!", "나이스!"],
  comboHigh: ["콤보 불붙었어!", "지금 감각 최고야!", "계속 이어가!"],
  bad: ["앗, 순서가 아니야!", "실수했어!", "다음엔 침착하게!"],
  decoyHit: ["가짜 방울이야!", "페이크에 속았어!", "진짜 숫자만 노려!"],
  round2Entry: ["2라운드 시작! 가짜 방울과 해일을 조심해.", "지금부터는 변수가 많아. 숫자에만 집중!"],
  round2Pressure: ["가짜가 늘고 있어, 침착하게!", "해일 후에는 배치가 크게 바뀌어!", "순서만 절대 놓치지 마!"],
  fastCatch: ["빠른 방울 캐치 성공!", "좋아, 고난도 득점이야!", "반응 속도 최고야!"],
  tsunamiWarning: ["해일이 온다! 잠깐 뒤섞일 거야!", "주의! 큰 물결이 곧 밀려와!"],
  tsunamiAfter: ["배치가 바뀌었어, 다음 숫자부터 다시 보자!", "흐름 다시 잡고 이어가!"],
  tension: ["시간이 거의 없어!", "지금이 막판이야!"],
  roundClear: ["라운드 클리어!", "완벽한 마무리야!", "좋아, 다음 라운드로!"],
  endSuccess: ["모든 라운드 성공!", "정말 훌륭했어!", "완벽한 플레이였어!"],
  endFail: ["다음 판에서 충분히 만회할 수 있어!", "한 번 더 하면 훨씬 좋아질 거야!", "리듬만 잡으면 돼!"],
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
