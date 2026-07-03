import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';

type RoleGuard = string | string[] | ((request: FastifyRequest) => boolean);

export const rbacPlugin = fp(async (app: FastifyInstance) => {
  // 注册一个辅助方法供路由使用
  app.decorate('requireAuth', (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) {
      return reply.status(401).send({ success: false, error: '请先登录' });
    }
  });

  app.decorate('requirePermission', (permission: string) => {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      if (!request.user) {
        return reply.status(401).send({ success: false, error: '请先登录' });
      }
      if (!request.user.permissions.includes(permission)) {
        return reply.status(403).send({ success: false, error: '权限不足' });
      }
    };
  });
});

declare module 'fastify' {
  interface FastifyInstance {
    requireAuth: (request: FastifyRequest, reply: FastifyReply) => void;
    requirePermission: (permission: string) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}
