import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { env } from './config.js';
import { authPlugin } from './plugins/auth.js';
import { rbacPlugin } from './plugins/rbac.js';
import { healthRoutes } from './routes/health.js';
import { authRoutes } from './routes/auth.js';
import { memberRoutes } from './routes/members.js';
import { eventRoutes } from './routes/events.js';
import { trainingRoutes } from './routes/training.js';
import { announcementRoutes } from './routes/announcements.js';
import { serverRoutes } from './routes/servers.js';
import { recruitmentRoutes } from './routes/recruitment.js';
import { hrRoutes } from './routes/hr.js';
import { competitiveRoutes } from './routes/competitive.js';
import { directionRoutes } from './routes/directions.js';
import { invitationRoutes } from './routes/invitations.js';
import { publicRoutes } from './routes/public.js';


const app = Fastify({ logger: true });
const __dirname = dirname(fileURLToPath(import.meta.url));

// 静态文件服务（头像上传）
await app.register(fastifyStatic, {
  root: resolve(process.cwd(), 'uploads'),
  prefix: '/uploads/',
});

// 文件上传支持
await app.register(multipart, { limits: { fileSize: 5 * 1024 * 1024 } });

// CORS
await app.register(cors, {
  origin: (env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s: string) => s.trim()),
  credentials: true,
});

// 频率限制：全局每分钟最多 200 请求，登录/注册接口更严格
await app.register(rateLimit, {
  max: 200,
  timeWindow: '1 minute',
  keyGenerator: (request) => request.ip,
});

// 安全响应头
app.addHook('onSend', async (_request, reply) => {
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('X-Frame-Options', 'DENY');
  reply.header('X-XSS-Protection', '1; mode=block');
  reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  reply.header('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data: http://localhost:*; connect-src 'self'");
});

// 认证插件（解析 token 到 request.user）
await app.register(authPlugin);

// RBAC 权限插件（注册 requireAuth / requirePermission 装饰器）
// 当前靠前端 AdminRoute + 路由内手动校验，未全局启用 preHandler；
// 如需启用，在各路由中为敏感操作添加 preHandler: app.requirePermission('...')
await app.register(rbacPlugin);

// API 路由
await app.register(healthRoutes, { prefix: '/api' });
await app.register(authRoutes, { prefix: '/api' });
await app.register(memberRoutes, { prefix: '/api' });
await app.register(eventRoutes, { prefix: '/api' });
await app.register(trainingRoutes, { prefix: '/api' });
await app.register(announcementRoutes, { prefix: '/api' });
await app.register(serverRoutes, { prefix: '/api' });
await app.register(recruitmentRoutes, { prefix: '/api' });
await app.register(hrRoutes, { prefix: '/api' });
await app.register(competitiveRoutes, { prefix: '/api' });
await app.register(directionRoutes, { prefix: '/api' });
await app.register(invitationRoutes, { prefix: '/api' });
await app.register(publicRoutes, { prefix: '/api' });

// 启动
try {
  await app.listen({ port: env.SERVER_PORT, host: env.SERVER_HOST });
  console.log(`[server] listening on http://${env.SERVER_HOST}:${env.SERVER_PORT}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
