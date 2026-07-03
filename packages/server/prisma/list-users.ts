import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
p.member.findMany({
  orderBy: [{ rank: 'asc' }, { joinDate: 'asc' }],
  select: { username: true, qqNickname: true, rank: true, gameId: true },
}).then((r) => {
  const labels: Record<string, string> = { command: '👑管理层', elite: '⭐精英', member: '正式队员', reserve: '预备役', recruit: '新兵营' };
  for (const m of r) {
    console.log(`${m.username || '(无)'}  /  123456  │ ${m.qqNickname} │ ${labels[m.rank] || m.rank}`);
  }
  p.$disconnect();
});
