import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
p.member.findFirst({ where: { gameId: { contains: '幻鹰' } }, select: { username: true, qqNickname: true, steamId: true } }).then((m) => {
  if (m) console.log(JSON.stringify(m));
  else console.log('not found');
  p.$disconnect();
});
