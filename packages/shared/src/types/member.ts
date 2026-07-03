import type { MemberStatus, Specialization, ExecDirection } from '../constants/index.js';

/** 成员基础信息 */
export interface Member {
  id: string;
  gameId: string;
  steamId?: string;
  qqOpenId?: string;
  qqNickname?: string;
  qqAvatar?: string;
  status: MemberStatus;
  rank: string;
  specializations: Specialization[];
  execDirections: ExecDirection[];
  joinDate: string;
  availableSlots?: string;
  timezone?: string;
  mentorId?: string;
  retiredAt?: string;
  retireReason?: string;
  createdAt: string;
  updatedAt: string;
}

/** 游戏 ID 改名记录 */
export interface GameIdHistory {
  id: string;
  memberId: string;
  oldId: string;
  newId: string;
  changedAt: string;
}

/** 晋升/降级记录 */
export interface RankHistory {
  id: string;
  memberId: string;
  fromRank: string;
  toRank: string;
  reason: string;
  operatorId: string;
  createdAt: string;
}
