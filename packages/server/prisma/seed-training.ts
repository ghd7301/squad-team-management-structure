import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

async function main() {
  const subjects = [
    // common
    { name: '通讯规范', specialization: 'common', description: '报点格式、TS 频道纪律、紧急呼叫流程', sortOrder: 1 },
    { name: '战队规章制度', specialization: 'common', description: '行为守则、编制体系、队标规则', sortOrder: 2 },
    // I - 步兵
    { name: '枪械使用', specialization: 'I', description: '各阵营主武器操作、换弹时机、抑制火力', sortOrder: 10 },
    { name: '投掷物', specialization: 'I', description: '烟雾弹掩护、手雷清房、榴弹发射器', sortOrder: 11 },
    { name: '医疗流程', specialization: 'I', description: '救人顺序、绷带/药包使用、拖拽伤员', sortOrder: 12 },
    { name: '工兵铲修建', specialization: 'I', description: '工事修建/拆除、铁丝网/沙袋布置', sortOrder: 13 },
    { name: '战术走位', specialization: 'I', description: '进攻/防守队形、火力掩护、建筑清房', sortOrder: 14 },
    // H - 直升机
    { name: '基础飞行', specialization: 'H', description: '悬停、降落、低空飞行', sortOrder: 20 },
    { name: '战术飞行', specialization: 'H', description: '热降落/热起飞、战区规避、地形掩护', sortOrder: 21 },
    { name: '补给投放', specialization: 'H', description: '精准空投弹药/建材、多点往返路线', sortOrder: 22 },
    { name: '空中侦察', specialization: 'H', description: '战区敌情报告、着陆区安全评估', sortOrder: 23 },
    // V - 载具
    { name: '装甲车操作', specialization: 'V', description: '驾驶、炮手协同、维修站使用', sortOrder: 30 },
    { name: '坦克操作', specialization: 'V', description: '主炮射击、装甲角度、观瞄配合', sortOrder: 31 },
    { name: '载具协同', specialization: 'V', description: '步坦协同、载具掩护步兵推进', sortOrder: 32 },
    { name: '反载具作战', specialization: 'V', description: '火箭筒/导弹使用、伏击位置选择', sortOrder: 33 },
    // C - 指挥官
    { name: '地图标记与判读', specialization: 'C', description: 'HAB/FOB 选址逻辑、地图网格报点', sortOrder: 40 },
    { name: '资源调度', specialization: 'C', description: '补给卡路线规划、弹药/建材分配', sortOrder: 41 },
    { name: '战术指挥', specialization: 'C', description: '进攻/防守指令下达、多 Squad 协同', sortOrder: 42 },
    { name: 'TS 通讯指挥', specialization: 'C', description: '指挥官频道与 Squad 频道切换、指令传达链', sortOrder: 43 },
  ];

  // 先清空再重建（开发阶段）
  await prisma.trainingScore.deleteMany();
  await prisma.trainingSubject.deleteMany();
  for (const s of subjects) {
    await prisma.trainingSubject.create({ data: s });
  }
  console.log(`✅ ${subjects.length} training subjects seeded`);
}

main().finally(() => prisma.$disconnect());
