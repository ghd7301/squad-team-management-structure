import type { FastifyInstance, FastifyRequest } from 'fastify';
import { prisma } from '../lib/prisma.js';

function isCaptain(roles: string[]): boolean {
  return roles.some((r) => ['captain', 'vice_captain'].includes(r));
}

export async function directionRoutes(app: FastifyInstance) {
  // GET /api/directions — 方向列表
  app.get('/directions', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const dirs = await prisma.execDirection.findMany({ orderBy: { sortOrder: 'asc' } });
    return { success: true, data: dirs };
  });

  // POST /api/directions — 新建方向（管理组）
  app.post('/directions', async (request: FastifyRequest) => {
    if (!isCaptain(request.user?.roleCodes || [])) return { success: false, error: '仅正副队长可操作' };
    const body = request.body as { code: string; name: string; description?: string };
    const code = (body.code || '').trim();
    const name = (body.name || '').trim();
    if (!code) return { success: false, error: '请输入方向代码' };
    if (!/^[a-z][a-z0-9_]*$/.test(code)) return { success: false, error: '方向代码仅允许小写字母开头，可含数字和下划线' };
    if (!name) return { success: false, error: '请输入方向名称' };
    try {
      const d = await prisma.execDirection.create({
        data: { code, name, description: (body.description || '').trim() || null },
      });
      return { success: true, data: d };
    } catch (e: unknown) {
      if ((e as { code?: string }).code === 'P2002') return { success: false, error: `方向代码 "${code}" 已存在` };
      throw e;
    }
  });

  // PUT /api/directions/:id — 编辑（管理组）
  app.put('/directions/:id', async (request: FastifyRequest) => {
    if (!isCaptain(request.user?.roleCodes || [])) return { success: false, error: '仅正副队长可操作' };
    const { id } = request.params as { id: string };
    const body = request.body as { name?: string; description?: string };
    const d = await prisma.execDirection.update({ where: { id }, data: body });
    return { success: true, data: d };
  });

  // DELETE /api/directions/:id — 删除（管理组）
  app.delete('/directions/:id', async (request: FastifyRequest) => {
    if (!isCaptain(request.user?.roleCodes || [])) return { success: false, error: '仅正副队长可操作' };
    await prisma.execDirection.delete({ where: { id: (request.params as { id: string }).id } });
    return { success: true };
  });
}
