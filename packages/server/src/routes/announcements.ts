import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { getCountsCache, setCountsCache, clearCountsCache, CACHE_TTL } from '../lib/counts-cache.js';

function checkCanAnnounce(request: FastifyRequest): boolean {
  const roles = request.user?.roleCodes || [];
  // 管理层（正副队长）
  if (roles.some((r) => ['captain', 'vice_captain'].includes(r))) return true;
  // 执行组成员（有任意方向）
  return (request.user?.execDirections || []).length > 0;
}

export async function announcementRoutes(app: FastifyInstance) {
  app.get('/announcements', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const list = await prisma.announcement.findMany({ orderBy: { createdAt: 'desc' } });
    return { success: true, data: list.map((a) => ({ ...a, ranks: a.category })) };
  });

  app.post('/announcements', async (request: FastifyRequest) => {
    if (!checkCanAnnounce(request)) {
      return { success: false, error: '仅管理层或执行组可发布公告' };
    }
    const userId = request.user?.memberId;
    const body = request.body as Record<string, unknown>;
    const title = body.title as string;
    const content = body.content as string;
    const ranks = (body.ranks as string[]) || [];
    const ranksJson = ranks.length > 0 ? JSON.stringify(ranks) : '';

    const a = await prisma.announcement.create({
      data: { title, content, category: ranksJson, createdBy: userId || 'system' },
    });

    // 通知指定等级的成员（未选=全员）
    const where: Record<string, unknown> = { status: { not: 'retired' } };
    if (ranks.length > 0) where.rank = { in: ranks };
    const activeMembers = await prisma.member.findMany({
      where,
      select: { id: true },
    });
    if (activeMembers.length > 0) {
      await prisma.notification.createMany({
        data: activeMembers.map((m) => ({
          memberId: m.id,
          type: 'announcement',
          title: `新公告：${title}`,
          body: content.slice(0, 100) + (content.length > 100 ? '...' : ''),
        })),
      });
    }

    return { success: true, data: a };
  });

  app.delete('/announcements/:id', async (request: FastifyRequest) => {
    if (!checkCanAnnounce(request)) {
      return { success: false, error: '仅管理层或执行组可删除公告' };
    }
    await prisma.announcement.delete({ where: { id: (request.params as { id: string }).id } });
    return { success: true };
  });

  // 概览计数（侧边栏红点）— 5 秒缓存
  app.get('/overview-counts', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const memberId = request.user?.memberId;
    if (!memberId) return { success: true, data: {} };

    const cached = getCountsCache(memberId);
    if (cached) return { success: true, data: cached };

    const roles = request.user?.roleCodes || [];
    const isMgmt = roles.some((r) => ['captain', 'vice_captain'].includes(r));

    // 拉取已读时间戳
    const member = await prisma.member.findUnique({ where: { id: memberId }, select: { lastReadNotif: true, lastReadRecruitment: true, lastReadComplaints: true } });
    const lastNotif = member?.lastReadNotif?.toISOString();
    const lastRecruit = member?.lastReadRecruitment?.toISOString();
    const lastComplaint = member?.lastReadComplaints?.toISOString();

    const now = new Date().toISOString();
    const [unreadNotif, pendingRecruitment, pendingComplaints, newEvents, newTraining] = await Promise.all([
      prisma.notification.count({ where: { memberId, isRead: false, ...(lastNotif ? { createdAt: { gt: lastNotif } } : {}) } }),
      isMgmt ? prisma.recruitmentApplication.count({ where: { status: 'pending', ...(lastRecruit ? { createdAt: { gt: lastRecruit } } : {}) } }) : Promise.resolve(0),
      isMgmt ? prisma.complaint.count({ where: { status: 'pending', ...(lastComplaint ? { createdAt: { gt: lastComplaint } } : {}) } }) : Promise.resolve(0),
      prisma.event.count({
        where: { startTime: { gte: now }, registrations: { none: { memberId } } },
      }),
      prisma.trainingSubject.count({
        where: {
          OR: [
            { scheduleTime: null },
            { scheduleTime: { gte: now } },
          ],
          registrations: { none: { memberId } },
        },
      }),
    ]);

    const data = { unreadNotif, pendingRecruitment, pendingComplaints, newEvents, newTraining };
    setCountsCache(memberId, data);
    return { success: true, data };
  });

  // 通知
  app.get('/notifications', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const memberId = request.user?.memberId;
    if (!memberId) return { success: true, data: [] };
    const list = await prisma.notification.findMany({ where: { memberId }, orderBy: { createdAt: 'desc' }, take: 50 });
    return { success: true, data: list };
  });

  app.post('/notifications/read-all', async (request: FastifyRequest) => {
    const memberId = request.user?.memberId;
    if (memberId) {
      await prisma.notification.updateMany({ where: { memberId, isRead: false }, data: { isRead: true } });
      await prisma.member.update({ where: { id: memberId }, data: { lastReadNotif: new Date() } });
      clearCountsCache(memberId);
    }
    return { success: true };
  });

  app.get('/notifications/unread-count', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const memberId = request.user?.memberId;
    if (!memberId) return { success: true, data: { count: 0 } };
    const count = await prisma.notification.count({ where: { memberId, isRead: false } });
    return { success: true, data: { count } };
  });
}
