import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { clearAllCountsCache, clearCountsCache } from '../lib/counts-cache.js';

const memberSelect = { select: { id: true, gameId: true, qqNickname: true, rank: true } };

function isCaptain(roles: string[]): boolean {
  return roles.some((r) => ['captain', 'vice_captain'].includes(r));
}

export async function hrRoutes(app: FastifyInstance) {
  // ── 投诉 ──
  app.get('/hr/complaints', async (request: FastifyRequest) => {
    const userId = request.user?.memberId;
    if (!userId) return { success: false, error: '请先登录' };
    const roles = request.user?.roleCodes || [];
    const isCaptain = roles.some((r) => ['captain', 'vice_captain'].includes(r));
    const where: Record<string, unknown> = {};
    if (!isCaptain) where.reporterId = userId;

    const list = await prisma.complaint.findMany({
      where, orderBy: { createdAt: 'desc' }, take: 50,
      include: {
        reporter: { select: { id: true, gameId: true, qqNickname: true } },
        target: { select: { id: true, gameId: true, qqNickname: true } },
      },
    });
    const enriched = list.map((c) => ({
      ...c,
      reporterName: c.reporter?.qqNickname || c.reporter?.gameId || c.reporterId || '',
      targetName: c.target?.qqNickname || c.target?.gameId || c.targetId || '',
    }));
    return { success: true, data: enriched };
  });

  app.post('/hr/complaints', async (request: FastifyRequest) => {
    if (!request.user?.memberId) return { success: false, error: '请先登录' };
    const body = request.body as Record<string, string>;
    const c = await prisma.complaint.create({ data: { reporterId: request.user.memberId, targetId: body.targetId || null, description: body.description } });
    clearAllCountsCache();
    return { success: true, data: c };
  });

  // PUT /hr/complaints/:id — 处理投诉
  app.put('/hr/complaints/:id', async (request: FastifyRequest) => {
    if (!isCaptain(request.user?.roleCodes || [])) return { success: false, error: '仅管理层可操作' };
    const { id } = request.params as { id: string };
    const body = request.body as { status?: string; resolution?: string };
    const userId = request.user?.memberId;
    const c = await prisma.complaint.update({
      where: { id },
      data: { status: body.status, resolution: body.resolution || null, handledBy: userId, handledAt: new Date() },
    });
    // 通知投诉人处理结果
    if (c.reporterId && body.resolution) {
      await prisma.notification.create({
        data: {
          memberId: c.reporterId,
          type: 'penalty',
          title: '投诉处理结果',
          body: `你的投诉已处理：${body.resolution}`,
        },
      }).catch(() => {});
    }
    clearAllCountsCache();
    clearCountsCache(c.reporterId);
    return { success: true, data: c };
  });

  // ── 处分 ──
  app.get('/hr/penalties', async (request: FastifyRequest) => {
    if (!request.user?.memberId) return { success: false, error: '请先登录' };
    const pWhere: Record<string, unknown> = {};
    if (!isCaptain(request.user?.roleCodes || [])) pWhere.memberId = request.user?.memberId;
    const list = await prisma.penalty.findMany({ where: pWhere, orderBy: { createdAt: 'desc' }, take: 50 });
    const enriched = await Promise.all(list.map(async (p) => {
      const m = await prisma.member.findUnique({ where: { id: p.memberId }, ...memberSelect });
      return { ...p, memberName: m?.qqNickname || m?.gameId || p.memberId };
    }));
    return { success: true, data: enriched };
  });

  app.post('/hr/penalties', async (request: FastifyRequest) => {
    if (!isCaptain(request.user?.roleCodes || [])) return { success: false, error: '仅管理层可操作' };
    const body = request.body as Record<string, string>;
    const p = await prisma.penalty.create({ data: { memberId: body.memberId, type: body.type, description: body.description, issuedBy: request.user?.id || '' } });
    return { success: true, data: p };
  });

  // ── 捐款 ──
  app.get('/hr/donations', async (request: FastifyRequest) => {
    if (!request.user?.memberId) return { success: false, error: '请先登录' };
    const q = request.query as Record<string, string>;
    const page = Math.max(1, Number(q.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(q.pageSize) || 20));
    const [list, total, totalAmount] = await Promise.all([
      prisma.donation.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      prisma.donation.count(),
      prisma.donation.aggregate({ _sum: { amount: true } }),
    ]);
    const enriched = await Promise.all(list.map(async (d) => {
      const m = await prisma.member.findUnique({ where: { id: d.memberId }, ...memberSelect });
      return { ...d, memberName: m?.qqNickname || m?.gameId || d.memberId };
    }));
    return { success: true, data: enriched, total, page, pageSize, totalAmount: totalAmount._sum.amount || 0 };
  });

  app.post('/hr/donations', async (request: FastifyRequest) => {
    const isFinanceExec = (request.user?.execDirections || []).includes('exec_finance');
    if (!isCaptain(request.user?.roleCodes || []) && !isFinanceExec) return { success: false, error: '仅管理层或资金方向可操作' };
    const body = request.body as Record<string, string>;
    const d = await prisma.donation.create({ data: { memberId: body.memberId, amount: Number(body.amount), notes: body.notes || null } });
    return { success: true, data: d };
  });

  app.delete('/hr/donations/:id', async (request: FastifyRequest) => {
    const isFinanceExec = (request.user?.execDirections || []).includes('exec_finance');
    if (!isCaptain(request.user?.roleCodes || []) && !isFinanceExec) return { success: false, error: '仅管理层或资金方向可操作' };
    const { id } = request.params as { id: string };
    const existing = await prisma.donation.findUnique({ where: { id } });
    if (!existing) return { success: false, error: '记录不存在' };
    await prisma.donation.delete({ where: { id } });
    return { success: true };
  });

  // PUT /hr/complaints/mark-read — 更新投诉红点已读时间
  app.put('/hr/complaints/mark-read', async (request: FastifyRequest) => {
    const memberId = request.user?.memberId;
    if (memberId) {
      await prisma.member.update({ where: { id: memberId }, data: { lastReadComplaints: new Date() } });
      clearAllCountsCache();
    }
    return { success: true };
  });
}
