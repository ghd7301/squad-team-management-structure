import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const p = new PrismaClient();

// ⚠️ 初始默认密码 — 首次登录后请立即修改
const DEFAULT_PASSWORD = 'admin123';

async function main() {
  const hash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
  const jet = await p.member.findFirst({ where: { gameId: { contains: 'Jet233' } } });
  if (jet) {
    await p.member.update({ where: { id: jet.id }, data: { username: 'jet233', passwordHash: hash } });
    console.log(`Jet233 已设置。用户名: jet233，密码: ${DEFAULT_PASSWORD}（请尽快修改）`);
  }
  p.$disconnect();
}
main();
