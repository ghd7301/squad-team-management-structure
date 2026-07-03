import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.execDirection.count();
  if (existing > 0) { console.log('已有方向数据，跳过'); return; }

  await prisma.execDirection.createMany({
    data: [
      { code: 'exec_recruit',        name: '新兵营管理与训练',   sortOrder: 1 },
      { code: 'exec_finance',        name: '资金管理',           sortOrder: 2 },
      { code: 'exec_teamspeak',      name: 'TeamSpeak 服务器管理', sortOrder: 3 },
      { code: 'exec_trainingserver', name: '训练服管理',         sortOrder: 4 },
      { code: 'exec_diplomacy',      name: '对外外交',           sortOrder: 5 },
      { code: 'exec_media',          name: 'B站/抖音账号运营',    sortOrder: 6 },
      { code: 'exec_competitive',    name: '赛事竞技管理',       sortOrder: 7 },
      { code: 'exec_tech',           name: '技术开发支持',       sortOrder: 8 },
      { code: 'exec_hr',             name: '人事与社区运营',     sortOrder: 9 },
    ],
  });
  console.log('已写入 9 个执行组方向');
}

main().catch(console.error).finally(() => prisma.$disconnect());
