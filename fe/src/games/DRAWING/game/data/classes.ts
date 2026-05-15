// 학습 모델 출력 순서대로의 49개 클래스 (bottle 제외 셋).
// 인덱스가 모델 softmax 출력 인덱스와 1:1로 매칭됨 — 절대 순서 바꾸지 말 것.
export const CLASSES = [
  "airplane", "apple", "banana", "bed", "bench",
  "bicycle", "bird", "bridge", "bus", "butterfly",
  "camera", "car", "cat", "chair", "clock",
  "cloud", "cup", "dog", "door", "eye",
  "fish", "flower", "hamburger", "hat", "helicopter",
  "house", "ice cream", "key", "knife", "lightning",
  "moon", "mountain", "pants", "pencil", "pizza",
  "radio", "rainbow", "scissors", "snowman", "soccer ball",
  "spoon", "star", "sun", "t-shirt", "table",
  "telephone", "train", "tree", "umbrella",
] as const;

export type ClassName = typeof CLASSES[number];

// 영문 → 한국어. 게임 화면/결과 화면에 표시될 키워드.
export const KO: Record<string, string> = {
  airplane: "비행기", apple: "사과", banana: "바나나", bed: "침대", bench: "벤치",
  bicycle: "자전거", bird: "새", bridge: "다리", bus: "버스", butterfly: "나비",
  camera: "카메라", car: "자동차", cat: "고양이", chair: "의자", clock: "시계",
  cloud: "구름", cup: "컵", dog: "강아지", door: "문", eye: "눈(eye)",
  fish: "물고기", flower: "꽃", hamburger: "햄버거", hat: "모자", helicopter: "헬리콥터",
  house: "집", "ice cream": "아이스크림", key: "열쇠", knife: "칼", lightning: "번개",
  moon: "달", mountain: "산", pants: "바지", pencil: "연필", pizza: "피자",
  radio: "라디오", rainbow: "무지개", scissors: "가위", snowman: "눈사람", "soccer ball": "축구공",
  spoon: "숟가락", star: "별", sun: "태양", "t-shirt": "티셔츠", table: "테이블",
  telephone: "전화기", train: "기차", tree: "나무", umbrella: "우산",
};

// 출제 풀: 학습 정확도가 낮은 2개(달/다리) + 운영 제외 6개(비행기/자전거/헬리콥터/칼/무지개/기차) 제외한 41개.
// 클래스 자체는 모델 출력에 그대로 살아있어 Top-5 표시에는 등장할 수 있다.
const EXCLUDED_FROM_PROMPT = new Set([
  "moon", "bridge",
  "airplane", "bicycle", "helicopter", "knife", "rainbow", "train",
]);
export const PROMPT_POOL: string[] = CLASSES.filter((c) => !EXCLUDED_FROM_PROMPT.has(c));

// 키워드 배너/결과 화면에 이모지로 시각화. 49개 모두 매핑.
export const EMOJI: Record<string, string> = {
  airplane: "✈️", apple: "🍎", banana: "🍌", bed: "🛏️", bench: "🪑",
  bicycle: "🚲", bird: "🐦", bridge: "🌉", bus: "🚌", butterfly: "🦋",
  camera: "📷", car: "🚗", cat: "🐱", chair: "🪑", clock: "🕐",
  cloud: "☁️", cup: "🥤", dog: "🐶", door: "🚪", eye: "👁️",
  fish: "🐟", flower: "🌸", hamburger: "🍔", hat: "👒", helicopter: "🚁",
  house: "🏠", "ice cream": "🍦", key: "🔑", knife: "🔪", lightning: "⚡",
  moon: "🌙", mountain: "⛰️", pants: "👖", pencil: "✏️", pizza: "🍕",
  radio: "📻", rainbow: "🌈", scissors: "✂️", snowman: "⛄", "soccer ball": "⚽",
  spoon: "🥄", star: "⭐", sun: "☀️", "t-shirt": "👕", table: "🪟",
  telephone: "📞", train: "🚂", tree: "🌳", umbrella: "☂️",
};
