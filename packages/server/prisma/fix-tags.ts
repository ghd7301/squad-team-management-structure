import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();

async function main() {
  // 找到所有预备役但 gameId 没有队标前缀的成员
  const reserves = await p.member.findMany({
    where: { rank: 'reserve' },
    select: { id: true, gameId: true, qqNickname: true, specializations: true },
  });

  let fixed = 0;
  for (const m of reserves) {
    const specs = JSON.parse(m.specializations || '[]');
    const suffix = specs.length > 0 ? `.${specs.sort().join('')}` : '';
    const tag = `[S.T${suffix}]`;
    const newGameId = `${tag} ${m.qqNickname || m.gameId}`;
    if (newGameId !== m.gameId) {
      await p.member.update({ where: { id: m.id }, data: { gameId: newGameId } });
      console.log(`  ${m.gameId} → ${newGameId}`);
      fixed++;
    }
  }
  console.log(`\n修复 ${fixed} 人`);
  p.$disconnect();
}
main();
