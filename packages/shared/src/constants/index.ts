// ============================================================
// 成员等级枚举（四级金字塔）
// 执行组和管理层是职位（通过角色委任），不在晋升路线中
// ============================================================

export enum MemberRank {
  /** L1 - 新兵营 */
  RECRUIT = 'recruit',
  /** L2 - 预备役 */
  RESERVE = 'reserve',
  /** L3 - 正式队员 */
  MEMBER = 'member',
  /** L4 - 精英 */
  ELITE = 'elite',
}

// 保留 executive/command 键以兼容旧数据
export const RANK_LABELS: Record<string, string> = {
  [MemberRank.RECRUIT]: '新兵营',
  [MemberRank.RESERVE]: '预备役',
  [MemberRank.MEMBER]: '正式队员',
  [MemberRank.ELITE]: '精英',
  executive: '执行组',
  command: '管理层',
};

export const RANK_LEVELS: Record<MemberRank, number> = {
  [MemberRank.RECRUIT]: 1,
  [MemberRank.RESERVE]: 2,
  [MemberRank.MEMBER]: 3,
  [MemberRank.ELITE]: 4,
};

// ============================================================
// 成员状态枚举
// ============================================================

export enum MemberStatus {
  /** 申请中 */
  APPLYING = 'applying',
  /** 新兵营 */
  RECRUIT = 'recruit',
  /** 预备役 */
  RESERVE = 'reserve',
  /** 正式队员 */
  MEMBER = 'member',
  /** 精英 */
  ELITE = 'elite',
  /** 退役 */
  RETIRED = 'retired',
}

// ============================================================
// 四大专精方向
// ============================================================

export enum Specialization {
  /** 指挥官/小队长 */
  COMMANDER = 'C',
  /** 步兵 */
  INFANTRY = 'I',
  /** 直升机飞行员 */
  HELICOPTER = 'H',
  /** 载具组 */
  VEHICLE = 'V',
}

export const SPECIALIZATION_LABELS: Record<Specialization, string> = {
  [Specialization.COMMANDER]: '队长',
  [Specialization.INFANTRY]: '步兵',
  [Specialization.HELICOPTER]: '直升机',
  [Specialization.VEHICLE]: '载具',
};

// ============================================================
// 队标前缀格式
// ============================================================

export enum TagBracket {
  /** 无队标 */
  NONE = 'none',
  /** [S.T.X] */
  BRACKET = 'bracket',
  /** -S.T.X- */
  DASH = 'dash',
  /** =S.T.X= */
  EQUAL = 'equal',
}

export const TAG_BASE = 'S.T';

/** 等级 → 队标格式映射（保留 executive/command 以兼容旧数据） */
export const RANK_TAG_BRACKET: Record<string, TagBracket> = {
  [MemberRank.RECRUIT]: TagBracket.NONE,
  [MemberRank.RESERVE]: TagBracket.BRACKET,
  [MemberRank.MEMBER]: TagBracket.DASH,
  [MemberRank.ELITE]: TagBracket.EQUAL,
  executive: TagBracket.EQUAL,
  command: TagBracket.EQUAL,
};

// ============================================================
// 执行组九大方向
// ============================================================

export enum ExecDirection {
  RECRUIT_TRAINING = 'exec_recruit',
  FINANCE = 'exec_finance',
  TEAMSPEAK = 'exec_teamspeak',
  TRAINING_SERVER = 'exec_trainingserver',
  DIPLOMACY = 'exec_diplomacy',
  MEDIA = 'exec_media',
  COMPETITIVE = 'exec_competitive',
  TECH = 'exec_tech',
  HR = 'exec_hr',
}

export const EXEC_DIRECTION_LABELS: Record<ExecDirection, string> = {
  [ExecDirection.RECRUIT_TRAINING]: '新兵营管理与训练',
  [ExecDirection.FINANCE]: '资金管理',
  [ExecDirection.TEAMSPEAK]: 'TeamSpeak 服务器管理',
  [ExecDirection.TRAINING_SERVER]: '训练服管理',
  [ExecDirection.DIPLOMACY]: '对外外交',
  [ExecDirection.MEDIA]: 'B站/抖音账号运营',
  [ExecDirection.COMPETITIVE]: '赛事竞技管理',
  [ExecDirection.TECH]: '技术开发支持',
  [ExecDirection.HR]: '人事与社区运营',
};

// ============================================================
// 权限点枚举
// ============================================================

