import type { FastifyInstance } from 'fastify';
import type { ApiResponse } from '@st-squad/shared';

export async function healthRoutes(app: FastifyInstance) {
  app.get('/health', async () => {
    return { success: true, data: { status: 'ok', uptime: process.uptime() } };
  });
}
