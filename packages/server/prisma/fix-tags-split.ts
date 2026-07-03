import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();

// 新格式：多专精拆分
function fixTag(oldGameId: string, specs: string[], qqNickname: string): string {
  if (specs.length <= 1) return oldGameId;
  // 识别包围符
  const bracketMatch = oldGameId.match(/^([=\-\[].*) /);
  if (!bracketMatch) return oldGameId;
  const bracket = bracketMatch[0][0]; // = - or [
  const sorted = specs.sort();
  const parts = sorted.map((s) => {
    if (bracket === '=') return `=S.T.${s}=`;
    if (bracket === '-') return `-S.T.${s}-`;
    return `[S.T.${s}]`;
  });
  return `${parts.join(' ')} ${qqNickname || oldGameId.replace(/^.* /, '')}`;
}

async function main() {
  const members = await p.member.findMany({
    where: { status: { not: 'retired' } },
    select: { id: true, gameId: true, specializations: true, qqNickname: true },
  });
  let fixed = 0;
  for (const m of members) {
    const specs = JSON.parse(m.specializations || '[]');
    if (specs.length <= 1) continue;
    const newId = fixTag(m.gameId, specs, m.qqNickname || '');
    if (newId !== m.gameId) {
      await p.member.update({ where: { id: m.id }, data: { gameId: newId } });
      console.log(`${m.gameId} → ${newId}`);
      fixed++;
    }
  }
  console.log(`\nfixed ${fixed} members`);
  p.$disconnect();
}
main();
