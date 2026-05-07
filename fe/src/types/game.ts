import { Client } from "@stomp/stompjs";

export interface Timer {
  durationSeconds: number;
  serverNow: string;
  serverStartedAt: string;
}

export interface Player {
  nickname: string;
}

export interface RankEntry {
  nickname: string;
  score: number;
  rank: number;
}

export interface GameModuleProps {
  config: unknown;
  timer: Timer;
  players: Player[];
  myNickname: string;
  liveRanking: RankEntry[];
  socket: Client;
  // 게임 종료 시 호출. score = 플랫폼에 적재할 값(rank-based 등 게임 자율).
  // finalRanking을 함께 전달하면 GamePage가 '게임 내부 랭킹' 단계에서 사용.
  // 안 보내면 GamePage는 곧장 GAME_INTERMEDIATE_RANK / GAME_END 대기로 넘어감.
  onEnd: (score: number, finalRanking?: RankEntry[]) => void;
}

export interface SocketEvent<T = unknown> {
  eventType: string;
  payload: T;
}

export interface RoomSyncPayload {
  title: string;
  hostNickname: string;
  gameCount: number;
  status: string;
  /** ROOM_SYNC에 포함되면 대기실 등에서 공개/비공개 표시에 사용 */
  visibility?: "PUBLIC" | "PRIVATE";
  participantCount: number;
  /** ROOM_SYNC에 포함 — 대기실에서 초대 코드 표시(참가자 공통) */
  invitePin?: string | null;
  createdAt: string;
  participantNicknames: string[];
}

export interface RoomJoinPayload {
  nickname: string;
  participantCount: number;
}

export interface RoomLeavePayload {
  leftNickname: string;
  participantCount: number;
}

export interface GameLoadPayload {
  currentGameOrder: number;
  totalGameCount: number;
  gameId: number;
  gameType: string;
  title: string;
  description: string;
  estimatedSeconds: number;
  timer: Timer;
  config: string;
  author: string;
  gameHistories: string[];
  /**
   * 다음 게임이 시작되는 절대 epoch ms. BE의 handler.start 시점 기준 계산값.
   * GamePage가 슬롯/포탈 deadline으로 사용 — scheduledStartAt 도달 시 슬롯/포탈을 즉시 컷하고 게임 모듈 mount.
   * BE가 아직 이 필드를 안 보내면 undefined — FE는 *_START 이벤트 fallback으로 처리.
   */
  scheduledStartAt?: number;
}

export interface RankPayload {
  rank: number;
  score: number;
  participants: RankEntry[];
}

export interface EndRoomPayload {
  title: string;
  rank: number;
  score: number;
  participants: RankEntry[];
}
