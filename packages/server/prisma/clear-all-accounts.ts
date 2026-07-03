import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
p.member.updateMany({
  data: { username: null, passwordHash: null },
}).then((r) => {
  console.log(`已清除 ${r.count} 人的用户名和密码`);
  p.$disconnect();
});
