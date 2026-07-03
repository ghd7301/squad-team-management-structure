import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
const p = new PrismaClient();
async function main() {
  // 删掉旧邀请码
  await p.invitationCode.deleteMany();
  // 生成新的（99次，无过期）
  const code = crypto.randomBytes(4).toString('hex').toUpperCase();
  await p.invitationCode.create({
    data: { code, createdBy: 'system', maxUses: 99 },
  });
  console.log(`新邀请码: ${code}  （可用99次）`);
  p.$disconnect();
}
main();
