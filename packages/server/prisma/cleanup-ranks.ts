import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
async function main() {
  // 将 rank=command 的成员改为 elite（角色权限 captain/vice_captain 保持不变）
  const cmds = await p.member.findMany({ where: { rank: 'command' } });
  for (const m of cmds) {
    await p.member.update({ where: { id: m.id }, data: { rank: 'elite', status: 'elite' } });
    console.log(`${m.qqNickname}: command → elite`);
  }
  // 将 rank=executive 的成员改为 elite
  const execs = await p.member.findMany({ where: { rank: 'executive' } });
  for (const m of execs) {
    await p.member.update({ where: { id: m.id }, data: { rank: 'elite', status: 'elite' } });
    console.log(`${m.qqNickname}: executive → elite`);
  }
  console.log('完成');
  p.$disconnect();
}
main();
