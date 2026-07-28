import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// ⚠️ 初始默认密码 — 首次登录后请立即修改
const DEFAULT_PASSWORD = 'admin123';

async function main() {
  const hash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
  await prisma.member.update({ where: { id: 'm-001' }, data: { username: 'shadow', passwordHash: hash } });
  await prisma.member.update({ where: { id: 'm-002' }, data: { username: 'stalker', passwordHash: hash } });
  await prisma.member.update({ where: { id: 'm-010' }, data: { username: 'raven', passwordHash: hash } });
  await prisma.member.update({ where: { id: 'm-030' }, data: { username: 'hawk', passwordHash: hash } });
  console.log(`✅ 密码已设置。默认密码: ${DEFAULT_PASSWORD}，首次登录后请修改`);
}

main().finally(() => prisma.$disconnect());
