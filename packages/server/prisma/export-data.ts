import { PrismaClient, Prisma } from '@prisma/client';
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

async function main() {
  const models = Prisma.dmmf.datamodel.models;
  const dump: Record<string, unknown[]> = {};

  for (const model of models) {
    const delegateName = model.name.charAt(0).toLowerCase() + model.name.slice(1);
    const delegate = (prisma as unknown as Record<string, { findMany: () => Promise<unknown[]> }>)[delegateName];
    const rows = await delegate.findMany();
    dump[model.name] = rows;
    console.log(`导出 ${model.name}: ${rows.length} 条`);
  }

  const outPath = join(__dirname, 'data-export.json');
  writeFileSync(outPath, JSON.stringify(dump, null, 2), 'utf-8');
  console.log(`\n已导出到 ${outPath}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
