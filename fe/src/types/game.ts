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
  onEnd: (score: number) => void;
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
  participantCount: number;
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
