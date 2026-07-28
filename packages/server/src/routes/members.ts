import type { FastifyInstance, FastifyRequest } from 'fastify';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { resolve } from 'path';
import { writeFileSync, mkdirSync, existsSync, unlinkSync } from 'fs';
import { prisma } from '../lib/prisma.js';
import { env } from '../config.js';
import {
  MemberRank,
  RANK_LABELS,
  RANK_TAG_BRACKET,
  TAG_BASE,
  TagBracket,
} from '@st-squad/shared/dist/constants/index.js';

// ============================================================
// 队标自动生成
// ============================================================
function generateTag(rank: MemberRank, specializations: string[]): string {
  const bracket = RANK_TAG_BRACKET[rank];
  if (bracket === TagBracket.NONE) return '';

  const sorted = specializations.sort();
  // 多专精拆分展示：=S.T.I= =S.T.V= 而非 =S.T.IV=
  const tags = sorted.map((spec) => {
    switch (bracket) {
      case TagBracket.BRACKET: return `[${TAG_BASE}.${spec}]`;
      case TagBracket.DASH:    return `-${TAG_BASE}.${spec}-`;
      case TagBracket.EQUAL:   return `=${TAG_BASE}.${spec}=`;
      default: return '';
    }
  });

  // 无专精但有等级（如预备役 [S.T]）
  if (tags.length === 0) {
    switch (bracket) {
      case TagBracket.BRACKET: return `[${TAG_BASE}]`;
      case TagBracket.DASH:    return `-${TAG_BASE}-`;
      case TagBracket.EQUAL:   return `=${TAG_BASE}=`;
      default: return '';
    }
  }

  return tags.join(' ');
}

function makeGameId(rank: MemberRank, specializations: string[], nickname: string): string {
  const tag = generateTag(rank, specializations);
  // 新兵营无队标，预备役及以上必须有队标
  if (rank === MemberRank.RECRUIT) return nickname;
  return tag ? `${tag} ${nickname}` : nickname;
}

// ============================================================
// 成员排名顺序（方便检查晋升合法性）
// ============================================================
// 四层晋升路线：新兵营 → 预备役 → 正式队员 → 精英
const RANK_ORDER: MemberRank[] = [
  MemberRank.RECRUIT, MemberRank.RESERVE, MemberRank.MEMBER, MemberRank.ELITE,
];

function rankIndex(r: string): number {
  return RANK_ORDER.indexOf(r as MemberRank);
}

// ============================================================
// 辅助函数
// ============================================================
function safeJsonParse(s: string): string[] {
  try { return JSON.parse(s); } catch { return []; }
}

function formatMember(m: Record<string, unknown>) {
  return {
    id: m.id, gameId: m.gameId, steamId: m.steamId,
    qqNickname: m.qqNickname, qqAvatar: m.qqAvatar,
    status: m.status, rank: m.rank,
    specializations: safeJsonParse(m.specializations as string),
    execDirections: safeJsonParse(m.execDirections as string),
    joinDate: m.joinDate, availableSlots: m.availableSlots,
    timezone: m.timezone, mentorId: m.mentorId,
    retiredAt: m.retiredAt, retireReason: m.retireReason,
    squadPlaytime: m.squadPlaytime || null,
  };
}

function formatMemberDetail(m: Record<string, unknown>) {
  return {
    ...formatMember(m),
    managementNotes: m.managementNotes || null,
    gameIdHistories: (m.gameIdHistories as unknown[]) || [],
    rankHistories: (m.rankHistories as unknown[]) || [],
    tagRecords: (m.tagRecords as unknown[]) || [],
    roleAssignments: (m.roleAssignments as Array<{ role: { code: string; name: string } }>) || [],
    mentor: m.mentor || null,
  };
}

async function audit(memberId: string | null, action: string, target?: string, detail?: Record<string, unknown>) {
  await prisma.auditLog.create({
    data: { memberId, action, target: target || null, detail: detail ? JSON.stringify(detail) : null },
  }).catch((e) => console.warn('[audit] write failed:', e));
}

