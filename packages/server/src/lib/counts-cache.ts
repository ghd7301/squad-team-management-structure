/** 概览计数缓存，供各路由模块共用 */
type CountsData = {
  unreadNotif: number; pendingRecruitment: number; pendingComplaints: number; newEvents: number; newTraining: number;
};

const cache: Record<string, { time: number; data: CountsData }> = {};
export const CACHE_TTL = 5_000; // 5 秒

export function getCountsCache(memberId: string): CountsData | null {
  const entry = cache[memberId];
  if (entry && Date.now() - entry.time < CACHE_TTL) return entry.data;
  return null;
}

export function setCountsCache(memberId: string, data: CountsData): void {
  cache[memberId] = { time: Date.now(), data };
}

/** 清除指定用户的缓存 */
export function clearCountsCache(memberId: string): void {
  delete cache[memberId];
}

/** 清除所有用户的概览计数缓存（活动/投诉/招新变化时调用） */
export function clearAllCountsCache(): void {
  for (const key of Object.keys(cache)) {
    delete cache[key];
  }
}
