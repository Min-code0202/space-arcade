// 게임별 한국어 명칭/설명/제작자 메타 — SlotReveal · GameHistoryBar 등에서 공용.
// 노션 게임 공식 명칭 + 한 줄 간단 설명 + 작성자.
// 영문 표기는 모두 한글로 통일.
export const GAME_META: Record<
  string,
  { color: string; ko: string; desc: string; author: string }
> = {
  BULLET_DODGE: {
    color: "#ff6b6b",
    ko: "총알 피하기",
    desc: "사방에서 날아오는 총알을 피해 60초간 살아남기",
    author: "김민재",
  },
  MZ_TYPING: {
    color: "#a0d8f0",
    ko: "MZ 타자 배틀",
    desc: "제시된 MZ 문장을 빠르고 정확하게 따라치는 타자 배틀",
    author: "김채윤",
  },
  WORD_MEMORY: {
    color: "#c0a8ff",
    ko: "단어 외우기",
    desc: "비석에 새겨진 30개 단어를 외우고 양피지에 쓰기",
    author: "김민재",
  },
  CARROT_RAID: {
    color: "#ffa040",
    ko: "당근을 지켜라!",
    desc: "당근 훔치는 토끼를 잡는 뿅망치 게임",
    author: "이효은",
  },
  PLUM_BLOSSOM_SLASH: {
    color: "#ff80c0",
    ko: "매화일섬",
    desc: "이십사수매화검법으로 수련목을 정확히 베어 쌓아 올리기",
    author: "이효은",
  },
  DASH_DASH: {
    color: "#ffe080",
    ko: "대쉬 대쉬",
    desc: "우주복 입은 오리너구리가 UFO로 60초 버티는 리듬 액션",
    author: "배재유",
  },
  IN_THE_HEXAGON: {
    color: "#80b0ff",
    ko: "인 더 헥사곤",
    desc: "회전하는 다각형 벽을 피해 60초 동안 생존하는 음악 서바이벌",
    author: "배재유",
  },
  BUBBLE_BOOM: {
    color: "#80ffd0",
    ko: "버블 붐",
    desc: "바닷속에서 숫자 방울을 1번부터 순서대로 클릭해 터뜨리기",
    author: "정재민",
  },
  MIRROR_TYPING: {
    color: "#d0d0d0",
    ko: "미러 타이핑",
    desc: "거울에 비친 단어를 정/역순으로 입력. 마지막은 거울이 깨진다",
    author: "정재민",
  },
  SPELL_CASTING: {
    color: "#a070ff",
    ko: "스펠 캐스팅",
    desc: "4원소 룬(D/F/J/K) 시퀀스를 정확히 입력해 마법사가 영창하는 게임",
    author: "김민재",
  },
  PLAGUE_APOTHECARY: {
    color: "#8a1818",
    ko: "역병 약제사",
    desc: "역병 약방에서 합이 TARGET dram인 약병 묶음을 사각형으로 골라 처방하는 게임",
    author: "배재유",
  },
  FROG_HOP: {
    color: "#5fcf76",
    ko: "개굴개굴 점핑",
    desc: "악어를 피해 늪을 지나가는 개굴씨의 점핑 생존기",
    author: "이효은",
  },
  RA_FALL: {
    color: "#d4a857",
    ko: "라 떨구기",
    desc: "이집트 사수가 60초간 활을 당겨 양궁 표적을 맞춰 태양을 떨구는 게임",
    author: "배재유",
  },
  ELEMENT_CLASH: {
    color: "#4ade80",
    ko: "원소팡",
    desc: "8x8 보드에서 인접한 원소를 바꿔 같은 원소 3개를 맞추는 마법 퍼즐",
    author: "김채윤",
  },
  DRAWING: {
    color: "#ff6b9d",
    ko: "그려라, AI",
    desc: "20초 동안 키워드를 그리면 AI가 알아맞히는 정확도가 점수가 되는 5라운드 그림 게임",
    author: "정재민",
  },
  DRILL_DOWN: {
    color: "#c89060",
    ko: "드릴 다운",
    desc: "60초 동안 행성을 굴착해 가장 깊이 도달 — 단단한 띠는 우회, 폭탄으로 연쇄 파괴",
    author: "",
  },
};
