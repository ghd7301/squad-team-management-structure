# Special Tactics Team (ST) — 战队管理系统 技术方案文档

> **关联文档**：`Squad战队管理系统需求文档.md`  
> **版本**：v2.0  
> **日期**：2026-06-11  
> **状态**：核心功能完整，权限体系重构，安全加固完成  

---

## 目录

1. [技术选型](#1-技术选型)
2. [系统架构](#2-系统架构)
3. [项目结构](#3-项目结构)
4. [数据库设计](#4-数据库设计)
5. [API 路由一览](#5-api-路由一览)
6. [认证与权限](#6-认证与权限)
7. [队标自动生成算法](#7-队标自动生成算法)
8. [前端路由与权限隔离](#8-前端路由与权限隔离)
9. [部署方案](#9-部署方案)
10. [开发环境搭建](#10-开发环境搭建)

---

## 1. 技术选型

| 层 | 技术 | 选型理由 |
|----|------|----------|
| **前端框架** | React 18 + TypeScript | Admin 类组件库丰富 |
| **构建工具** | Vite 6 | 秒级 HMR |
| **UI 组件库** | Ant Design 5 | 成熟的企业级中后台组件库 |
| **路由** | React Router 6 | 事实标准 |
| **状态管理** | Zustand 5 | 轻量、TS 友好 |
| **请求库** | Axios | 拦截器、token 注入 |
| **后端框架** | Fastify 5 + TypeScript | 高性能、插件体系成熟 |
| **ORM** | Prisma 6 | 类型安全的数据库访问 |
| **数据库** | SQLite（开发）/ PostgreSQL（生产） | 开发零依赖，生产可无缝切换 |
| **认证** | 用户名密码 + bcrypt + JWT + 邀请码注册 + 登录限流 | Steam OpenID 待后续接入 |
| **容器化** | Docker Compose（可选） | PostgreSQL 容器用于生产 |
| **运行时** | tsx（TypeScript 直接执行） | 无需编译，开发即运行 |

---

## 2. 系统架构

### 2.1 当前运行架构

```
浏览器 (localhost:5173)
    │  HTTP (Vite 代理 /api → :3000)
    ▼
Fastify API (localhost:3000)
    │  Prisma Client
    ▼
SQLite (packages/server/prisma/dev.db)
```

### 2.2 未来架构（生产环境）

```
浏览器
    │  HTTPS
    ▼
Nginx (443)
    ├── /api/* → Fastify (3000)
    └── /*     → React 静态文件
         │
         ▼
    PostgreSQL 16
```

---

## 3. 项目结构

```
st-squad/
├── package.json                     # pnpm workspace 根配置
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── docker-compose.yml               # PostgreSQL（可选）
├── .env                             # 环境变量
├── .env.example
├── .gitignore
│
├── packages/
│   ├── shared/                      # 共享类型与常量
│   │   └── src/
│   │       ├── constants/index.ts   # 所有枚举（等级/专精/权限/活动类型…）
│   │       └── types/               # TS 接口（成员/队标/认证/活动/通用）
│   │
│   ├── server/                      # Fastify 后端
│   │   ├── prisma/
│   │   │   ├── schema.prisma        # 24 张核心表
│   │   │   ├── seed.ts              # 种子数据（37成员/8活动/19科目）
│   │   │   └── dev.db               # SQLite 数据库文件
│   │   └── src/
│   │       ├── index.ts             # Fastify 入口
│   │       ├── config.ts            # 环境变量加载
│   │       ├── lib/prisma.ts        # PrismaClient 单例
│   │       ├── plugins/
│   │       │   ├── auth.ts          # JWT 解析中间件
│   │       │   └── rbac.ts          # RBAC 权限装饰器
│   │       └── routes/
│   │           ├── health.ts        # 健康检查
│   │           ├── auth.ts          # 登录/修改密码
│   │           ├── members.ts       # 成员 CRUD + 晋升/降级/退役 + 队标生成
│   │           ├── events.ts        # 活动 CRUD + 报名/签到
│   │           ├── training.ts      # 训练科目 + 考核评分
│   │           ├── recruitment.ts   # 招新申请 + 审核
│   │           ├── hr.ts            # 导师/处分/捐款/投诉
│   │           ├── competitive.ts   # 比赛管理 + 积分系统
│   │           ├── announcements.ts # 公告 + 通知
│   │           └── servers.ts       # 服务器管理
│   │
│   └── web/                         # React 前端
│       ├── vite.config.ts           # 含 /api → :3000 代理
│       ├── index.html
│       └── src/
│           ├── main.tsx             # 入口 + Ant Design 主题 + 中文 locale
│           ├── App.tsx              # 路由配置 + ProtectedRoute + AdminRoute
│           ├── api/client.ts        # Axios 封装 + token 注入
│           ├── stores/auth.ts       # 登录状态 + 角色判断
│           ├── styles/global.css    # 全局样式
│           ├── layouts/MainLayout.tsx  # 侧边栏 + 顶栏 + 权限过滤菜单
│           └── pages/
│               ├── Login.tsx            # 用户名密码登录
│               ├── Dashboard.tsx        # 仪表盘
│               ├── OrganizationPage.tsx # 编制金字塔
│               ├── EventsPage.tsx       # 活动管理
│               ├── TrainingPage.tsx     # 训练考核
│               ├── RecruitmentPage.tsx  # 招新管理
│               ├── CompetitivePage.tsx  # 赛事竞技
│               ├── AnnouncementsPage.tsx# 公告通知
│               ├── ServersPage.tsx      # 服务器管理
│               ├── HrPage.tsx           # 人事团建
│               ├── SettingsPage.tsx     # 系统设置
│               └── members/
│                   ├── MembersPage.tsx   # 成员列表
│                   └── MemberDetailPage.tsx # 成员详情
```

---

## 4. 数据库设计

### 4.1 核心表（共 24 张）

| 表 | 用途 |
|----|------|
| Member | 成员档案（含 username/passwordHash） |
| GameIdHistory | 游戏 ID 改名记录 |
| RankHistory | 晋升/降级记录 |
| SpecializationHistory | 专精方向变更记录 |
| Role / RolePermission / RoleAssignment | RBAC 权限体系 |
| TagRecord | 队标记录（等级+专精→自动生成格式） |
| Event / EventRegistration | 活动与报名 |
| Attendance | 考勤签到 |
| TrainingSubject / TrainingScore | 训练科目与考核成绩 |
| RecruitmentApplication | 招新申请（审核流水线） |
| Server / AdminLog | 服务器管理与操作日志 |
| Match / MatchRoster | 比赛与参赛名单 |
| Announcement / Notification | 公告与站内通知 |
| Complaint / Penalty | 投诉与处分 |
| Donation | 自愿捐款记录 |
| PointsRecord | 积分明细 |
| AuditLog | 操作审计日志 |

### 4.2 关键设计

- **Member.specializations**：JSON 数组，如 `["I","V"]`，支持多专精
- **队标自动生成**：由系统根据 `rank` + `specializations` 自动计算 `gameId`
- **软删除**：退役 = `status: 'retired'`，数据保留
- **SQLite 兼容**：Prisma 的 `provider` 切换即可切换 PostgreSQL

---

## 5. API 路由一览

### 认证
```
POST /api/auth/login              登录（用户名+密码）
POST /api/auth/change-password    修改密码
GET  /api/auth/me                 获取当前用户
```

### 成员
```
GET    /api/members               列表（搜索/筛选/分页）
GET    /api/members/stats         仪表盘统计
GET    /api/members/:id           详情（含改名/晋升/队标历史）
POST   /api/members               创建（自动生成队标 gameId）
PUT    /api/members/:id           更新（改名自动记录历史）
POST   /api/members/:id/promote   晋升（自动升队标格式 [S.T.X]→-S.T.X-→=S.T.X=）
POST   /api/members/:id/demote    降级
POST   /api/members/:id/retire    退役
```

### 活动
```
GET    /api/events                列表
POST   /api/events                创建（普通队员仅可创建团建）
PUT    /api/events/:id            更新
DELETE /api/events/:id            删除（仅管理组）
POST   /api/events/:id/register   报名
POST   /api/events/:id/checkin    签到
POST   /api/events/:id/cancel     取消报名
```

### 训练
```
GET    /api/training/subjects     科目列表（可按专精筛选）
POST   /api/training/subjects     创建科目
DELETE /api/training/subjects/:id 删除科目
GET    /api/training/scores/:memberId  某成员成绩
POST   /api/training/scores       录入成绩（自动检测全科通过→晋升建议）
```

### 招新
```
POST   /api/recruitment/apply     公开提交申请
GET    /api/recruitment           申请列表
POST   /api/recruitment/:id/review 审核（通过→自动建新兵）
```

### 人事
```
GET    /api/hr/mentors            导师关系
POST   /api/hr/mentors            分配导师
GET    /api/hr/penalties          处分列表
POST   /api/hr/penalties          记录处分
GET    /api/hr/donations          捐款列表
POST   /api/hr/donations          记录捐款
GET    /api/hr/complaints         投诉列表
POST   /api/hr/complaints         提交投诉
```

### 赛事
```
GET    /api/matches               比赛列表
POST   /api/matches               创建比赛
PUT    /api/matches/:id           录入结果（自动积分）
DELETE /api/matches/:id           删除
GET    /api/points                积分排行榜（API 保留，前端页面已移除）
```

### 公告/通知/服务器
```
GET    /api/announcements         公告列表
POST   /api/announcements         发布公告
DELETE /api/announcements/:id     删除公告
GET    /api/notifications         通知列表
POST   /api/notifications/read-all 全部已读
GET    /api/servers               服务器列表
POST   /api/servers               添加
PUT    /api/servers/:id           编辑
DELETE /api/servers/:id           删除
```

---

## 6. 认证与权限

### 6.1 登录流程

```
前端表单 → POST /api/auth/login { username, password }
    → bcrypt 比对密码 → 签发 JWT（含 memberId + roleCodes + permissions）
    → 前端存储 token 到 localStorage
    → 后续请求在 Authorization: Bearer <token> 头携带
    → Fastify auth 插件解析 JWT → 注入 request.user
```

### 6.2 RBAC 权限

六种系统角色：`captain` / `vice_captain` / `elite` / `member` / `reserve` / `recruit`

每个角色绑定一组权限点（存储为 RolePermission 表），JWT 中携带 permissions 数组。

### 6.3 前端权限隔离

| 角色 | 可见菜单 | 可操作 |
|------|----------|--------|
| 管理组 (captain/vice_captain/elite) | 全部 12 个 | 添加成员/晋升/降级/退役/删除活动… |
| 正式队员 (member) | 7 个（无招新/训练/服务器/人事/设置） | 仅查看/报名/签到/创建团建 |
| 新兵/预备役 | 同上 | 同上 |

管理组顶栏显示金色「管理组」标签。路由级 AdminRoute 守卫阻止直接访问管理页面。

---

## 7. 队标自动生成算法

```typescript
function generateTag(rank: MemberRank, specializations: string[]): string {
  const bracket = RANK_TAG_BRACKET[rank];        // none | bracket | dash | equal
  if (bracket === 'none' || specializations.length === 0) return '';
  const suffix = specializations.sort().join(''); // 如 "IV"
  switch (bracket) {
    case 'bracket': return `[S.T.${suffix}]`;
    case 'dash':    return `-S.T.${suffix}-`;
    case 'equal':   return `=S.T.${suffix}=`;
  }
}

// gameId = tag + " " + nickname
// 示例：[S.T.I] Neon → -S.T.I- Neon → =S.T.I= Neon
```

晋升时自动升级包围符，专精变更时自动更新后缀，改名时记录 GameIdHistory。

---

## 8. 前端路由与权限隔离

| 路由 | 页面 | 权限 |
|------|------|:--:|
| `/login` | 登录页 | 公开 |
| `/` | 仪表盘 | 登录后 |
| `/members` | 成员列表 | 登录后（管理按钮仅管理组可见） |
| `/members/:id` | 成员详情 | 登录后（晋升/降级/退役仅管理组可见） |
| `/organization` | 编制职级 | 登录后 |
| `/events` | 活动管理 | 登录后（创建非团建/删除仅管理组） |
| `/recruitment` | 招新管理 | 管理组 |
| `/training` | 训练考核 | 管理组 |
| `/competitive` | 赛事竞技 | 登录后 |
| `/announcements` | 公告通知 | 登录后 |
| `/servers` | 服务器管理 | 管理组 |
| `/hr` | 人事团建 | 管理组 |
| `/settings` | 系统设置 | 管理组 |

---

## 9. 部署方案

### 9.1 当前开发环境

```bash
# 终端 1 - 后端
cd packages/server && npx tsx ./src/index.ts   # → :3000

# 终端 2 - 前端
cd packages/web && npx vite --host              # → :5173
```

### 9.2 生产环境（Docker）

```yaml
# docker-compose.yml
services:
  postgres:
    image: postgres:16-alpine
  server:
    build: packages/server
    ports: ["3000:3000"]
    depends_on: [postgres]
  web:
    build: packages/web
    ports: ["5173:80"]
```

切换 SQLite → PostgreSQL：修改 `prisma/schema.prisma` 中 `provider = "postgresql"`，更新 `.env` 中 `DATABASE_URL`。

---

## 10. 开发环境搭建

```bash
git clone <repo>
cd st-squad

# 安装 pnpm（如未安装）
npm install -g pnpm

# 安装依赖
pnpm install

# 复制环境变量
cp .env.example .env

# 初始化数据库（SQLite）
cd packages/server
npx prisma migrate dev --name init
npx tsx prisma/seed.ts
npx tsx prisma/seed-training.ts
npx tsx prisma/set-passwords.ts
cd ../..

# 启动后端
pnpm dev:server    # → http://localhost:3000

# 启动前端（新终端）
pnpm dev:web       # → http://localhost:5173

# 登录
# 账号：shadow / 密码见 prisma/set-passwords.ts（队长权限，首次登录后请修改密码）
# 账号：hawk   / 密码见 prisma/set-passwords.ts（正式队员权限，首次登录后请修改密码）
```
