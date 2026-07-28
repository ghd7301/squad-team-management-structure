import { PrismaClient } from '@prisma/client';
import XLSX from 'xlsx';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// ⚠️ 批量导入默认密码 — 导入后请通知成员修改
const DEFAULT_PASSWORD = '123456';

// 队标 → 等级映射
function parseTag(tag: string): { rank: string; specs: string[] } {
  const clean = tag.trim();
  // =S.T.X= → elite
  if (clean.startsWith('=')) {
    const spec = clean.replace(/[=S.T.]/g, '') || '';
    return { rank: 'elite', specs: spec ? [spec] : [] };
  }
  // -S.T.X- → member
  if (clean.startsWith('-')) {
    const spec = clean.replace(/[-S.T.]/g, '') || '';
    return { rank: 'member', specs: spec ? [spec] : [] };
  }
  // [S.T.X] / [S.T] → reserve（预备役）
  if (clean.startsWith('[')) {
    const spec = clean.replace(/[\[S.T.\]]/g, '') || '';
    return { rank: 'reserve', specs: spec ? [spec] : [] };
  }
  // 无队标 → recruit
  return { rank: 'recruit', specs: [] };
}

function makeGameId(rank: string, specs: string[], nickname: string): string {
  if (rank === 'recruit') return nickname;
  const suffix = specs.sort().join('');
  const tagSuffix = suffix ? `.${suffix}` : '';
  switch (rank) {
    case 'reserve': return `[S.T${tagSuffix}] ${nickname}`;
    case 'member': return `-S.T${tagSuffix}- ${nickname}`;
    case 'elite': case 'executive': case 'command': return `=S.T${tagSuffix}= ${nickname}`;
    default: return nickname;
  }
}

function generateUsername(name: string, idx: number): string {
  const eng = name.match(/[a-zA-Z0-9_]+/);
  const base = eng ? eng[0].toLowerCase() : 'user';
  return `${base}_${idx}`;
}

async function main() {
  // 读取 Excel
  const wb = XLSX.readFile('E:\\Squad-ST\\64位.xlsx');
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows: (string | undefined)[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

  // 清空现有成员（级联删除）
  console.log('清空现有数据...');
  await prisma.eventRegistration.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.matchRoster.deleteMany();
  await prisma.match.deleteMany();
  await prisma.pointsRecord.deleteMany();
  await prisma.donation.deleteMany();
  await prisma.penalty.deleteMany();
  await prisma.complaint.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.trainingScore.deleteMany();
  await prisma.trainingSubject.deleteMany();
  await prisma.recruitmentApplication.deleteMany();
  await prisma.adminLog.deleteMany();
  await prisma.serverPayment.deleteMany();
  await prisma.server.deleteMany();
  await prisma.tagRecord.deleteMany();
  await prisma.gameIdHistory.deleteMany();
  await prisma.rankHistory.deleteMany();
  await prisma.specializationHistory.deleteMany();
  await prisma.roleAssignment.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.member.deleteMany();
  console.log('已清空。');

  const created: string[] = [];
  let seq = 0;

  // 解析主表（A-E列，从 row index 2 开始，跳过 header）
  for (let i = 2; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const tag = String(row[0] || '').trim();
    const name = String(row[1] || '').trim();
    const steamId = String(row[2] || '').trim();
    const role = String(row[4] || '').trim();

    if (!name || name === '' || name === 'id' || name === '64位' || name === '队标' || name === '新兵营') continue;

    const { rank: baseRank, specs } = parseTag(tag);
    let rank = baseRank;
    let roleCode = baseRank;

    // 队长/副队长
    if (role.includes('队长') && !role.includes('副')) {
      rank = 'command';
      roleCode = 'captain';
    } else if (role.includes('副队长')) {
      rank = 'command';
      roleCode = 'vice_captain';
    }

    const gameId = makeGameId(rank, specs, name);
    const username = generateUsername(name, ++seq);
    const passwordHash = bcrypt.hashSync(DEFAULT_PASSWORD, 10);

    const member = await prisma.member.create({
      data: {
        gameId,
        steamId: steamId || null,
        qqNickname: name,
        username,
        passwordHash,
        status: rank,
        rank,
        specializations: JSON.stringify(specs),
        execDirections: JSON.stringify([]),
        joinDate: '2025-01-01',
        availableSlots: '',
        timezone: 'GMT+8',
      },
    });

    // 分配角色
    const dbRole = await prisma.role.findUnique({ where: { code: roleCode } });
    if (dbRole) {
      await prisma.roleAssignment.create({ data: { memberId: member.id, roleId: dbRole.id } });
    }

    created.push(`${gameId} [${rank}]`);
  }

  // 解析新兵营（F-J列）
  for (let i = 2; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const name = String(row[5] || '').trim();
    const steamId = String(row[6] || '').trim();

    if (!name || name === '' || name === 'id' || name === '64位' || name === '新兵营') continue;

    const rank = 'recruit';
    const gameId = name;
    const username = generateUsername(name, ++seq);
    const passwordHash = bcrypt.hashSync(DEFAULT_PASSWORD, 10);

    const member = await prisma.member.create({
      data: {
        gameId,
        steamId: steamId || null,
        qqNickname: name,
        username,
        passwordHash,
        status: 'recruit',
        rank: 'recruit',
        specializations: JSON.stringify([]),
        execDirections: JSON.stringify([]),
        joinDate: '2025-06-01',
        availableSlots: '',
        timezone: 'GMT+8',
      },
    });

    const dbRole = await prisma.role.findUnique({ where: { code: 'recruit' } });
    if (dbRole) {
      await prisma.roleAssignment.create({ data: { memberId: member.id, roleId: dbRole.id } });
    }

    created.push(`${gameId} [recruit]`);
  }

  console.log(`\n导入完成！共 ${created.length} 人`);
  console.log('默认密码: 123456');
  created.forEach((c) => console.log(`  ${c}`));
}

main().catch(console.error).finally(() => prisma.$disconnect());
