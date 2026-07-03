import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // ============ 角色 ============
  const roles = await Promise.all([
    prisma.role.create({ data: { code: 'captain', name: '队长', isSystem: true } }),
    prisma.role.create({ data: { code: 'vice_captain', name: '副队长', isSystem: true } }),
    prisma.role.create({ data: { code: 'elite', name: '精英', isSystem: true } }),
    prisma.role.create({ data: { code: 'member', name: '正式队员', isSystem: true } }),
    prisma.role.create({ data: { code: 'reserve', name: '预备役', isSystem: true } }),
    prisma.role.create({ data: { code: 'recruit', name: '新兵营', isSystem: true } }),
  ]);

  // 队长权限
  const allPerms = [
    'system:config','hr:appoint','member:view_all','org:adjust','recruit:review',
    'event:create','event:manage','event:attend','training:score','training:view',
    'server:manage','admin:handle','finance:manage','diplomacy:manage','media:publish',
    'competitive:manage','tech:maintain','hr:teambuild','announce:create','data:export','member:view_self',
  ];
  await prisma.rolePermission.createMany({
    data: allPerms.map((p) => ({ roleId: roles[0].id, permission: p })),
  });
  // 副队长权限（除 system:config 外全部）
  await prisma.rolePermission.createMany({
    data: allPerms.filter((p) => p !== 'system:config').map((p) => ({ roleId: roles[1].id, permission: p })),
  });
  // 精英
  await prisma.rolePermission.createMany({
    data: ['event:attend','training:view','member:view_self'].map((p) => ({ roleId: roles[2].id, permission: p })),
  });
  // 正式队员
  await prisma.rolePermission.createMany({
    data: ['event:attend','training:view','member:view_self'].map((p) => ({ roleId: roles[3].id, permission: p })),
  });
  // 预备役
  await prisma.rolePermission.createMany({
    data: ['event:attend','member:view_self'].map((p) => ({ roleId: roles[4].id, permission: p })),
  });
  // 新兵营
  await prisma.rolePermission.createMany({
    data: ['event:attend','member:view_self'].map((p) => ({ roleId: roles[5].id, permission: p })),
  });

  // ============ 执行组方向（九大方向）============
  await prisma.execDirection.createMany({
    data: [
      { code: 'exec_recruit',       name: '新兵营管理与训练',   sortOrder: 1 },
      { code: 'exec_finance',       name: '资金管理',           sortOrder: 2 },
      { code: 'exec_teamspeak',     name: 'TeamSpeak 服务器管理', sortOrder: 3 },
      { code: 'exec_trainingserver',name: '训练服管理',         sortOrder: 4 },
      { code: 'exec_diplomacy',     name: '对外外交',           sortOrder: 5 },
      { code: 'exec_media',         name: 'B站/抖音账号运营',    sortOrder: 6 },
      { code: 'exec_competitive',   name: '赛事竞技管理',       sortOrder: 7 },
      { code: 'exec_tech',          name: '技术开发支持',       sortOrder: 8 },
      { code: 'exec_hr',            name: '人事与社区运营',     sortOrder: 9 },
    ],
  });

  // ============ 成员（按等级顺序创建，确保 mentorId 引用存在）============
  const specI = JSON.stringify(['I']), specC = JSON.stringify(['C']);
  const specV = JSON.stringify(['V']), specH = JSON.stringify(['H']);
  const emptyArr = JSON.stringify([]);

  const memberData: Array<{ id: string; gameId: string; steamId: string; qqNickname: string; status: string; rank: string; specializations: string; execDirections: string; joinDate: string; availableSlots: string; timezone: string; mentorId?: string; retiredAt?: string; retireReason?: string }> = [
    // 管理层（通过角色委任，等级为精英）
    { id:'m-001', gameId:'=S.T.C= Shadow', steamId:'STEAM_0:1:10001', qqNickname:'Shadow', status:'elite', rank:'elite', specializations:specC, execDirections:emptyArr, joinDate:'2024-03-15', availableSlots:'每晚 20:00-24:00', timezone:'GMT+8' },
    { id:'m-002', gameId:'=S.T.I= Stalker', steamId:'STEAM_0:1:10002', qqNickname:'Stalker', status:'elite', rank:'elite', specializations:specI, execDirections:emptyArr, joinDate:'2024-03-20', availableSlots:'每晚 19:00-23:00', timezone:'GMT+8' },
    // 执行组（通过 execDirections 委任，等级为精英）
    { id:'m-010', gameId:'=S.T.I= Raven', steamId:'STEAM_0:1:10010', qqNickname:'Raven', status:'elite', rank:'elite', specializations:specI, execDirections:JSON.stringify(['exec_recruit']), joinDate:'2024-05-10', availableSlots:'每晚 20:00-24:00', timezone:'GMT+8' },
    { id:'m-011', gameId:'=S.T.V= Tank', steamId:'STEAM_0:1:10011', qqNickname:'Tank', status:'elite', rank:'elite', specializations:specV, execDirections:JSON.stringify(['exec_trainingserver']), joinDate:'2024-06-01', availableSlots:'每晚 19:00-23:00', timezone:'GMT+8' },
    { id:'m-012', gameId:'=S.T.C= Falcon', steamId:'STEAM_0:1:10012', qqNickname:'Falcon', status:'elite', rank:'elite', specializations:specC, execDirections:JSON.stringify(['exec_competitive','exec_diplomacy']), joinDate:'2024-04-15', availableSlots:'每晚 20:00-24:00', timezone:'GMT+8' },
    { id:'m-013', gameId:'=S.T.I= Phoenix', steamId:'STEAM_0:1:10013', qqNickname:'Phoenix', status:'elite', rank:'elite', specializations:specI, execDirections:JSON.stringify(['exec_hr','exec_media']), joinDate:'2024-07-01', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8' },
    // L4 精英（无 mentor）
    { id:'m-020', gameId:'=S.T.I= Wolf', steamId:'STEAM_0:1:10020', qqNickname:'Wolf', status:'elite', rank:'elite', specializations:specI, execDirections:emptyArr, joinDate:'2024-08-01', availableSlots:'每晚 19:00-23:00', timezone:'GMT+8' },
    { id:'m-021', gameId:'=S.T.V= Viper', steamId:'STEAM_0:1:10021', qqNickname:'Viper', status:'elite', rank:'elite', specializations:specV, execDirections:emptyArr, joinDate:'2024-08-15', availableSlots:'每晚 20:00-24:00', timezone:'GMT+8' },
    { id:'m-022', gameId:'=S.T.H= Eagle', steamId:'STEAM_0:1:10022', qqNickname:'Eagle', status:'elite', rank:'elite', specializations:specH, execDirections:emptyArr, joinDate:'2024-09-01', availableSlots:'周末全天', timezone:'GMT+8' },
    { id:'m-023', gameId:'=S.T.C= Ghost', steamId:'STEAM_0:1:10023', qqNickname:'Ghost', status:'elite', rank:'elite', specializations:specC, execDirections:emptyArr, joinDate:'2024-09-15', availableSlots:'每晚 20:00-24:00', timezone:'GMT+8' },
    { id:'m-024', gameId:'=S.T.I= Razor', steamId:'STEAM_0:1:10024', qqNickname:'Razor', status:'elite', rank:'elite', specializations:specI, execDirections:emptyArr, joinDate:'2024-10-01', availableSlots:'每晚 19:00-23:00', timezone:'GMT+8' },
    { id:'m-025', gameId:'=S.T.V= Blitz', steamId:'STEAM_0:1:10025', qqNickname:'Blitz', status:'elite', rank:'elite', specializations:specV, execDirections:emptyArr, joinDate:'2024-10-15', availableSlots:'每晚 20:00-24:00', timezone:'GMT+8' },
    // L3 正式队员（mentor 为精英）
    { id:'m-030', gameId:'-S.T.I- Hawk', steamId:'STEAM_0:1:10030', qqNickname:'Hawk', status:'member', rank:'member', specializations:specI, execDirections:emptyArr, joinDate:'2025-01-01', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-020' },
    { id:'m-031', gameId:'-S.T.V- Delta', steamId:'STEAM_0:1:10031', qqNickname:'Delta', status:'member', rank:'member', specializations:specV, execDirections:emptyArr, joinDate:'2025-01-15', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-021' },
    { id:'m-032', gameId:'-S.T.H- Sierra', steamId:'STEAM_0:1:10032', qqNickname:'Sierra', status:'member', rank:'member', specializations:specH, execDirections:emptyArr, joinDate:'2025-02-01', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-022' },
    { id:'m-033', gameId:'-S.T.C- Zero', steamId:'STEAM_0:1:10033', qqNickname:'Zero', status:'member', rank:'member', specializations:specC, execDirections:emptyArr, joinDate:'2025-02-15', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-023' },
    { id:'m-034', gameId:'-S.T.I- Alpha', steamId:'STEAM_0:1:10034', qqNickname:'Alpha', status:'member', rank:'member', specializations:specI, execDirections:emptyArr, joinDate:'2025-03-01', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-020' },
    { id:'m-035', gameId:'-S.T.I- Bravo', steamId:'STEAM_0:1:10035', qqNickname:'Bravo', status:'member', rank:'member', specializations:specI, execDirections:emptyArr, joinDate:'2025-03-15', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-024' },
    { id:'m-036', gameId:'-S.T.V- Nova', steamId:'STEAM_0:1:10036', qqNickname:'Nova', status:'member', rank:'member', specializations:specV, execDirections:emptyArr, joinDate:'2025-04-01', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-021' },
    { id:'m-037', gameId:'-S.T.H- Storm', steamId:'STEAM_0:1:10037', qqNickname:'Storm', status:'member', rank:'member', specializations:specH, execDirections:emptyArr, joinDate:'2025-04-15', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-022' },
    { id:'m-038', gameId:'-S.T.C- Flare', steamId:'STEAM_0:1:10038', qqNickname:'Flare', status:'member', rank:'member', specializations:specC, execDirections:emptyArr, joinDate:'2025-05-01', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-023' },
    { id:'m-039', gameId:'-S.T.I- Frost', steamId:'STEAM_0:1:10039', qqNickname:'Frost', status:'member', rank:'member', specializations:specI, execDirections:emptyArr, joinDate:'2025-05-15', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-024' },
    // L2 预备役（mentor 为正式队员）
    { id:'m-040', gameId:'[S.T.I] Neon', steamId:'STEAM_0:1:10040', qqNickname:'Neon', status:'reserve', rank:'reserve', specializations:specI, execDirections:emptyArr, joinDate:'2025-06-01', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-030' },
    { id:'m-041', gameId:'[S.T.V] Drift', steamId:'STEAM_0:1:10041', qqNickname:'Drift', status:'reserve', rank:'reserve', specializations:specV, execDirections:emptyArr, joinDate:'2025-06-10', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-031' },
    { id:'m-042', gameId:'[S.T.I] Pixel', steamId:'STEAM_0:1:10042', qqNickname:'Pixel', status:'reserve', rank:'reserve', specializations:specI, execDirections:emptyArr, joinDate:'2025-06-20', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-030' },
    { id:'m-043', gameId:'[S.T.C] Quake', steamId:'STEAM_0:1:10043', qqNickname:'Quake', status:'reserve', rank:'reserve', specializations:specC, execDirections:emptyArr, joinDate:'2025-07-01', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-033' },
    { id:'m-044', gameId:'[S.T.H] Echo', steamId:'STEAM_0:1:10044', qqNickname:'Echo', status:'reserve', rank:'reserve', specializations:specH, execDirections:emptyArr, joinDate:'2025-07-10', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-037' },
    { id:'m-045', gameId:'[S.T.I] Blaze', steamId:'STEAM_0:1:10045', qqNickname:'Blaze', status:'reserve', rank:'reserve', specializations:specI, execDirections:emptyArr, joinDate:'2025-07-20', availableSlots:'每晚 20:00-23:00', timezone:'GMT+8', mentorId:'m-034' },
    // L1 新兵营（mentor 为执行组）
    { id:'m-050', gameId:'Rookie_01', steamId:'STEAM_0:1:10050', qqNickname:'Rookie_01', status:'recruit', rank:'recruit', specializations:emptyArr, execDirections:emptyArr, joinDate:'2025-08-01', availableSlots:'每晚 20:00-22:00', timezone:'GMT+8', mentorId:'m-010' },
    { id:'m-051', gameId:'Rookie_02', steamId:'STEAM_0:1:10051', qqNickname:'Rookie_02', status:'recruit', rank:'recruit', specializations:emptyArr, execDirections:emptyArr, joinDate:'2025-08-05', availableSlots:'每晚 20:00-22:00', timezone:'GMT+8', mentorId:'m-010' },
    { id:'m-052', gameId:'Rookie_03', steamId:'STEAM_0:1:10052', qqNickname:'Rookie_03', status:'recruit', rank:'recruit', specializations:emptyArr, execDirections:emptyArr, joinDate:'2025-08-10', availableSlots:'每晚 20:00-22:00', timezone:'GMT+8', mentorId:'m-010' },
    { id:'m-053', gameId:'Rookie_04', steamId:'STEAM_0:1:10053', qqNickname:'Rookie_04', status:'recruit', rank:'recruit', specializations:emptyArr, execDirections:emptyArr, joinDate:'2025-08-15', availableSlots:'每晚 20:00-22:00', timezone:'GMT+8', mentorId:'m-010' },
    { id:'m-054', gameId:'Rookie_05', steamId:'STEAM_0:1:10054', qqNickname:'Rookie_05', status:'recruit', rank:'recruit', specializations:emptyArr, execDirections:emptyArr, joinDate:'2025-09-01', availableSlots:'每晚 20:00-22:00', timezone:'GMT+8', mentorId:'m-010' },
    // 退役
    { id:'m-099', gameId:'-S.T.I- OldFox', steamId:'STEAM_0:1:10099', qqNickname:'OldFox', status:'retired', rank:'member', specializations:specI, execDirections:emptyArr, joinDate:'2024-01-01', availableSlots:'', timezone:'GMT+8', retiredAt:'2025-06-01', retireReason:'主动退出' },
  ];

  for (const m of memberData) {
    await prisma.member.create({ data: m });
  }

  // ============ 角色分配 ============
  await prisma.roleAssignment.createMany({
    data: [
      { memberId: 'm-001', roleId: roles[0].id },
      { memberId: 'm-002', roleId: roles[1].id },
      { memberId: 'm-010', roleId: roles[2].id },
      { memberId: 'm-011', roleId: roles[2].id },
      { memberId: 'm-012', roleId: roles[2].id },
      { memberId: 'm-013', roleId: roles[2].id },
      { memberId: 'm-020', roleId: roles[2].id },
      { memberId: 'm-021', roleId: roles[2].id },
      { memberId: 'm-022', roleId: roles[2].id },
      { memberId: 'm-023', roleId: roles[2].id },
      { memberId: 'm-024', roleId: roles[2].id },
      { memberId: 'm-025', roleId: roles[2].id },
      { memberId: 'm-030', roleId: roles[3].id },
      { memberId: 'm-031', roleId: roles[3].id },
      { memberId: 'm-032', roleId: roles[3].id },
      { memberId: 'm-033', roleId: roles[3].id },
      { memberId: 'm-034', roleId: roles[3].id },
      { memberId: 'm-035', roleId: roles[3].id },
      { memberId: 'm-036', roleId: roles[3].id },
      { memberId: 'm-037', roleId: roles[3].id },
      { memberId: 'm-038', roleId: roles[3].id },
      { memberId: 'm-039', roleId: roles[3].id },
      { memberId: 'm-040', roleId: roles[4].id },
      { memberId: 'm-041', roleId: roles[4].id },
      { memberId: 'm-042', roleId: roles[4].id },
      { memberId: 'm-043', roleId: roles[4].id },
      { memberId: 'm-044', roleId: roles[4].id },
      { memberId: 'm-045', roleId: roles[4].id },
      { memberId: 'm-050', roleId: roles[5].id },
      { memberId: 'm-051', roleId: roles[5].id },
      { memberId: 'm-052', roleId: roles[5].id },
      { memberId: 'm-053', roleId: roles[5].id },
      { memberId: 'm-054', roleId: roles[5].id },
    ],
  });

  // ============ 活动 ============
  await prisma.event.createMany({
    data: [
      { id:'e-001', title:'步兵战术训练', type:'training_match', startTime:'2026-01-22 20:00', endTime:'2026-01-22 22:00', maxAttendees:16, location:'训练服 #1', createdBy:'m-010' },
      { id:'e-002', title:'I方向队标考核', type:'tag_exam', startTime:'2026-01-23 20:00', endTime:'2026-01-23 22:30', maxAttendees:10, location:'训练服 #1', createdBy:'m-010' },
      { id:'e-003', title:'ST vs WolfPack 正式比赛', type:'official_match', startTime:'2026-01-24 19:00', endTime:'2026-01-24 22:00', maxAttendees:20, location:'WolfPack 服务器', createdBy:'m-012' },
      { id:'e-004', title:'新兵训练', type:'new_recruit', startTime:'2026-01-25 21:00', endTime:'2026-01-25 22:00', maxAttendees:10, location:'训练服 #1', createdBy:'m-010' },
      { id:'e-005', title:'载具协同训练', type:'training_match', startTime:'2026-01-26 20:00', endTime:'2026-01-26 23:00', maxAttendees:12, location:'训练服 #2', createdBy:'m-011' },
      { id:'e-006', title:'春节团建·线上桌游夜', type:'teambuild', startTime:'2026-01-28 20:00', endTime:'2026-01-28 23:00', maxAttendees:30, location:'QQ群语音', createdBy:'m-013' },
      { id:'e-007', title:'H方向直升机考核', type:'tag_exam', startTime:'2026-01-20 20:00', endTime:'2026-01-20 22:00', maxAttendees:6, location:'训练服 #1', createdBy:'m-010' },
      { id:'e-008', title:'队内对抗·周五晚场', type:'internal_scrim', startTime:'2026-01-17 20:00', endTime:'2026-01-17 23:00', maxAttendees:24, location:'训练服 #1', createdBy:'m-012' },
    ],
  });

  console.log('✅ Seed complete!');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