// ============================================================
// 路由
// ============================================================
export async function memberRoutes(app: FastifyInstance) {
  // ── 列表 ──
  app.get('/members', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const q = request.query as Record<string, string>;
    const ps = Math.max(1, Number(q.pageSize) || 99);
    const page = Math.max(1, Number(q.page) || 1);
    const where: Record<string, unknown> = {};
    // 现役：排除退役和待审核；管理层可查看全部状态
    if (q.status === 'active') where.status = { notIn: ['retired', 'applying'] };
    else if (q.status === 'retired') where.status = 'retired';
    else if (q.status === 'applying') where.status = 'applying';
    if (q.rank && q.rank !== 'all') where.rank = q.rank;
    if (q.specialization && q.specialization !== 'all') where.specializations = { contains: q.specialization };
    if (q.search) {
      where.OR = [
        { gameId: { contains: q.search } },
        { qqNickname: { contains: q.search } },
      ];
    }

    const [members, total] = await Promise.all([
      prisma.member.findMany({
        where, orderBy: { joinDate: 'desc' },
        skip: (page - 1) * ps, take: ps,
      }),
      prisma.member.count({ where }),
    ]);
    return { success: true, data: members.map(formatMember), total, page, pageSize: ps };
  });

  // ── 晋升时间线 ──
  app.get('/members/:id/timeline', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const { id } = request.params as { id: string };
    const [ranks, tags, specs] = await Promise.all([
      prisma.rankHistory.findMany({ where: { memberId: id }, orderBy: { createdAt: 'asc' } }),
      prisma.tagRecord.findMany({ where: { memberId: id }, orderBy: { assignedAt: 'asc' } }),
      prisma.specializationHistory.findMany({ where: { memberId: id }, orderBy: { createdAt: 'asc' } }),
    ]);
    const events: Array<{ type: string; label: string; date: string; detail: string }> = [];
    ranks.forEach((r) => events.push({ type: 'rank', label: RANK_LABELS[r.fromRank as MemberRank] + ' → ' + RANK_LABELS[r.toRank as MemberRank], date: r.createdAt.toISOString().slice(0, 10), detail: r.reason || '' }));
    tags.forEach((t) => events.push({ type: 'tag', label: '获得队标 ' + t.fullTag, date: t.assignedAt.toISOString().slice(0, 10), detail: '' }));
    specs.forEach((s) => events.push({ type: 'spec', label: '专精变更: ' + s.fromSpecs + ' → ' + s.toSpecs, date: s.createdAt.toISOString().slice(0, 10), detail: s.reason || '' }));
    events.sort((a, b) => a.date.localeCompare(b.date));
    return { success: true, data: events };
  });

  // ── 管理层标签 ──
  app.put('/members/:id/notes', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅管理层可编辑' };
    }
    const { id } = request.params as { id: string };
    const { notes } = request.body as { notes: string };
    if (notes && notes.length > 300) return { success: false, error: '标签最长300字' };
    await prisma.member.update({ where: { id }, data: { managementNotes: notes || null } });
    return { success: true };
  });

  // ── 审计日志（仅管理层）──
  app.get('/audit-logs', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    const isMgmt = roles.some((r) => ['captain', 'vice_captain'].includes(r));
    const isTechExec = (request.user?.execDirections || []).includes('exec_tech');
    if (!isMgmt && !isTechExec) {
      return { success: false, error: '仅管理层或技术方向可查看' };
    }
    const q = request.query as Record<string, string>;
    const ps = Math.min(100, Math.max(1, Number(q.pageSize) || 20));
    const page = Math.max(1, Number(q.page) || 1);
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * ps, take: ps }),
      prisma.auditLog.count(),
    ]);
    return { success: true, data: logs, total, page, pageSize: ps };
  });

  // ── 导出（仅管理层 + 执行组）──
  app.get('/members/export', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    const isMgmt = roles.some((r) => ['captain', 'vice_captain'].includes(r));
    const isTechExec = (request.user?.execDirections || []).includes('exec_tech');
    if (!isMgmt && !isTechExec) return { success: false, error: '仅管理层或技术方向可导出数据' };
    const members = await prisma.member.findMany({
      where: { status: { not: 'retired' } },
      orderBy: { joinDate: 'asc' },
      select: { gameId: true, steamId: true, joinDate: true, rank: true, specializations: true, qqNickname: true },
    });
    const data = members.map((m) => {
      // 新兵营无队标，直接用完整 gameId 作为游戏ID
      if (m.rank === MemberRank.RECRUIT) {
        return { tag: '', name: m.qqNickname || m.gameId || '', steamId: m.steamId, joinDate: m.joinDate, rank: m.rank };
      }
      // 多专精队标用空格分隔（如 =S.T.C= =S.T.I=），提取所有连续队标
      const parts = (m.gameId || '').split(' ');
      const tagParts: string[] = [];
      let nameStart = 0;
      for (const p of parts) {
        if (/^[=\-\[].*[=\-\]]$/.test(p)) { tagParts.push(p); nameStart++; }
        else break;
      }
      const tag = tagParts.join(' ');
      const name = tag ? parts.slice(nameStart).join(' ') : (m.gameId || '');
      return { tag, name, steamId: m.steamId, joinDate: m.joinDate, rank: m.rank };
    });
    return { success: true, data };
  });

  // ── 统计 ──
  app.get('/members/stats', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const all = await prisma.member.findMany();
    const active = all.filter((m) => m.status !== 'retired' && m.status !== 'applying');
    const byRank: Record<string, number> = {};
    active.forEach((m) => { byRank[m.rank] = (byRank[m.rank] || 0) + 1; });
    const now = new Date();
    const newThisMonth = active.filter((m) => {
      const d = new Date(m.joinDate);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;

    // 近 30 天活跃率：活跃成员中至少报名 1 次活动的比例
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const activeMemberIds = new Set(
      (await prisma.eventRegistration.findMany({
        where: { registeredAt: { gte: thirtyDaysAgo } },
        select: { memberId: true },
        distinct: ['memberId'],
      })).map((r) => r.memberId),
    );
    const activeCount = active.filter((m) => activeMemberIds.has(m.id)).length;
    const activityRate = active.length > 0 ? Math.round((activeCount / active.length) * 100) : 0;

    // 本月活动数
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const eventsThisMonth = await prisma.event.count({ where: { startTime: { gte: monthStart } } });

    // 管理层（有 captain/vice_captain 角色，仅统计现役）
    const activeIds = new Set(active.map((m) => m.id));
    const mgmtCount = (await prisma.roleAssignment.findMany({
      where: { role: { code: { in: ['captain', 'vice_captain'] } }, memberId: { in: [...activeIds] } },
      select: { memberId: true },
      distinct: ['memberId'],
    })).length;
    const execCount = active.filter((m) => {
      const dirs = safeJsonParse(m.execDirections);
      return dirs.length > 0;
    }).length;

    // 近期比赛（前后一个月）
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const oneMonthLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const recentMatches = await prisma.match.count({
      where: { matchTime: { gte: oneMonthAgo, lte: oneMonthLater } },
    });

    return { success: true, data: { total: active.length, byRank, newThisMonth, activityRate, eventsThisMonth, mgmtCount, execCount, recentMatches } };
  });

  // ── 详情 ──
  app.get('/members/:id', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const { id } = request.params as { id: string };
    const member = await prisma.member.findUnique({
      where: { id },
      include: {
        gameIdHistories: { orderBy: { changedAt: 'desc' } },
        rankHistories: { orderBy: { createdAt: 'desc' } },
        tagRecords: { where: { isActive: true } },
        roleAssignments: { include: { role: { select: { code: true, name: true } } } },
        mentor: { select: { id: true, qqNickname: true } },
      },
    });
    if (!member) return { success: false, error: '成员不存在' };
    return { success: true, data: formatMemberDetail(member) };
  });

  // ── 创建（仅正副队长 + 人事方向执行组）──
  app.post('/members', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    const userId = request.user?.memberId;
    const isCaptain = roles.some((r) => ['captain', 'vice_captain'].includes(r));

    // 检查是否为人事方向执行组成员
    let isHrExec = false;
    if (userId && !isCaptain) {
      const self = await prisma.member.findUnique({ where: { id: userId }, select: { execDirections: true } });
      const dirs = safeJsonParse(self?.execDirections || '[]');
      isHrExec = dirs.includes('exec_hr');
    }

    if (!isCaptain && !isHrExec) {
      return { success: false, error: '仅正副队长或人事方向执行组可添加成员' };
    }

    const body = request.body as Record<string, unknown>;

    // 检查 Steam64 黑名单
    const steamId = (body.steamId as string) || undefined;
    if (steamId) {
      const blacklisted = await prisma.blacklist.findUnique({ where: { steamId } });
      if (blacklisted) {
        return { success: false, error: `该 Steam64 已于 ${blacklisted.createdAt.toISOString().slice(0, 10)} 被加入黑名单：${blacklisted.reason || '无原因'}` };
      }
    }

    const gameId = (body.gameId as string) || '';
    const qqNickname = (body.qqNickname as string) || gameId;
    const rank = (body.rank as string) || MemberRank.RECRUIT;
    const specs: string[] = (body.specializations as string[]) || [];
    const specJson = JSON.stringify(specs);

    // 生成 gameId（含队标）
    const autoGameId = makeGameId(rank as MemberRank, specs, qqNickname);

    const username = (body.username as string) || `user_${Date.now()}`;
    const password = body.password as string | undefined;
    const passwordHash = password ? await bcrypt.hash(password, 10) : null;
    const member = await prisma.member.create({
      data: {
        gameId: autoGameId,
        steamId: (body.steamId as string) || null,
        qqNickname,
        username,
        passwordHash,
        status: rank, rank,
        specializations: specJson,
        execDirections: JSON.stringify((body.execDirections as string[]) || []),
        joinDate: (body.joinDate as string) || new Date().toISOString().slice(0, 10),
        availableSlots: (body.availableSlots as string) || '',
        timezone: (body.timezone as string) || 'GMT+8',
        mentorId: (body.mentorId as string) || null,
      },
    });

    // 生成队标
    if (specs.length > 0 && rank !== MemberRank.RECRUIT) {
      await prisma.tagRecord.create({
        data: { memberId: member.id, bracket: RANK_TAG_BRACKET[rank as MemberRank], suffix: specs.sort().join(''), fullTag: generateTag(rank as MemberRank, specs), isActive: true },
      });
    }

    await audit(request.user?.id || 'system', 'member:create', member.id, { gameId: autoGameId, rank });
    return { success: true, data: formatMember(member) };
  });

  // ── 更新 ──
  // 本人可编辑昵称/入队日期/可用时段；管理层可编辑全部字段（含专精）
  app.put('/members/:id', async (request: FastifyRequest) => {
    const { id } = request.params as { id: string };
    const body = request.body as Record<string, unknown>;
    const existing = await prisma.member.findUnique({ where: { id } });
    if (!existing) return { success: false, error: '成员不存在' };

    const userId = request.user?.memberId;
    const roles = request.user?.roleCodes || [];
    const isSelf = userId === id;
    const isCaptain = roles.some((r) => ['captain', 'vice_captain'].includes(r));
    const isHrExec = !isCaptain && (request.user?.execDirections || []).includes('exec_hr');

    if (!isSelf && !isCaptain && !isHrExec) return { success: false, error: '无权限编辑此成员' };

    // 本人可编辑：昵称、入队日期、可用时段
    // 管理层/人事方向额外可编辑：专精、SteamID、执行组方向、导师
    const newQqNickname = (body.qqNickname as string) || existing.qqNickname || existing.gameId;
    const canEditSpecs = isCaptain || isHrExec;
    const newSpecs: string[] = canEditSpecs
      ? ((body.specializations as string[]) || safeJsonParse(existing.specializations))
      : safeJsonParse(existing.specializations);
    const newSpecJson = JSON.stringify(newSpecs);

    // 如果昵称变了 or 专精变了，更新 gameId 并记录改名
    const newGameId = makeGameId(existing.rank as MemberRank, newSpecs, newQqNickname);
    if (newGameId !== existing.gameId) {
      await prisma.gameIdHistory.create({ data: { memberId: id, oldId: existing.gameId, newId: newGameId } });
    }

    const updateData: Record<string, unknown> = {
      gameId: newGameId,
      qqNickname: newQqNickname,
      specializations: newSpecJson,
      joinDate: isSelf ? ((body.joinDate as string) || existing.joinDate) : existing.joinDate,
      availableSlots: (body.availableSlots as string) ?? existing.availableSlots,
      timezone: (body.timezone as string) ?? existing.timezone,
    };
    if (isCaptain || isHrExec) {
      updateData.steamId = (body.steamId as string) ?? existing.steamId;
      updateData.execDirections = JSON.stringify((body.execDirections as string[]) || safeJsonParse(existing.execDirections));
    }
    const updated = await prisma.member.update({ where: { id }, data: updateData });

    // 更新活跃队标
    if (newSpecs.length > 0 && existing.rank !== MemberRank.RECRUIT) {
      const newTag = generateTag(existing.rank as MemberRank, newSpecs);
      await prisma.tagRecord.updateMany({ where: { memberId: id, isActive: true }, data: { isActive: false } });
      await prisma.tagRecord.create({
        data: { memberId: id, bracket: RANK_TAG_BRACKET[existing.rank as MemberRank], suffix: newSpecs.sort().join(''), fullTag: newTag, isActive: true },
      });
    }

    await audit(request.user?.id || 'system', 'member:update', id, body as Record<string, unknown>);
    return { success: true, data: formatMember(updated) };
  });

  // ── 晋升（仅正副队长）──
  app.post('/members/:id/promote', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅正副队长可操作' };
    }
    const { id } = request.params as { id: string };
    const { reason } = (request.body || {}) as { reason?: string };
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return { success: false, error: '成员不存在' };
    if (member.status === 'retired') return { success: false, error: '退役成员不可操作' };

    const currentIdx = rankIndex(member.rank);
    if (currentIdx >= RANK_ORDER.length - 1) return { success: false, error: '已是最高等级' };

    const newRank = RANK_ORDER[currentIdx + 1];
    const specs = safeJsonParse(member.specializations);
    const newGameId = makeGameId(newRank, specs, member.qqNickname || member.gameId);

    await prisma.member.update({ where: { id }, data: { rank: newRank, status: newRank, gameId: newGameId } });
    await prisma.rankHistory.create({ data: { memberId: id, fromRank: member.rank, toRank: newRank, reason: reason || '晋升', operatorId: request.user?.id || 'system' } });

    // 更新队标
    if (specs.length > 0) {
      await prisma.tagRecord.updateMany({ where: { memberId: id, isActive: true }, data: { isActive: false } });
      await prisma.tagRecord.create({
        data: { memberId: id, bracket: RANK_TAG_BRACKET[newRank], suffix: specs.sort().join(''), fullTag: generateTag(newRank, specs), isActive: true },
      });
    }

    await audit(request.user?.id || 'system', 'rank:promote', id, { from: member.rank, to: newRank });
    return { success: true, data: { fromRank: member.rank, toRank: newRank, newGameId } };
  });

  // ── 降级（仅正副队长）──
  app.post('/members/:id/demote', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅正副队长可操作' };
    }
    const { id } = request.params as { id: string };
    const { reason } = (request.body || {}) as { reason?: string };
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return { success: false, error: '成员不存在' };
    if (member.status === 'retired') return { success: false, error: '退役成员不可操作' };

    const currentIdx = rankIndex(member.rank);
    if (currentIdx <= 0) return { success: false, error: '已是最低等级' };

    const newRank = RANK_ORDER[currentIdx - 1];
    const specs = safeJsonParse(member.specializations);
    const newGameId = makeGameId(newRank, specs, member.qqNickname || member.gameId);

    await prisma.member.update({ where: { id }, data: { rank: newRank, status: newRank, gameId: newGameId } });
    await prisma.rankHistory.create({ data: { memberId: id, fromRank: member.rank, toRank: newRank, reason: reason || '降级', operatorId: request.user?.id || 'system' } });

    // 从精英降级 → 自动撤销管理层角色和执行组方向
    if (member.rank === MemberRank.ELITE) {
      await prisma.roleAssignment.deleteMany({
        where: { memberId: id, role: { code: { in: ['captain', 'vice_captain'] } } },
      });
      await prisma.member.update({ where: { id }, data: { execDirections: '[]', tokenVersion: { increment: 1 } } });
    }

    if (newRank === MemberRank.RECRUIT) {
      await prisma.tagRecord.updateMany({ where: { memberId: id, isActive: true }, data: { isActive: false } });
    } else if (specs.length > 0) {
      await prisma.tagRecord.updateMany({ where: { memberId: id, isActive: true }, data: { isActive: false } });
      await prisma.tagRecord.create({
        data: { memberId: id, bracket: RANK_TAG_BRACKET[newRank], suffix: specs.sort().join(''), fullTag: generateTag(newRank, specs), isActive: true },
      });
    }

    await audit(request.user?.id || 'system', 'rank:demote', id, { from: member.rank, to: newRank });
    return { success: true, data: { fromRank: member.rank, toRank: newRank, newGameId } };
  });

  // ── 退役（仅正副队长）──
  app.post('/members/:id/retire', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅正副队长可操作' };
    }
    const { id } = request.params as { id: string };
    const { reason } = (request.body || {}) as { reason?: string };
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return { success: false, error: '成员不存在' };

    await prisma.member.update({
      where: { id },
      data: { status: 'retired', retiredAt: new Date().toISOString().slice(0, 10), retireReason: reason || '主动退出' },
    });

    await audit(request.user?.id || 'system', 'member:retire', id, { reason });
    return { success: true, message: '已退役' };
  });

  // ── 踢出（仅正副队长 + 人事执行组）──
  app.post('/members/:id/kick', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    const userId = request.user?.memberId;
    const isCaptain = roles.some((r) => ['captain', 'vice_captain'].includes(r));

    let isHrExec = false;
    if (userId && !isCaptain) {
      const self = await prisma.member.findUnique({ where: { id: userId }, select: { execDirections: true } });
      isHrExec = safeJsonParse(self?.execDirections || '[]').includes('exec_hr');
    }
    if (!isCaptain && !isHrExec) {
      return { success: false, error: '仅正副队长或人事方向执行组可踢出成员' };
    }

    const { id } = request.params as { id: string };
    const { reason } = (request.body || {}) as { reason?: string };
    if (!reason || !reason.trim()) return { success: false, error: '请填写踢出原因' };
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return { success: false, error: '成员不存在' };

    // 加入黑名单
    if (member.steamId) {
      await prisma.blacklist.create({
        data: { steamId: member.steamId, reason: reason, kickedBy: userId },
      });
    }

    await audit(userId || 'system', 'member:kick', id, { reason, steamId: member.steamId });
    await prisma.member.delete({ where: { id } });
    return { success: true, message: `已踢出${member.steamId ? '并加入黑名单' : ''}` };
  });

  // ── 委任执行组方向（仅正副队长）──
  app.post('/members/:id/appoint', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅正副队长可委任' };
    }
    const { id } = request.params as { id: string };
    const { directionCode } = request.body as { directionCode: string };
    if (!directionCode) return { success: false, error: '缺少 directionCode 参数' };
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return { success: false, error: '成员不存在' };

    // 验证方向存在
    const dir = await prisma.execDirection.findUnique({ where: { code: directionCode } });
    if (!dir) return { success: false, error: '方向不存在' };

    const current = safeJsonParse(member.execDirections);
    if (current.includes(directionCode)) return { success: false, error: '已在该方向' };

    if (['captain', 'vice_captain'].includes(directionCode)) {
      return { success: false, error: '管理层任命请通过角色分配操作' };
    }

    const updated = await prisma.member.update({
      where: { id },
      data: { execDirections: JSON.stringify([...current, directionCode]) },
    });

    await audit(request.user?.id || 'system', 'member:appoint', id, { directionCode });
    return { success: true, data: formatMember(updated) };
  });

  // ── 取消委任执行组方向（仅正副队长）──
  app.post('/members/:id/dismiss', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅正副队长可取消委任' };
    }
    const { id } = request.params as { id: string };
    const { directionCode } = request.body as { directionCode: string };
    if (!directionCode) return { success: false, error: '缺少 directionCode 参数' };
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return { success: false, error: '成员不存在' };

    const current = safeJsonParse(member.execDirections);
    if (!current.includes(directionCode)) return { success: false, error: '未在该方向' };

    const updated = await prisma.member.update({
      where: { id },
      data: { execDirections: JSON.stringify(current.filter((c) => c !== directionCode)) },
    });

    await audit(request.user?.id || 'system', 'member:dismiss', id, { directionCode });
    return { success: true, data: formatMember(updated) };
  });

  // ── 任命管理层角色（仅正副队长，仅精英可被任命）──
  app.post('/members/:id/assign-role', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅正副队长可任命管理层' };
    }
    const { id } = request.params as { id: string };
    const { roleCode } = request.body as { roleCode: string };
    if (!['captain', 'vice_captain'].includes(roleCode)) {
      return { success: false, error: '仅可任命 captain 或 vice_captain' };
    }
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return { success: false, error: '成员不存在' };
    if (member.rank !== 'elite') return { success: false, error: '仅精英可被任命为管理层' };

    const role = await prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) return { success: false, error: '角色不存在' };

    // 每人只能有一个管理层角色
    const hasMgmtRole = await prisma.roleAssignment.findFirst({
      where: { memberId: id, role: { code: { in: ['captain', 'vice_captain'] } } },
    });
    if (hasMgmtRole) return { success: false, error: '该成员已有管理层角色，请先撤销后再任命' };

    // 队长有且仅有一人
    if (roleCode === 'captain') {
      const captainCount = await prisma.roleAssignment.count({ where: { role: { code: 'captain' } } });
      if (captainCount >= 1) return { success: false, error: '已有队长，不可同时存在多位队长' };
    }

    const existing = await prisma.roleAssignment.findUnique({
      where: { memberId_roleId: { memberId: id, roleId: role.id } },
    });
    if (existing) return { success: false, error: '已拥有该角色' };

    await prisma.roleAssignment.create({
      data: { memberId: id, roleId: role.id, assignedBy: request.user?.memberId },
    });

    // 使旧 token 失效，强制重登
    await prisma.member.update({ where: { id }, data: { tokenVersion: { increment: 1 } } });

    await audit(request.user?.id || 'system', 'role:assign', id, { roleCode });
    return { success: true, message: `已任命为${role.name}` };
  });

  // ── 撤销管理层角色（仅正副队长，最后一位队长不可撤销）──
  app.post('/members/:id/remove-role', async (request: FastifyRequest) => {
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅正副队长可撤销管理层' };
    }
    const { id } = request.params as { id: string };
    const { roleCode } = request.body as { roleCode: string };

    const role = await prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) return { success: false, error: '角色不存在' };

    // 最后一位队长不可撤销
    if (roleCode === 'captain') {
      const captainCount = await prisma.roleAssignment.count({
        where: { role: { code: 'captain' } },
      });
      if (captainCount <= 1) {
        return { success: false, error: '系统至少需要一位队长，不可撤销' };
      }
    }

    const ra = await prisma.roleAssignment.findUnique({
      where: { memberId_roleId: { memberId: id, roleId: role.id } },
    });
    if (!ra) return { success: false, error: '未拥有该角色' };

    await prisma.roleAssignment.delete({ where: { id: ra.id } });

    // 使旧 token 失效，强制重登
    await prisma.member.update({ where: { id }, data: { tokenVersion: { increment: 1 } } });

    await audit(request.user?.id || 'system', 'role:remove', id, { roleCode });
    return { success: true, message: `已撤销${role.name}` };
  });

  // POST /api/members/avatar — 上传头像
  app.post('/members/avatar', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const memberId = request.user?.memberId;
    if (!memberId) return { success: false, error: '无法获取成员信息' };

    const data = await request.file();
    if (!data) return { success: false, error: '请选择图片' };

    // 仅允许图片格式（声明式校验）
    const allowedMimes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedMimes.includes(data.mimetype)) {
      return { success: false, error: '仅支持 JPG/PNG/GIF/WebP 格式' };
    }

    const buf = await data.toBuffer();
    if (buf.length > 2 * 1024 * 1024) {
      return { success: false, error: '图片大小不能超过 2MB' };
    }

    // 魔术字节校验，防止伪造 Content-Type 上传恶意文件
    const magicBytes: Record<string, number[]> = {
      'image/jpeg': [0xFF, 0xD8, 0xFF],
      'image/png':  [0x89, 0x50, 0x4E, 0x47],
      'image/gif':  [0x47, 0x49, 0x46, 0x38],
      'image/webp': [0x52, 0x49, 0x46, 0x46], // RIFF header; WebP 还需检查偏移 8 的 'WEBP'
    };
    const sig = magicBytes[data.mimetype];
    if (!sig || !sig.every((b, i) => buf[i] === b)) {
      return { success: false, error: '文件内容与声明的格式不符' };
    }
    // WebP 额外校验偏移 8 处的 'WEBP' 标记
    if (data.mimetype === 'image/webp') {
      const webpMark = [0x57, 0x45, 0x42, 0x50]; // 'W','E','B','P'
      if (buf.length < 12 || !webpMark.every((b, i) => buf[8 + i] === b)) {
        return { success: false, error: '文件内容与声明的格式不符' };
      }
    }

    // MIME → 安全扩展名映射（不信任客户端文件名）
    const mimeToExt: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png':  'png',
      'image/gif':  'gif',
      'image/webp': 'webp',
    };
    const ext = mimeToExt[data.mimetype] || 'jpg';
    const filename = `${memberId}-${Date.now()}.${ext}`;

    // 记录旧头像路径（用于后续清理）
    const oldMember = await prisma.member.findUnique({ where: { id: memberId }, select: { qqAvatar: true } });
    const oldAvatar = oldMember?.qqAvatar || '';

    const uploadsDir = resolve(process.cwd(), 'uploads', 'avatars');
    if (!existsSync(uploadsDir)) mkdirSync(uploadsDir, { recursive: true });
    writeFileSync(resolve(uploadsDir, filename), buf);

    const avatarUrl = `/uploads/avatars/${filename}`;
    await prisma.member.update({ where: { id: memberId }, data: { qqAvatar: avatarUrl } });

    // 清理旧头像文件
    if (oldAvatar && oldAvatar !== avatarUrl) {
      const oldPath = resolve(process.cwd(), oldAvatar.replace(/^\//, ''));
      try { if (existsSync(oldPath)) unlinkSync(oldPath); } catch { /* 忽略清理失败 */ }
    }

    const qqAvatar = avatarUrl;

    return { success: true, data: { avatarUrl: qqAvatar } };
  });

  // POST /api/members/:id/reset-password — 管理层重置成员密码
  app.post('/members/:id/reset-password', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const roles = request.user?.roleCodes || [];
    if (!roles.some((r) => ['captain', 'vice_captain'].includes(r))) {
      return { success: false, error: '仅管理层可操作' };
    }
    const { id } = request.params as { id: string };
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) return { success: false, error: '成员不存在' };

    // 生成随机密码 8 位（加密安全）
    const pwd = crypto.randomBytes(6).toString('base64url');

    const hash = await bcrypt.hash(pwd, 10);
    await prisma.member.update({ where: { id }, data: { passwordHash: hash, tokenVersion: { increment: 1 } } });
    await audit(request.user?.id || 'system', 'pwd:reset', id, {});
    return { success: true, data: { newPassword: pwd } };
  });

  // POST /api/members/:id/refresh-playtime — 刷新 Steam Squad 游戏时长
  app.post('/members/:id/refresh-playtime', async (request: FastifyRequest) => {
    if (!request.user) return { success: false, error: '请先登录' };
    const { id } = request.params as { id: string };
    const member = await prisma.member.findUnique({ where: { id } });
    if (!member?.steamId) return { success: false, error: '该成员未绑定 Steam64' };

    const STEAM_KEY = env.STEAM_API_KEY;
    if (!STEAM_KEY) return { success: false, error: 'Steam API 未配置' };
    const APPID = 393380; // Squad

    try {
      const url = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${STEAM_KEY}&steamid=${member.steamId}&format=json`;
      const res = await fetch(url);
      const json = await res.json() as { response?: { games?: Array<{ appid: number; playtime_forever: number }> } };
      const squad = json.response?.games?.find((g) => g.appid === APPID);
      const minutes = squad?.playtime_forever || 0;
      const hours = Math.round(minutes / 6) / 10; // 转小时，保留一位小数

      await prisma.member.update({ where: { id }, data: { squadPlaytime: minutes } });
      return { success: true, data: { playtimeMinutes: minutes, playtimeHours: hours } };
    } catch {
      return { success: false, error: 'Steam API 查询失败，请稍后重试' };
    }
  });
}
