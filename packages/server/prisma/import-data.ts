import { PrismaClient, Prisma } from '@prisma/client';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

async function main() {
  const dataPath = join(__dirname, 'data-export.json');
  const dump = JSON.parse(readFileSync(dataPath, 'utf-8')) as Record<string, Record<string, unknown>[]>;

  const models = Prisma.dmmf.datamodel.models;

  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=0');

      for (const model of models) {
        const rows = dump[model.name] ?? [];
        if (rows.length === 0) {
          console.log(`跳过 ${model.name}: 0 条`);
          continue;
        }
        const delegateName = model.name.charAt(0).toLowerCase() + model.name.slice(1);
        const delegate = (tx as unknown as Record<string, { createMany: (a: unknown) => Promise<{ count: number }> }>)[delegateName];
        const res = await delegate.createMany({ data: rows, skipDuplicates: true });
        console.log(`导入 ${model.name}: ${res.count}/${rows.length} 条`);
      }

      await tx.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS=1');
    },
    { timeout: 120000, maxWait: 120000 }
  );

  console.log('\n导入完成');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
