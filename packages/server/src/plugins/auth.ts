import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';
import jwt from 'jsonwebtoken';
import { env } from '../config.js';
import { prisma } from '../lib/prisma.js';

interface AuthUser {
  id: string;
  qqOpenId: string;
  qqNickname: string;
  qqAvatar: string;
  memberId?: string;
  roleCodes: string[];
  execDirections: string[];
  permissions: string[];
  tokenVersion: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthUser;
  }
}

export const authPlugin = fp(async (app: FastifyInstance) => {
  app.decorateRequest('user', undefined);

  app.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return;

    const token = authHeader.slice(7);
    try {
      const payload = jwt.verify(token, env.JWT_SECRET) as AuthUser;
      // 校验 tokenVersion：改密码后旧 token 立即失效
      if (payload.memberId && payload.tokenVersion != null) {
        const member = await prisma.member.findUnique({ where: { id: payload.memberId }, select: { tokenVersion: true } });
        if (!member || member.tokenVersion !== payload.tokenVersion) {
          return reply.status(401).send({ success: false, error: 'token 已失效，请重新登录' });
        }
      }
      request.user = payload;
    } catch (err: unknown) {
      // token 无效/过期 → 返回 401，不再静默吞掉
      const msg = err instanceof jwt.TokenExpiredError ? 'token 已过期，请重新登录' : 'token 无效，请重新登录';
      return reply.status(401).send({ success: false, error: msg });
    }
  });
});
