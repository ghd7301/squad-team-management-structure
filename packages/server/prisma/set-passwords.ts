import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const hash = await bcrypt.hash('admin123', 10);
  await prisma.member.update({ where: { id: 'm-001' }, data: { username: 'shadow', passwordHash: hash } });
  await prisma.member.update({ where: { id: 'm-002' }, data: { username: 'stalker', passwordHash: hash } });
  await prisma.member.update({ where: { id: 'm-010' }, data: { username: 'raven', passwordHash: hash } });
  await prisma.member.update({ where: { id: 'm-030' }, data: { username: 'hawk', passwordHash: hash } });
  console.log('✅ Passwords set. Login: shadow/admin123, stalker/admin123, etc.');
}

main().finally(() => prisma.$disconnect());
