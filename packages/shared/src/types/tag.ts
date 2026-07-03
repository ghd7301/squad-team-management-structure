import type { Specialization, TagBracket } from '../constants/index.js';

/** 队标记录 */
export interface TagRecord {
  id: string;
  memberId: string;
  bracket: TagBracket;
  baseTag: string;
  suffix: string;
  fullTag: string;
  isActive: boolean;
  assignedAt: string;
  approvedBy?: string;
}

/** 专精变更记录 */
export interface SpecializationHistory {
  id: string;
  memberId: string;
  fromSpecs: Specialization[];
  toSpecs: Specialization[];
  reason: string;
  operatorId: string;
  createdAt: string;
}
