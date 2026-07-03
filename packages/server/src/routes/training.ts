import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../lib/prisma.js';

function checkCanManageTraining(request: FastifyRequest): boolean {
  const roles = request.user?.roleCodes || [];
  if (roles.some((r) => ['captain', 'vice_captain'].includes(r))) return true;
  return (request.user?.execDirections || []).length > 0;
}

export async function trainingRoutes(app: FastifyInstance) {
  // GET /api/training/subjects — 训练科目列表（可选按专精方向筛选）
  app.get('/training/subjects', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const { specialization } = request.query as Record<string, string>;
    const where: Record<string, unknown> = {};
    if (specialization) where.specialization = specialization;
    const subjects = await prisma.trainingSubject.findMany({
      where, orderBy: { sortOrder: 'asc' },
      include: { registrations: { select: { memberId: true, status: true } } },
    });
    return { success: true, data: subjects };
  });

  // POST /api/training/subjects — 创建训练科目（管理层+新兵方向）
  app.post('/training/subjects', async (request: FastifyRequest) => {
    if (!checkCanManageTraining(request)) {
      return { success: false, error: '仅管理层或执行组可创建科目' };
    }
    const body = request.body as Record<string, string>;
    const subject = await prisma.trainingSubject.create({
      data: {
        name: body.name, type: body.type || 'training', specialization: body.specialization,
        description: body.description || null, sortOrder: Number(body.sortOrder || 0),
        allowedRanks: body.allowedRanks ? JSON.stringify(body.allowedRanks) : null,
        scheduleTime: body.scheduleTime || null,
      },
    });
    return { success: true, data: subject };
  });

  // DELETE /api/training/subjects/:id — 删除训练科目（管理层+新兵方向）
  app.delete('/training/subjects/:id', async (request: FastifyRequest) => {
    if (!checkCanManageTraining(request)) {
      return { success: false, error: '仅管理层或执行组可删除科目' };
    }
    const { id } = request.params as { id: string };
    await prisma.trainingScore.deleteMany({ where: { subjectId: id } });
    await prisma.trainingSubject.delete({ where: { id } });
    return { success: true, message: '已删除' };
  });

  // POST /api/training/subjects/:id/register — 报名
  app.post('/training/subjects/:id/register', async (request: FastifyRequest) => {
    const { id: subjectId } = request.params as { id: string };
    const memberId = request.user?.memberId;
    if (!memberId) return { success: false, error: '请先登录' };
    const exists = await prisma.trainingRegistration.findUnique({ where: { memberId_subjectId: { memberId, subjectId } } });
    if (exists) return { success: false, error: exists.status === 'cancelled' ? '已取消报名，不可重复报名' : '已报名' };
    // 检查训练时间是否已过
    const subject = await prisma.trainingSubject.findUnique({ where: { id: subjectId }, select: { scheduleTime: true } });
    if (subject?.scheduleTime && new Date(subject.scheduleTime) < new Date()) {
      return { success: false, error: '训练时间已过，无法报名' };
    }
    const reg = await prisma.trainingRegistration.create({ data: { memberId, subjectId } });
    return { success: true, data: reg };
  });

  // GET /api/training/subjects/:id/export — 导出报名表（管理层+执行组）
  app.get('/training/subjects/:id/export', async (request: FastifyRequest) => {
    if (!checkCanManageTraining(request)) {
      return { success: false, error: '仅管理层或执行组可导出' };
    }
    const { id } = request.params as { id: string };
    const subj = await prisma.trainingSubject.findUnique({ where: { id }, include: { registrations: { include: { member: { select: { gameId: true, qqNickname: true, rank: true, steamId: true } } } } } });
    if (!subj) return { success: false, error: '科目不存在' };
    const rows = subj.registrations.map((r) => ({
      gameId: r.member.gameId, qqNickname: r.member.qqNickname, rank: r.member.rank, steamId: r.member.steamId,
    }));
    return { success: true, data: { subject: subj.name, rows } };
  });

  // POST /api/training/subjects/:id/cancel — 取消报名（改状态不删记录，不可再次报名）
  app.post('/training/subjects/:id/cancel', async (request: FastifyRequest) => {
    const { id: subjectId } = request.params as { id: string };
    const memberId = request.user?.memberId;
    if (!memberId) return { success: false, error: '请先登录' };
    const reg = await prisma.trainingRegistration.findUnique({ where: { memberId_subjectId: { memberId, subjectId } } });
    if (!reg) return { success: false, error: '未报名' };
    if (reg.status === 'cancelled') return { success: false, error: '已取消，不可重复操作' };
    await prisma.trainingRegistration.update({
      where: { memberId_subjectId: { memberId, subjectId } },
      data: { status: 'cancelled' },
    });
    return { success: true, message: '已取消报名' };
  });

  // GET /api/training/scores/:memberId — 某成员所有考核成绩
  app.get('/training/scores/:memberId', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const { memberId } = request.params as { memberId: string };
    const scores = await prisma.trainingScore.findMany({
      where: { memberId },
      include: { subject: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, data: scores };
  });

  // POST /api/training/scores — 录入考核成绩（管理层+新兵方向）
  app.post('/training/scores', async (request: FastifyRequest) => {
    if (!checkCanManageTraining(request)) {
      return { success: false, error: '仅管理层或执行组可评分' };
    }
    const body = request.body as { memberId: string; subjectId: string; result: string; notes?: string };
    const operatorId = request.user?.id || 'system';

    // upsert: 如果已有成绩则更新
    const score = await prisma.trainingScore.upsert({
      where: { memberId_subjectId: { memberId: body.memberId, subjectId: body.subjectId } },
      update: { result: body.result, notes: body.notes || null, scoredBy: operatorId },
      create: { memberId: body.memberId, subjectId: body.subjectId, result: body.result, notes: body.notes || null, scoredBy: operatorId },
    });

    // 检查该成员是否所有科目都已通过（用于晋升建议）
    const allScores = await prisma.trainingScore.findMany({ where: { memberId: body.memberId }, include: { subject: true } });
    const member = await prisma.member.findUnique({ where: { id: body.memberId } });
    const specs = (() => { try { return member ? JSON.parse(member.specializations) as string[] : []; } catch { return []; } })();

    // 获取该成员专精方向需要的所有科目
    const requiredSubjects = await prisma.trainingSubject.findMany({
      where: { specialization: { in: [...specs, 'common'] } },
    });
    const allPassed = requiredSubjects.length > 0 && requiredSubjects.every((s) => {
      const sc = allScores.find((sc) => sc.subjectId === s.id);
      return sc && sc.result === 'pass';
    });

    return { success: true, data: { score, allPassed, totalRequired: requiredSubjects.length, passedCount: allScores.filter((s) => s.result === 'pass').length } };
  });
}