export enum Permission {
  /** 系统配置 */
  SYSTEM_CONFIG = 'system:config',
  /** 人事任免（升降级/开除） */
  HR_APPOINT = 'hr:appoint',
  /** 全队成员档案查看 */
  MEMBER_VIEW_ALL = 'member:view_all',
  /** 编制调整 */
  ORG_ADJUST = 'org:adjust',
  /** 招新审核 */
  RECRUIT_REVIEW = 'recruit:review',
  /** 创建活动 */
  EVENT_CREATE = 'event:create',
  /** 管理活动（全队） */
  EVENT_MANAGE = 'event:manage',
  /** 报名/签到活动 */
  EVENT_ATTEND = 'event:attend',
  /** 训练/考核评分 */
  TRAINING_SCORE = 'training:score',
  /** 查看考核成绩 */
  TRAINING_VIEW = 'training:view',
  /** 服务器管理 */
  SERVER_MANAGE = 'server:manage',
  /** Admin 日志/举报处理 */
  ADMIN_HANDLE = 'admin:handle',
  /** 财务审批/资金管理 */
  FINANCE_MANAGE = 'finance:manage',
  /** 对外联络/外交 */
  DIPLOMACY_MANAGE = 'diplomacy:manage',
  /** 媒体内容发布 */
  MEDIA_PUBLISH = 'media:publish',
  /** 赛事/战术管理 */
  COMPETITIVE_MANAGE = 'competitive:manage',
  /** 技术/系统维护 */
  TECH_MAINTAIN = 'tech:maintain',
  /** 团建活动组织 */
  HR_TEAMBUILD = 'hr:teambuild',
  /** 发布公告 */
  ANNOUNCE_CREATE = 'announce:create',
  /** 导出数据 */
  DATA_EXPORT = 'data:export',
  /** 查看个人档案 */
  MEMBER_VIEW_SELF = 'member:view_self',
}

// ============================================================
// 活动类型
// ============================================================

export enum EventType {
  OFFICIAL_MATCH = 'official_match',
  TRAINING_MATCH = 'training_match',
  NEW_RECRUIT = 'new_recruit',
  INTERNAL_SCRIM = 'internal_scrim',
  TEAMBUILD = 'teambuild',
  TAG_EXAM = 'tag_exam',
  MEETING = 'meeting',
  REVIEW = 'review',
}

export const EVENT_TYPE_LABELS: Record<EventType, string> = {
  [EventType.OFFICIAL_MATCH]: '正式比赛',
  [EventType.TRAINING_MATCH]: '训练赛',
  [EventType.NEW_RECRUIT]: '新训',
  [EventType.INTERNAL_SCRIM]: '队内对抗',
  [EventType.TEAMBUILD]: '团建',
  [EventType.TAG_EXAM]: '队标考核',
  [EventType.MEETING]: '开会',
  [EventType.REVIEW]: '复盘',
};

// ============================================================
// 退役原因
// ============================================================

export enum RetireReason {
  VOLUNTARY = 'voluntary',
  INACTIVE = 'inactive',
  DISCIPLINARY = 'disciplinary',
}

export const RETIRE_REASON_LABELS: Record<RetireReason, string> = {
  [RetireReason.VOLUNTARY]: '主动退出',
  [RetireReason.INACTIVE]: '不活跃清理',
  [RetireReason.DISCIPLINARY]: '违纪开除',
};

// ============================================================
// 处分类型
// ============================================================

export enum PenaltyType {
  WARNING = 'warning',
  DEMERIT = 'demerit',
  PROBATION = 'probation',
  DISMISSAL = 'dismissal',
}

export const PENALTY_TYPE_LABELS: Record<PenaltyType, string> = {
  [PenaltyType.WARNING]: '警告',
  [PenaltyType.DEMERIT]: '记过',
  [PenaltyType.PROBATION]: '留队察看',
  [PenaltyType.DISMISSAL]: '建议开除',
};

// ============================================================
// 考核评分
// ============================================================

export enum ExamResult {
  PASS = 'pass',
  FAIL = 'fail',
}

// ============================================================
// 角色编码常量
// ============================================================

export const ROLE_CODES = {
  CAPTAIN: 'captain',
  VICE_CAPTAIN: 'vice_captain',
  ELITE: 'elite',
  MEMBER: 'member',
  RESERVE: 'reserve',
  RECRUIT: 'recruit',
} as const;

// ============================================================
// 等级 & 专精颜色（统一管理，页面从 shared 导入）
// ============================================================

export const RANK_COLORS: Record<string, string> = {
  command: '#c9a227', executive: '#c44d34', elite: '#324266',
  member: '#335183', reserve: '#648AAE', recruit: '#9CB2BF',
};

export const SPEC_COLORS: Record<string, string> = {
  C: '#FF971C', I: '#A8A7A3', H: '#DB4600', V: '#2A2A61',
};
