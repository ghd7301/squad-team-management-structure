import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { clearAllCountsCache } from '../lib/counts-cache.js';

export async function recruitmentRoutes(app: FastifyInstance) {
  // 公开：提交入队申请（无需登录）
  app.post('/recruitment/apply', async (request: FastifyRequest) => {
    const body = request.body as Record<string, string>;

    // 防重复：检查是否已有 pending/approved 的申请
    const existing = await prisma.recruitmentApplication.findFirst({
      where: { gameId: body.gameId, status: { in: ['pending', 'approved'] } },
    });
    if (existing) {
      return { success: false, error: '你已提交过申请，请等待审核结果' };
    }

    const app = await prisma.recruitmentApplication.create({
      data: {
        gameId: body.gameId, age: body.age ? Number(body.age) : null,
        specialization: body.specialization || '', availableSlots: body.availableSlots || '',
        reason: body.reason || '', referrer: body.referrer || '', source: body.source || '',
      },
    });
    return { success: true, data: app };
  });

  // 管理：申请列表（管理层 + 新兵方向执行组）
  app.get('/recruitment', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    const isMgmt = roles.some((r) => ['captain', 'vice_captain'].includes(r));
    const isRecruitExec = (request.user?.execDirections || []).includes('exec_recruit');
    if (!isMgmt && !isRecruitExec) {
      return { success: false, error: '仅管理层或新兵方向执行组可查看' };
    }
    const { status } = request.query as Record<string, string>;
    const where: Record<string, unknown> = {};
    if (status && status !== 'all') where.status = status;
    const apps = await prisma.recruitmentApplication.findMany({ where, orderBy: { createdAt: 'desc' } });
    return { success: true, data: apps };
  });

  // 管理：审核（管理层 + 新兵方向执行组）
  app.post('/recruitment/:id/review', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    const isMgmt = roles.some((r) => ['captain', 'vice_captain'].includes(r));
    const isRecruitExec = (request.user?.execDirections || []).includes('exec_recruit');
    if (!isMgmt && !isRecruitExec) {
      return { success: false, error: '仅管理层或新兵方向执行组可审核' };
    }
    const { id } = request.params as { id: string };
    const { status, notes } = request.body as { status: string; notes?: string };

    // 黑名单申请不可通过
    if (status === 'approved') {
      const existing = await prisma.recruitmentApplication.findUnique({ where: { id } });
      if (existing?.status === 'blacklisted') {
        return { success: false, error: '黑名单成员不可通过审核' };
      }
    }

    const app = await prisma.recruitmentApplication.update({
      where: { id },
      data: { status, reviewerNotes: notes || null, reviewedBy: request.user?.id || null, reviewedAt: new Date() },
    });

    // 如果通过审核，激活已创建的成员（注册时已建 Member，带密码，status=applying）
    if (status === 'approved') {
      // 从 reason 中提取 Steam64 找到之前创建的 Member
      const steamMatch = app.reason?.match(/Steam64:\s*(\d{17})/);
      if (steamMatch) {
        const existing = await prisma.member.findFirst({ where: { steamId: steamMatch[1], status: 'applying' } });
        if (existing) {
          await prisma.member.update({
            where: { id: existing.id },
            data: { status: 'recruit', rank: 'recruit' },
          });
        }
      }
    }

    clearAllCountsCache();
    return { success: true, data: app };
  });

  // PUT /recruitment/mark-read — 更新招新红点已读时间
  app.put('/recruitment/mark-read', async (request: FastifyRequest) => {
    const memberId = request.user?.memberId;
    if (memberId) {
      await prisma.member.update({ where: { id: memberId }, data: { lastReadRecruitment: new Date() } });
      clearAllCountsCache();
    }
    return { success: true };
  });
}
