import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { env } from '../config.js';
import type { ApiResponse, LoginResponse } from '@st-squad/shared';

// 登录限流：3次提示忘记密码，5次后锁定15分钟
const MAX_ATTEMPTS = 5;
const FORGOT_HINT_AT = 3;
const LOCK_MINUTES = 15;

async function logLogin(username: string, memberId: string | null, req: FastifyRequest, success: boolean) {
  await prisma.loginLog.create({
    data: { username, memberId, success, ip: req.ip || null },
  }).catch(() => {});
}

function makeToken(member: { id: string; qqNickname: string | null; qqAvatar: string | null; qqOpenId: string | null; execDirections: string; tokenVersion: number }, roles: { code: string; permissions: { permission: string }[] }[], permissions: string[]) {
  return jwt.sign({
    id: member.id,
    memberId: member.id,
    qqNickname: member.qqNickname || '',
    qqAvatar: member.qqAvatar || '',
    qqOpenId: member.qqOpenId || '',
    roleCodes: roles.map((r) => r.code),
    execDirections: JSON.parse(member.execDirections || '[]'),
    permissions,
    tokenVersion: member.tokenVersion,
  }, env.JWT_SECRET, { expiresIn: '7d' as const });
}

export async function authRoutes(app: FastifyInstance) {
  // POST /api/auth/login — 用户名+密码登录（含 IP 限流）
  const loginLimit = new Map<string, { count: number; resetAt: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [ip, v] of loginLimit) { if (now >= v.resetAt) loginLimit.delete(ip); }
  }, 60_000); // 每分钟清理过期条目
  app.post('/auth/login', async (request: FastifyRequest, reply: FastifyReply) => {
    const ip = request.ip;
    const now = Date.now();
    const limit = loginLimit.get(ip);
    if (limit && now < limit.resetAt) {
      if (limit.count >= 10) {
        return reply.status(429).send({ success: false, error: '登录请求过于频繁，请 1 分钟后再试' });
      }
      limit.count++;
    } else {
      loginLimit.set(ip, { count: 1, resetAt: now + 60_000 });
    }

    const { username, password } = request.body as { username: string; password: string };
    if (!username || !password) {
      return reply.status(400).send({ success: false, error: '请输入用户名和密码' });
    }

    const member = await prisma.member.findFirst({
      where: { username },
      include: { roleAssignments: { include: { role: { include: { permissions: true } } } } },
    });

    // 检查锁定
    if (member?.lockedUntil && new Date() < member.lockedUntil) {
      const mins = Math.ceil((member.lockedUntil.getTime() - Date.now()) / 60000);
      await logLogin(username, member.id, request, false);
      return reply.status(429).send({ success: false, error: `账号已锁定，${mins}分钟后重试` });
    }

    if (!member) {
      await logLogin(username, null, request, false);
      // 查找是否有待审核的注册申请
      const application = await prisma.recruitmentApplication.findFirst({
        where: { reason: { contains: `用户名: ${username},` }, status: { in: ['pending', 'approved', 'rejected', 'blacklisted'] } },
        orderBy: { createdAt: 'desc' },
      });
      if (application) {
        const statusMap: Record<string, string> = {
          pending: '审核中',
          approved: '已通过，请联系管理层获取账号',
          rejected: '已拒绝',
          blacklisted: '已被列入黑名单',
        };
        return reply.status(401).send({ success: false, error: `用户名未注册，注册申请状态：${statusMap[application.status] || application.status}` });
      }
      return reply.status(401).send({ success: false, error: '用户名或密码错误' });
    }
    // 待审核状态 → 检查申请进度
    if (member.status === 'applying') {
      await logLogin(username, member.id, request, false);
      const app = await prisma.recruitmentApplication.findFirst({
        where: { reason: { contains: `用户名: ${username},` } },
        orderBy: { createdAt: 'desc' },
      });
      const statusMap: Record<string, string> = {
        pending: '审核中', approved: '已通过（刷新页面后重试）', rejected: '已拒绝', blacklisted: '已被列入黑名单',
      };
      const appStatus = app ? (statusMap[app.status] || app.status) : '审核中';
      return reply.status(401).send({ success: false, error: `注册申请${appStatus}，通过后即可登录` });
    }

    if (!member.passwordHash) {
      await logLogin(username, member.id, request, false);
      return reply.status(401).send({ success: false, error: '该账号尚未设置密码，请先注册绑定' });
    }

    const valid = await bcrypt.compare(password, member.passwordHash);
    if (!valid) {
      // 记录失败次数
      const attempts = member.loginAttempts + 1;
      const lockedUntil = attempts >= MAX_ATTEMPTS
        ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000)
        : null;
      await prisma.member.update({
        where: { id: member.id },
        data: { loginAttempts: attempts, lockedUntil },
      });
      await logLogin(username, member.id, request, false);
      const showForgot = attempts >= FORGOT_HINT_AT && attempts < MAX_ATTEMPTS;
      return reply.status(401).send({
        success: false,
        error: attempts >= MAX_ATTEMPTS
          ? `用户名或密码错误次数过多，已锁定${LOCK_MINUTES}分钟`
          : `用户名或密码错误（剩余${MAX_ATTEMPTS - attempts}次）`,
        attempts,
        showForgot,
      });
    }

    // 登录成功，重置计数
    await prisma.member.update({
      where: { id: member.id },
      data: { loginAttempts: 0, lockedUntil: null },
    });

    const permissions = new Set<string>();
    member.roleAssignments.forEach((ra) => {
      ra.role.permissions.forEach((p) => permissions.add(p.permission));
    });

    const roles = member.roleAssignments.map((ra) => ({ code: ra.role.code, permissions: ra.role.permissions }));
    const token = makeToken(member, roles, [...permissions]);

    await logLogin(username, member.id, request, true);

    return {
      success: true,
      data: {
        token,
        user: {
          id: member.id,
          qqNickname: member.qqNickname || member.gameId,
          qqAvatar: member.qqAvatar || '',
          memberId: member.id,
          roleCodes: roles.map((r) => r.code),
          execDirections: JSON.parse(member.execDirections || '[]'),
        },
      },
    } satisfies ApiResponse<LoginResponse>;
  });

  // POST /api/auth/register — 自助注册（严格限流：每分钟最多 5 次）
  app.post('/auth/register', {
    config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
  }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { username, password, gameId, steamId, inviteCode, source } = request.body as {
      username: string; password: string; gameId: string; steamId: string; inviteCode: string; source?: string;
    };

    // 校验
    if (!username || username.length < 2) return reply.status(400).send({ success: false, error: '用户名至少2位' });
    if (!/^[a-zA-Z0-9_]+$/.test(username)) return reply.status(400).send({ success: false, error: '用户名仅允许英文、数字和下划线' });
    if (!password || password.length < 8) return reply.status(400).send({ success: false, error: '密码至少8位' });
    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) return reply.status(400).send({ success: false, error: '密码必须包含字母和数字' });
    if (!gameId) return reply.status(400).send({ success: false, error: '请输入游戏ID' });
    if (!inviteCode) return reply.status(400).send({ success: false, error: '请输入邀请码' });
    if (!steamId) return reply.status(400).send({ success: false, error: '请输入 Steam 64位ID' });

    // Steam64 格式校验
    if (!/^7656119\d{10}$/.test(steamId)) {
      return reply.status(400).send({ success: false, error: 'Steam64 格式不正确（应以7656119开头的17位数字）' });
    }

    // 邀请码验证
    const inv = await prisma.invitationCode.findUnique({ where: { code: inviteCode.toUpperCase() } });
    if (!inv) return reply.status(400).send({ success: false, error: '邀请码无效' });
    if (inv.expiresAt && new Date() > inv.expiresAt) return reply.status(400).send({ success: false, error: '邀请码已过期' });
    if (inv.usedCount >= inv.maxUses) return reply.status(400).send({ success: false, error: '邀请码已达使用上限' });

    // 黑名单检查（不拒绝，标记为黑名单状态）
    const banned = await prisma.blacklist.findUnique({ where: { steamId } });
    const appStatus = banned ? 'blacklisted' : 'pending';

    // Steam64 已有成员 → 直接绑定（跳过用户名唯一检查）
    const passwordHash = await bcrypt.hash(password, 10);
    const existSteam = await prisma.member.findFirst({ where: { steamId } });
    if (existSteam) {
      // 已有密码 → 完全注册过，不允许重复注册
      if (existSteam.passwordHash) {
        return reply.status(400).send({ success: false, error: '注册失败，请检查输入信息' });
      }
      // 无密码 → 审核通过但未设密码，允许绑定
      // 检查用户名是否被其他人占用
      const otherUser = await prisma.member.findFirst({ where: { username, id: { not: existSteam.id } } });
      if (otherUser) return reply.status(400).send({ success: false, error: '用户名已被使用' });

      await prisma.invitationCode.update({
        where: { id: inv.id },
        data: { usedCount: { increment: 1 } },
      });

      // 对比游戏 ID，不同则更新
      const oldName = (existSteam.qqNickname || existSteam.gameId || '').trim();
      const gameIdChanged = gameId.trim().toLowerCase() !== oldName.toLowerCase();
      const updateData: Record<string, unknown> = { username, passwordHash };
      if (gameIdChanged) {
        updateData.gameId = gameId;
        updateData.qqNickname = gameId;
      }

      const member = await prisma.member.update({
        where: { id: existSteam.id },
        data: updateData,
      });

      const fullMember = await prisma.member.findUnique({
        where: { id: member.id },
        include: { roleAssignments: { include: { role: { include: { permissions: true } } } } },
      });
      if (!fullMember) return reply.status(500).send({ success: false, error: '注册失败' });

      const permissions = new Set<string>();
      fullMember.roleAssignments.forEach((ra) => ra.role.permissions.forEach((p) => permissions.add(p.permission)));
      const roles = fullMember.roleAssignments.map((ra) => ({ code: ra.role.code, permissions: ra.role.permissions }));
      const token = makeToken(fullMember, roles, [...permissions]);

      await logLogin(username, member.id, request, true);

      return {
        success: true,
        data: {
          token,
          user: {
            id: member.id,
            qqNickname: member.qqNickname || member.gameId,
            qqAvatar: member.qqAvatar || '',
            memberId: member.id,
            roleCodes: roles.map((r) => r.code),
            execDirections: JSON.parse(member.execDirections || '[]'),
          },
        },
      } satisfies ApiResponse<LoginResponse>;
    }

    // 无匹配成员 → 创建成员（待审核状态）+ 审核申请
    // 用户名唯一性检查
    const existUser = await prisma.member.findUnique({ where: { username } });
    if (existUser) return reply.status(400).send({ success: false, error: '用户名已被使用' });

    // 防重复：同一 Steam64 不能重复提交申请
    const existingApp = await prisma.recruitmentApplication.findFirst({
      where: { reason: { contains: steamId }, status: { in: ['pending', 'approved'] } },
    });
    if (existingApp) {
      return reply.status(400).send({ success: false, error: '该 Steam64 已有待审核的申请' });
    }

    // 消耗邀请码
    await prisma.invitationCode.update({
      where: { id: inv.id },
      data: { usedCount: { increment: 1 } },
    });

    // 创建成员（待审核，密码已设置，审核通过后可直接登录）
    await prisma.member.create({
      data: {
        gameId, qqNickname: gameId, username, passwordHash, steamId,
        status: 'applying', rank: 'recruit',
        specializations: '[]', execDirections: '[]',
        joinDate: new Date().toISOString().slice(0, 10),
        availableSlots: '', timezone: 'GMT+8',
      },
    });

    // 创建审核申请（管理层审核入口）
    await prisma.recruitmentApplication.create({
      data: {
        gameId,
        specialization: '',
        source: source || '',
        status: appStatus,
        reason: `用户名: ${username}, Steam64: ${steamId}${banned ? ' [黑名单: ' + banned.reason + ']' : ''}`,
      },
    });

    if (banned) {
      return { success: true, message: '你的 Steam 账号已被列入黑名单，如有疑问请联系管理层', pending: true, blacklisted: true };
    }
    return { success: true, message: '申请已提交，请等待管理层审核', pending: true };
  });

  // POST /api/auth/change-password — 修改密码
  app.post('/auth/change-password', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user?.memberId) return reply.status(401).send({ success: false, error: '请先登录' });
    const { oldPassword, newPassword } = request.body as { oldPassword: string; newPassword: string };
    if (!newPassword || newPassword.length < 8) return reply.status(400).send({ success: false, error: '新密码至少8位' });
    if (!/[a-zA-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) return reply.status(400).send({ success: false, error: '密码必须包含字母和数字' });

    const member = await prisma.member.findUnique({ where: { id: request.user.memberId } });
    if (!member || !member.passwordHash) return reply.status(400).send({ success: false, error: '当前账号未设置密码' });

    const valid = await bcrypt.compare(oldPassword, member.passwordHash);
    if (!valid) return reply.status(400).send({ success: false, error: '当前密码错误' });

    const newHash = await bcrypt.hash(newPassword, 10);
    // 更新密码版本，使旧 token 失效
    await prisma.member.update({
      where: { id: request.user.memberId },
      data: { passwordHash: newHash, tokenVersion: { increment: 1 } },
    });
    return { success: true, message: '密码已修改，请重新登录' };
  });

  // POST /api/auth/unbind — 解绑账号（清除用户名和密码，保留队员数据）
  app.post('/auth/unbind', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user?.memberId) return reply.status(401).send({ success: false, error: '请先登录' });
    await prisma.member.update({
      where: { id: request.user.memberId },
      data: { username: null, passwordHash: null },
    });
    return { success: true, message: '已解绑，队员信息已保留。可使用 Steam64 重新绑定新账号。' };
  });

  // GET /api/auth/me — 获取当前用户
  app.get('/auth/me', async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) return reply.status(401).send({ success: false, error: '未登录' });
    return { success: true, data: request.user };
  });

  // GET /api/auth/qq/url — QQ 登录链接（暂不可用）
  app.get('/auth/qq/url', async () => {
    return { success: true, data: { url: null, message: 'QQ 登录暂未开放，请使用用户名密码登录' } };
  });
}
