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
  { timeLimitSec: 25, targetCount: 20, speed: 20, wobble: 0.15, penaltyMs: 500, shuffleEverySec: 12 },
  { timeLimitSec: 35, targetCount: 20, speed: 26, wobble: 0.23, penaltyMs: 700, shuffleEverySec: 10, decoyRange: [2, 3], fastRange: [2, 4] }
];

export const npcLines: NpcLines = {
  guideStart: [
    "게임 규칙 핵심만 빠르게 알려줄게.",
    "숫자는 1부터 순서대로만 클릭해.",
    "오답이나 가짜 클릭 시 잠깐 봉인돼.",
    "2라운드는 빠른 방울과 해일이 핵심이야."
  ],
  roundStart: ["준비됐지?", "집중해서 시작하자!", "정확한 순서로 눌러줘.", "좋아, 간다!"],
  progress: ["아주 좋아!", "페이스 좋다!", "집중력 유지하고 있어!", "좋아, 계속 가자!"],
  good: ["잘했어!!", "좋아!", "잘하는데!", "완벽해!"],
  comboHigh: ["콤보 감각 최고야!", "속도까지 완벽해!", "리듬을 탔는데?"],
  bad: ["아이구!", "저런..", "숫자 순서를 다시 봐줘!"],
  decoyHit: ["앗, 가짜 방울이야!", "그건 미끼였어!", "가짜 방울 클릭! 잠깐 멈춰!"],
  round2Entry: ["2라운드야! 잠깐 배치를 읽고 시작하자!", "이제 교란이 들어와. 먼저 흐름부터 잡자!"],
  round2Pressure: ["가짜와 빠른 방울이 섞였어!", "움직임이 빨라졌어. 목표 숫자부터!", "미끼가 섞였어. 숫자 확인!"],
  fastCatch: ["빠른 방울도 잘 잡았어!", "속도 올라가도 침착해!", "좋아, 빠른 녀석 처리 완료!"],
  tsunamiWarning: ["으악 해일이 발생했어! 곧 방울이 섞여!", "해일 경보! 방울 위치가 바뀔 거야!"],
  tsunamiAfter: ["섞였어! 번호를 다시 찾아!", "흐름 유지해, 당황하지 마!"],
  tension: ["시간이 얼마 안 남았어!", "끝까지 집중!"],
  roundClear: ["라운드 클리어!", "완벽한 진행이야!", "좋아, 다음 라운드로!"],
  endSuccess: ["모든 라운드 성공!", "정말 잘했어!", "최고 기록이야!"],
  endFail: ["아쉬워, 다시 도전하자!", "다음엔 더 잘할 수 있어!", "호흡 가다듬고 재도전!"],
  idleLeft: "...",
  idleRight: "좋아!"
};

export const tutorialPages: TutorialPage[] = [
  {
    title: "튜토리얼 1/4",
    text: "목표는 숫자 방울을 1부터 순서대로 눌러 전부 제거하는 거야.",
    side: "left",
    line: "다음 목표 숫자를 먼저 찾아."
  },
  {
    title: "튜토리얼 2/4",
    text: "1라운드는 20개를 25초 안에 지우면 클리어야. 실수하면 템포가 끊겨.",
    side: "right",
    line: "속도보다 순서 정확도가 우선."
  },
  {
    title: "튜토리얼 3/4",
    text: "2라운드는 20개를 35초 안에 제거해야 해. 가짜 방울과 빠른 방울이 섞여.",
    side: "left",
    line: "가짜는 숫자가 있어도 오답 처리돼."
  },
  {
    title: "튜토리얼 4/4",
    text: "콤보를 유지하면 점수 이득이 커져. 해일이 오면 목표 숫자 위치를 다시 확인해. 잠시 후 시작!",
    side: "right",
    line: "준비 완료? 지금 바로 시작한다!"
  }
];
