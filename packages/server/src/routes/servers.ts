import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../lib/prisma.js';

function isCaptain(roles: string[]): boolean {
  return roles.some((r) => ['captain', 'vice_captain'].includes(r));
}

export async function serverRoutes(app: FastifyInstance) {
  app.get('/servers', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const servers = await prisma.server.findMany({ orderBy: { createdAt: 'asc' } });
    return { success: true, data: servers };
  });

  app.post('/servers', async (request: FastifyRequest) => {
    const isServerExec = (request.user?.execDirections || []).some((d: string) => ['exec_teamspeak', 'exec_trainingserver'].includes(d));
    if (!isCaptain(request.user?.roleCodes || []) && !isServerExec) return { success: false, error: '仅管理层或服务器方向可操作' };
    const body = request.body as Record<string, string>;
    const s = await prisma.server.create({
      data: { name: body.name, type: body.type, ipPort: body.ipPort, region: body.region || null, maxPlayers: body.maxPlayers ? Number(body.maxPlayers) : null, notes: body.notes || null },
    });
    return { success: true, data: s };
  });

  app.put('/servers/:id', async (request: FastifyRequest) => {
    const isServerExec = (request.user?.execDirections || []).some((d: string) => ['exec_teamspeak', 'exec_trainingserver'].includes(d));
    if (!isCaptain(request.user?.roleCodes || []) && !isServerExec) return { success: false, error: '仅管理层或服务器方向可操作' };
    const { id } = request.params as { id: string };
    const body = request.body as Record<string, string>;
    const s = await prisma.server.update({
      where: { id },
      data: { name: body.name, type: body.type, ipPort: body.ipPort, region: body.region || null, maxPlayers: body.maxPlayers ? Number(body.maxPlayers) : null, notes: body.notes || null },
    });
    return { success: true, data: s };
  });

  app.delete('/servers/:id', async (request: FastifyRequest) => {
    const isServerExec = (request.user?.execDirections || []).some((d: string) => ['exec_teamspeak', 'exec_trainingserver'].includes(d));
    if (!isCaptain(request.user?.roleCodes || []) && !isServerExec) return { success: false, error: '仅管理层或服务器方向可操作' };
    await prisma.server.delete({ where: { id: (request.params as { id: string }).id } });
    return { success: true };
  });

  // ── 服务器租金缴纳记录 ──
  app.get('/servers/:id/payments', async (request: FastifyRequest) => {
    const isServerExec = (request.user?.execDirections || []).some((d: string) => ['exec_teamspeak', 'exec_trainingserver'].includes(d));
    if (!isCaptain(request.user?.roleCodes || []) && !isServerExec) return { success: false, error: '仅管理层或服务器方向可查看' };
    const { id } = request.params as { id: string };
    const payments = await prisma.serverPayment.findMany({
      where: { serverId: id },
      orderBy: { paidAt: 'desc' },
    });
    return { success: true, data: payments };
  });

  app.post('/servers/:id/payments', async (request: FastifyRequest) => {
    const isServerExec = (request.user?.execDirections || []).some((d: string) => ['exec_teamspeak', 'exec_trainingserver'].includes(d));
    if (!isCaptain(request.user?.roleCodes || []) && !isServerExec) return { success: false, error: '仅管理层或服务器方向可操作' };
    const { id: serverId } = request.params as { id: string };
    const body = request.body as { amount: number; period: string; notes?: string };
    const p = await prisma.serverPayment.create({
      data: { serverId, amount: body.amount, period: body.period, notes: body.notes || null },
    });
    return { success: true, data: p };
  });

  app.delete('/servers/:id/payments/:paymentId', async (request: FastifyRequest) => {
    const isServerExec = (request.user?.execDirections || []).some((d: string) => ['exec_teamspeak', 'exec_trainingserver'].includes(d));
    if (!isCaptain(request.user?.roleCodes || []) && !isServerExec) return { success: false, error: '仅管理层或服务器方向可操作' };
    await prisma.serverPayment.delete({ where: { id: (request.params as { paymentId: string }).paymentId } });
    return { success: true };
  });
}
