import type { FastifyInstance, FastifyRequest } from 'fastify';
import crypto from 'crypto';
import { prisma } from '../lib/prisma.js';

function randomCode(): string {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

export async function invitationRoutes(app: FastifyInstance) {
  // 生成邀请码（仅管理层）
  app.post('/invitations', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅管理层可生成邀请码' };
    }
    const body = request.body as { maxUses?: number; expiresAt?: string };
    const code = await prisma.invitationCode.create({
      data: {
        code: randomCode(),
        createdBy: request.user?.memberId || 'system',
        maxUses: body.maxUses || 1,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      },
    });
    return { success: true, data: code };
  });

  // 验证邀请码
  app.post('/invitations/verify', async (request: FastifyRequest) => {
    const { code } = request.body as { code: string };
    if (!code) return { success: false, error: '请输入邀请码' };
    const inv = await prisma.invitationCode.findUnique({ where: { code: code.toUpperCase() } });
    if (!inv) return { success: false, error: '邀请码无效' };
    if (inv.expiresAt && new Date() > inv.expiresAt) return { success: false, error: '邀请码已过期' };
    if (inv.usedCount >= inv.maxUses) return { success: false, error: '邀请码已达使用上限' };
    return { success: true, data: { valid: true } };
  });

  // 报废邀请码
  app.delete('/invitations/:id', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅管理层可操作' };
    }
    await prisma.invitationCode.delete({ where: { id: (request.params as { id: string }).id } });
    return { success: true };
  });

  // 邀请码列表（管理层）
  app.get('/invitations', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅管理层可查看' };
    }
    const list = await prisma.invitationCode.findMany({ orderBy: { createdAt: 'desc' }, take: 50 });
    return { success: true, data: list };
  });
}
