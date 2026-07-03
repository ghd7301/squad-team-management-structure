import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../lib/prisma.js';

function checkCanManageMatch(request: FastifyRequest): boolean {
  const roles = request.user?.roleCodes || [];
  // 管理层（正副队长）
  if (roles.some((r) => ['captain', 'vice_captain'].includes(r))) return true;
  // 竞技方向执行组
  return (request.user?.execDirections || []).includes('exec_competitive');
}

export async function competitiveRoutes(app: FastifyInstance) {
  // GET /api/matches — 比赛列表
  app.get('/matches', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const matches = await prisma.match.findMany({
      orderBy: { matchTime: 'desc' },
      include: { roster: true },
    });
    return { success: true, data: matches };
  });

  // GET /api/matches/:id — 单条比赛详情
  app.get('/matches/:id', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const { id } = request.params as { id: string };
    const match = await prisma.match.findUnique({ where: { id }, include: { roster: true } });
    if (!match) return { success: false, error: '比赛不存在' };
    return { success: true, data: match };
  });

  // POST /api/matches — 创建比赛（管理层+竞技方向）
  app.post('/matches', async (request: FastifyRequest) => {
    if (!checkCanManageMatch(request)) {
      return { success: false, error: '仅管理层或竞技方向执行组可创建比赛' };
    }
    const body = request.body as Record<string, string>;
    const m = await prisma.match.create({
      data: {
        name: body.name || null, opponent: body.opponent,
        matchTime: body.matchTime, server: body.server || null,
        mapPool: body.mapPool || null,
        factions: body.factions || null, playerCount: body.playerCount ? Number(body.playerCount) : null,
        mapName: body.mapName || null, mods: body.mods || null,
      },
    });
    return { success: true, data: m };
  });

  // PUT /api/matches/:id — 更新比赛结果（管理层+竞技方向）
  app.put('/matches/:id', async (request: FastifyRequest) => {
    if (!checkCanManageMatch(request)) {
      return { success: false, error: '仅管理层或竞技方向执行组可编辑比赛' };
    }
    const { id } = request.params as { id: string };
    const body = request.body as Record<string, string>;
    const m = await prisma.match.update({
      where: { id },
      data: {
        ourScore: body.ourScore ? Number(body.ourScore) : undefined,
        oppScore: body.oppScore ? Number(body.oppScore) : undefined,
        result: body.result || null, mvpMemberId: body.mvpMemberId || null,
        vodUrl: body.vodUrl || null, povUrl: body.povUrl || null, reviewNotes: body.reviewNotes || null,
      },
    });

    // 如果设置了胜负 + MVP，自动奖励积分
    // 积分：检查是否已记录过，避免重复积分
    if (body.result && body.mvpMemberId) {
      const existingMvp = await prisma.pointsRecord.findFirst({ where: { refId: id, source: 'match_mvp' } });
      if (!existingMvp) {
        await prisma.pointsRecord.create({
          data: { memberId: body.mvpMemberId, amount: 3, reason: `MVP: ${m.opponent}`, source: 'match_mvp', refId: id },
        });
      }
    }
    if (body.result === 'win') {
      const existingWin = await prisma.pointsRecord.findFirst({ where: { refId: id, source: 'match_win' } });
      if (!existingWin) {
        const roster = await prisma.matchRoster.findMany({ where: { matchId: id } });
        for (const r of roster) {
          await prisma.pointsRecord.create({
            data: { memberId: r.memberId, amount: 1, reason: `胜利: ${m.opponent}`, source: 'match_win', refId: id },
          });
        }
      }
    }

    return { success: true, data: m };
  });

  // DELETE /api/matches/:id（管理层+竞技方向）
  app.delete('/matches/:id', async (request: FastifyRequest) => {
    if (!checkCanManageMatch(request)) {
      return { success: false, error: '仅管理层或竞技方向执行组可删除比赛' };
    }
    await prisma.match.delete({ where: { id: (request.params as { id: string }).id } });
    return { success: true };
  });

  // POST /api/matches/:id/roster — 添加参赛队员（管理层+竞技方向）
  app.post('/matches/:id/roster', async (request: FastifyRequest) => {
    if (!checkCanManageMatch(request)) {
      return { success: false, error: '仅管理层或竞技方向执行组可管理名单' };
    }
    const { id: matchId } = request.params as { id: string };
    const { memberId, role, position } = request.body as { memberId: string; role: string; position?: string };
    const exists = await prisma.matchRoster.findUnique({ where: { matchId_memberId: { matchId, memberId } } });
    if (exists) return { success: false, error: '该队员已在名单中' };
    const r = await prisma.matchRoster.create({ data: { matchId, memberId, role, position: position || null } });
    return { success: true, data: r };
  });

  // DELETE /api/matches/:id/roster/:rosterId — 移除参赛队员（管理层+竞技方向）
  app.delete('/matches/:id/roster/:rosterId', async (request: FastifyRequest) => {
    if (!checkCanManageMatch(request)) {
      return { success: false, error: '仅管理层或竞技方向执行组可管理名单' };
    }
    await prisma.matchRoster.delete({ where: { id: (request.params as { rosterId: string }).rosterId } });
    return { success: true };
  });

  // GET /api/points — 积分排行榜
  app.get('/points', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const members = await prisma.member.findMany({
      where: { status: { not: 'retired' } },
      select: { id: true, gameId: true, qqNickname: true, rank: true },
    });
    const points = await prisma.pointsRecord.groupBy({
      by: ['memberId'],
      _sum: { amount: true },
      orderBy: { _sum: { amount: 'desc' } },
      take: 20,
    });

    const map = new Map(points.map((p) => [p.memberId, p._sum.amount || 0]));
    const ranked = members
      .map((m) => ({ ...m, points: map.get(m.id) || 0 }))
      .sort((a, b) => b.points - a.points)
      .slice(0, 20);

    return { success: true, data: ranked };
  });
}
