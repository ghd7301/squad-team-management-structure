import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const p = new PrismaClient();
async function main() {
  const hash = await bcrypt.hash('admin123', 10);
  const jet = await p.member.findFirst({ where: { gameId: { contains: 'Jet233' } } });
  if (jet) {
    await p.member.update({ where: { id: jet.id }, data: { username: 'jet233', passwordHash: hash } });
    console.log('Jet233 已设置: jet233 / admin123');
  }
  p.$disconnect();
}
main();
