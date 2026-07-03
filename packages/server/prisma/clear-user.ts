import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
async function main() {
  const m = await p.member.findFirst({ where: { steamId: '76561199530092209' } });
  if (!m) { console.log('未找到'); return p.$disconnect(); }
  await p.member.update({
    where: { id: m.id },
    data: { username: null, passwordHash: null },
  });
  console.log('已清除：用户名和密码，可以手动注册绑定');
  p.$disconnect();
}
main();
