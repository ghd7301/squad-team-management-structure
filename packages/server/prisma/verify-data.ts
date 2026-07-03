import { PrismaClient, Prisma } from '@prisma/client';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

async function main() {
  const dump = JSON.parse(readFileSync(join(__dirname, 'data-export.json'), 'utf-8')) as Record<string, unknown[]>;
  const models = Prisma.dmmf.datamodel.models;

  let allMatch = true;
  for (const model of models) {
    const delegateName = model.name.charAt(0).toLowerCase() + model.name.slice(1);
    const delegate = (prisma as unknown as Record<string, { count: () => Promise<number> }>)[delegateName];
    const dbCount = await delegate.count();
    const srcCount = (dump[model.name] ?? []).length;
    const ok = dbCount === srcCount;
    if (!ok) allMatch = false;
    console.log(`${ok ? '✔' : '�’'} ${model.name}: MySQL=${dbCount} / 源=${srcCount}`);
  }
  console.log(allMatch ? '\n✅ 全部一致，数据完整' : '\n❌ 存在不一致');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
