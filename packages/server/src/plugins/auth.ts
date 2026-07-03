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

  app.addHook('onRequest', async (request: FastifyRequest) => {
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return;

    const token = authHeader.slice(7);
    try {
      const payload = jwt.verify(token, env.JWT_SECRET) as AuthUser;
      // 校验 tokenVersion：改密码后旧 token 立即失效
      if (payload.memberId && payload.tokenVersion != null) {
        const member = await prisma.member.findUnique({ where: { id: payload.memberId }, select: { tokenVersion: true } });
        if (!member || member.tokenVersion !== payload.tokenVersion) {
          return;
        }
      }
      request.user = payload;
    } catch {
      // token 无效，不阻断请求
    }
  });
});
