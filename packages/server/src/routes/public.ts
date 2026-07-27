import type { FastifyInstance } from 'fastify';
import { prisma } from '../lib/prisma.js';
import { env } from '../config.js';

const RANK_LABELS: Record<string, string> = { recruit: '新兵营', reserve: '预备役', member: '正式队员', elite: '精英' };
const SPEC_LABELS: Record<string, string> = { C: '载具', I: '步兵', H: '飞行员', V: '特装' };

function safeJsonParse(s: string | null): string[] {
  try {
    return JSON.parse(s || '[]');
  } catch {
    return [];
  }
}

const AVATAR_CACHE_TTL = 6 * 60 * 60 * 1000;
const avatarCache = new Map<string, { url: string; ts: number }>();

async function fetchSteamAvatars(steamIds: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (!env.STEAM_API_KEY) return result;

  const now = Date.now();
  const missing: string[] = [];
  for (const id of steamIds) {
    const cached = avatarCache.get(id);
    if (cached && now - cached.ts < AVATAR_CACHE_TTL) {
      result.set(id, cached.url);
    } else {
      missing.push(id);
    }
  }

  for (let i = 0; i < missing.length; i += 100) {
    const batch = missing.slice(i, i + 100);
    try {
      const url =
        'https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/' +
        `?key=${env.STEAM_API_KEY}&steamids=${batch.join(',')}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        response?: { players?: Array<{ steamid: string; avatarfull?: string }> };
      };
      const players = json.response?.players || [];
      for (const p of players) {
        if (p.avatarfull) {
          avatarCache.set(p.steamid, { url: p.avatarfull, ts: now });
          result.set(p.steamid, p.avatarfull);
        }
      }
    } catch {
      // Steam 不可达时静默跳过，前端回退默认头像
    }
  }

  return result;
}

export async function publicRoutes(app: FastifyInstance) {
  // GET /api/public/roster — 全战队名册（需 API key）
  app.get('/public/roster', async (request) => {
    const key = (request.query as Record<string, string>)?.key || '';
    if (!env.API_KEY || key !== env.API_KEY) {
      return { success: false, error: '无效的 API key' };
    }
    const members = await prisma.member.findMany({
      where: { status: { notIn: ['retired', 'applying'] } },
      orderBy: { joinDate: 'desc' },
      select: {
        id: true,
        gameId: true,
        qqNickname: true,
        joinDate: true,
        rank: true,
        specializations: true,
        execDirections: true,
        roleAssignments: {
          include: { role: { select: { code: true, name: true } } },
        },
      },
    });
    const directions = await prisma.execDirection.findMany({ select: { code: true, name: true } });
    const dirMap = Object.fromEntries(directions.map((d) => [d.code, d.name]));
    return {
      success: true,
      data: members.map((m) => ({
        id: m.id,
        gameId: m.gameId,
        nickname: m.qqNickname,
        joinDate: m.joinDate,
        rank: m.rank,
        rankLabel: RANK_LABELS[m.rank] || m.rank,
        specializations: safeJsonParse(m.specializations),
        specializationLabels: safeJsonParse(m.specializations).map((s: string) => SPEC_LABELS[s] || s),
        execDirections: safeJsonParse(m.execDirections),
        execDirectionLabels: safeJsonParse(m.execDirections).map((d: string) => dirMap[d] || d),
        roles: m.roleAssignments.map((ra) => ({ code: ra.role.code, name: ra.role.name })),
      })),
    };
  });

  app.get('/public/members', async () => {
    const members = await prisma.member.findMany({
      where: { status: { notIn: ['retired', 'applying'] } },
      orderBy: { joinDate: 'desc' },
      select: {
        id: true,
        gameId: true,
        qqNickname: true,
        qqAvatar: true,
        steamId: true,
        rank: true,
        specializations: true,
      },
    });

    const needSteam = members
      .filter((m) => !m.qqAvatar && m.steamId)
      .map((m) => m.steamId as string);
    const steamAvatars = await fetchSteamAvatars(needSteam);

    return {
      success: true,
      data: members.map((m) => ({
        id: m.id,
        gameId: m.gameId,
        nickname: m.qqNickname,
        avatar: m.qqAvatar || (m.steamId ? steamAvatars.get(m.steamId) || null : null),
        rank: m.rank,
        specializations: safeJsonParse(m.specializations),
      })),
    };
  });

  app.get('/public/matches', async () => {
    const matches = await prisma.match.findMany({
      orderBy: { matchTime: 'desc' },
      select: {
        id: true,
        name: true,
        opponent: true,
        matchTime: true,
        ourScore: true,
        oppScore: true,
        result: true,
        factions: true,
        mapName: true,
        playerCount: true,
      },
    });
    return { success: true, data: matches };
  });

  app.get('/public/stats', async () => {
    const [memberCount, matchCount, winCount] = await Promise.all([
      prisma.member.count({ where: { status: { notIn: ['retired', 'applying'] } } }),
      prisma.match.count(),
      prisma.match.count({ where: { result: 'win' } }),
    ]);
    return { success: true, data: { memberCount, matchCount, winCount } };
  });
}
