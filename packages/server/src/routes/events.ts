import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { clearMgmtCountsCache } from '../lib/counts-cache.js';

export async function eventRoutes(app: FastifyInstance) {
  // GET /api/events — 列表
  app.get('/events', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const events = await prisma.event.findMany({
      orderBy: [{ startTime: 'desc' }],
      include: { registrations: { select: { id: true, memberId: true, status: true } } },
    });
    // 按类型优先级排序：正式比赛 > 训练赛 > 队内对抗 > 团建
    const typeOrder: Record<string, number> = { official_match: 0, training_match: 1, meeting: 2, review: 3, internal_scrim: 4, teambuild: 5 };
    events.sort((a, b) => (typeOrder[a.type] ?? 9) - (typeOrder[b.type] ?? 9));
    return { success: true, data: events };
  });

  // POST /api/events — 创建
  app.post('/events', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const body = request.body as Record<string, unknown>;

    // 权限判断
    const roles = request.user?.roleCodes || [];
    const isMgmt = roles.some((r) => ['captain', 'vice_captain'].includes(r));
    const execDirs = request.user?.execDirections || [];
    const isExec = execDirs.length > 0;
    const isMeetingOrReview = body.type === 'meeting' || body.type === 'review';

    // 普通队员只能创建团建
    if (!isMgmt && body.type !== 'teambuild') {
      // 执行组成员可创建开会/复盘
      if (isMeetingOrReview && isExec) {
        // allowed
      } else {
        return { success: false, error: '仅管理组或执行组可创建此类型活动，普通队员仅可创建团建活动' };
      }
    }
    // 普通队员团建上限 3 个
    if (!isMgmt && body.type === 'teambuild') {
      const userId = request.user?.memberId;
      const count = await prisma.event.count({ where: { createdBy: userId, type: 'teambuild' } });
      if (count >= 3) {
        return { success: false, error: '团建活动已达上限（3个），请删除旧活动后再创建' };
      }
    }

    // allowedRanks: 前端传数组，存为 JSON 字符串；null/空 = 全员可报名
    const allowedRanks = (body.allowedRanks as string[] | undefined);
    const allowedRanksJson = allowedRanks && allowedRanks.length > 0 ? JSON.stringify(allowedRanks) : null;

    // 比赛类活动：同步创建赛事记录
    let matchId: string | null = null;
    if (body.type === 'official_match' || body.type === 'training_match') {
      const match = await prisma.match.create({
        data: {
          name: body.title as string,
          opponent: (body.opponent as string) || '',
          matchTime: body.startTime as string,
          server: (body.location as string) || null,
          factions: (body.factions as string) || null,
          playerCount: body.playerCount ? Number(body.playerCount) : null,
          mapName: (body.mapName as string) || null,
          mods: (body.mods as string) || null,
        },
      });
      matchId = match.id;
    }

    clearMgmtCountsCache();

    const event = await prisma.event.create({
      data: {
        title: body.title as string, type: body.type as string,
        startTime: body.startTime as string, endTime: body.endTime as string,
        maxAttendees: body.maxAttendees ? Number(body.maxAttendees) : null,
        allowedRanks: allowedRanksJson,
        location: (body.location as string) || null,
        description: (body.description as string) || null,
        notice: (body.notice as string) || null,
        createdBy: request.user?.id || 'system',
        matchId,
      },
    });
    return { success: true, data: event };
  });

  // PUT /api/events/:id — 更新（管理组）
  app.put('/events/:id', async (request: FastifyRequest) => {
    const { id } = request.params as { id: string };
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅管理组可编辑活动' };
    }
    const body = request.body as Record<string, unknown>;
    const allowedRanks = (body.allowedRanks as string[] | undefined);
    const allowedRanksJson = allowedRanks && allowedRanks.length > 0 ? JSON.stringify(allowedRanks) : null;

    const event = await prisma.event.update({
      where: { id },
      data: {
        title: body.title as string, type: body.type as string,
        startTime: body.startTime as string, endTime: body.endTime as string,
        maxAttendees: body.maxAttendees ? Number(body.maxAttendees) : null,
        allowedRanks: allowedRanksJson,
        location: (body.location as string) || null,
        description: (body.description as string) || null,
      },
    });
    return { success: true, data: event };
  });

  // DELETE /api/events/:id — 删除活动（不影响关联赛事，赛事独立存档）
  app.delete('/events/:id', async (request: FastifyRequest) => {
    const { id } = request.params as { id: string };
    const roles = request.user?.roleCodes || [];
    const isMgmt = roles.some((r) => ['captain', 'vice_captain'].includes(r));
    const isHrExec = (request.user?.execDirections || []).includes('exec_hr');
    if (!isMgmt && !isHrExec) {
      return { success: false, error: '仅管理层或人事方向可删除活动' };
    }
    await prisma.event.delete({ where: { id } });
    return { success: true, message: '已删除' };
  });

  // POST /api/events/:id/register — 报名
  app.post('/events/:id/register', async (request: FastifyRequest) => {
    const { id: eventId } = request.params as { id: string };
    const memberId = request.user?.memberId;
    if (!memberId) return { success: false, error: '请先登录' };

    // 获取成员信息（等级）
    const member = await prisma.member.findUnique({ where: { id: memberId }, select: { rank: true } });
    if (!member) return { success: false, error: '成员不存在' };

    // 检查是否已有报名记录（含已取消——每人只能报名一次）
    const existing = await prisma.eventRegistration.findUnique({
      where: { eventId_memberId: { eventId, memberId } },
    });
    if (existing) return { success: false, error: existing.status === 'cancelled' ? '已取消报名，不可重复报名' : '已报名' };

    // 获取活动
    const event = await prisma.event.findUnique({ where: { id: eventId }, include: { registrations: true } });
    if (!event) return { success: false, error: '活动不存在' };

    // 检查活动是否已过期
    if (new Date(event.startTime) < new Date()) {
      return { success: false, error: '活动已经开始或已结束，无法报名' };
    }

    // 检查等级限制
    if (event.allowedRanks) {
      const allowed: string[] = (() => { try { return JSON.parse(event.allowedRanks!); } catch { return []; } })();
      if (!allowed.includes(member.rank)) {
        return { success: false, error: '你的等级不在本次活动报名范围内' };
      }
    }

    // 事务内二次检查 + 创建，防止并发超员
    let reg;
    try {
      reg = await prisma.$transaction(async (tx) => {
        const latest = await tx.event.findUnique({ where: { id: eventId }, include: { registrations: true } });
        if (!latest) throw new Error('活动不存在');
        if (latest.maxAttendees && latest.registrations.filter((r) => r.status !== 'cancelled').length >= latest.maxAttendees) {
          throw new Error('报名已满');
        }
        return tx.eventRegistration.create({ data: { eventId, memberId } });
      });
    } catch (e: unknown) {
      const msg = (e as Error)?.message || '报名失败';
      return { success: false, error: msg };
    }

    // 若活动关联了赛事，自动加入参赛名单（首发）
    if (event.matchId) {
      await prisma.matchRoster.upsert({
        where: { matchId_memberId: { matchId: event.matchId, memberId } },
        update: {},
        create: { matchId: event.matchId, memberId, role: 'starter' },
      });
    }

    clearMgmtCountsCache();
    return { success: true, data: reg };
  });

  // POST /api/events/:id/cancel — 取消报名（改状态不删记录，不可再次报名）
  app.post('/events/:id/cancel', async (request: FastifyRequest) => {
    const { id: eventId } = request.params as { id: string };
    const memberId = request.user?.memberId;
    if (!memberId) return { success: false, error: '请先登录' };
    const reg = await prisma.eventRegistration.findUnique({ where: { eventId_memberId: { eventId, memberId } } });
    if (!reg) return { success: false, error: '未报名' };
    if (reg.status === 'cancelled') return { success: false, error: '已取消，不可重复操作' };
    await prisma.eventRegistration.update({
      where: { eventId_memberId: { eventId, memberId } },
      data: { status: 'cancelled' },
    });
    clearMgmtCountsCache();
    return { success: true, message: '已取消报名' };
  });

  // GET /api/events/:id/export — 导出已报名名单（管理层 + 竞技方向执行组）
  app.get('/events/:id/export', async (request: FastifyRequest) => {
    const { id: eventId } = request.params as { id: string };
    const roles = request.user?.roleCodes || [];
    const isMgmt = roles.some((r) => ['captain', 'vice_captain'].includes(r));
    const isCompExec = (request.user?.execDirections || []).includes('exec_competitive');
    if (!isMgmt && !isCompExec) {
      return { success: false, error: '仅管理层或竞技方向执行组可导出名单' };
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: {
        registrations: {
          include: {
            member: { select: { id: true, gameId: true, qqNickname: true, rank: true, steamId: true } },
          },
        },
      },
    });
    if (!event) return { success: false, error: '活动不存在' };

    const rows = event.registrations.map((r) => ({
      gameId: r.member.gameId,
      qqNickname: r.member.qqNickname,
      rank: r.member.rank,
      steamId: r.member.steamId,
      status: r.status,
    }));

    return { success: true, data: { event: { title: event.title, startTime: event.startTime }, rows } };
  });
}
