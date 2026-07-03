import type { EventType } from '../constants/index.js';

/** 活动 */
export interface Event {
  id: string;
  title: string;
  type: EventType;
  description?: string;
  serverId?: string;
  startTime: string;
  endTime: string;
  maxAttendees?: number;
  location?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** 活动报名 */
export interface EventRegistration {
  id: string;
  eventId: string;
  memberId: string;
  status: 'registered' | 'checked_in' | 'cancelled';
  registeredAt: string;
  checkedInAt?: string;
}
