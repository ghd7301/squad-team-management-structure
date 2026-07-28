# ST 战队管理系统 — Agent 交接文档

> **项目**：Special Tactics Team (ST) Squad 战队管理系统  
> **交接日期**：2026-06-11
> **当前状态**：核心功能完整，权限体系重构完成，安全加固完成，可部署上线
> **总代码量**：~18,000 行（shared 800 + server 6,500 + web 10,500）

---

## 1. 项目简介

为 Squad 战术小队游戏的 ST 战队开发的内部管理系统。Web 管理后台 14 个功能模块，全栈 TypeScript，SQLite 数据库，已通过完整权限审计。

---

## 2. 快速启动

```bash
npm install -g pnpm
pnpm install
cd packages/server
npx prisma db push
npx tsx prisma/seed-directions.ts
cd ../..
# 终端1：
pnpm dev:server    # → http://localhost:3000
# 终端2：
pnpm dev:web       # → http://localhost:5173
```

**当前管理员**：见 `packages/server/prisma/setup-admin.ts`（运行后请立即修改密码）  
**邀请码**：`FB3BCBFD`（99次）  
**队员注册**：http://localhost:5173/register（需 Steam64 + 邀请码）

---

## 3. 技术栈

| 层 | 技术 |
|----|------|
| 前端 | React 18 + TypeScript + Vite 6 + Ant Design 5 + Zustand 5 |
| 后端 | Fastify 5 + TypeScript + Prisma 6 + bcrypt + JWT |
| 数据库 | SQLite（`packages/server/prisma/dev.db`） |
| 打包部署 | `node pack-deploy.js` → `st-squad-deploy.zip` |

---

## 4. 权限体系（核心，不要推翻）

### 等级（四层金字塔，决定队标）
```
新兵营(无标) → 预备役([S.T.X]) → 正式队员(-S.T.X-) → 精英(=S.T.X=)
```

### 职位（不改变等级和队标）
- **管理层**（正副队长）：仅从精英中任命，拥有 `captain`/`vice_captain` 角色
- **执行组**（九大方向）：预备役及以上即可委任，拥有 `execDirections`

### 权限判断函数（`auth.ts` store）
| 函数 | 范围 |
|------|------|
| `isManagement()` | captain / vice_captain |
| `canManage()` | 同 isManagement（**不含 elite**） |
| `isManagementOrExec()` | 管理层 + 任意执行组成员 |
| `canAddMember()` | 管理层 + exec_hr |
| `canManageCompetitive()` | 管理层 + exec_competitive |

### 后端权限
所有敏感路由（CRUD、晋升、委任、踢出、审核等）均有后端角色校验，不依赖前端 AdminRoute。

---

## 5. 项目结构

```
packages/shared/src/
  constants/index.ts     # 枚举（MemberRank/Specialization/EventType/Permission等）
  types/                 # TS 接口

packages/server/src/
  index.ts               # Fastify 入口
  config.ts              # 环境变量
  lib/prisma.ts          # PrismaClient
  plugins/auth.ts        # JWT 解析中间件
  plugins/rbac.ts        # RBAC 插件（已注册，未强制 preHandler）
  routes/
    auth.ts              # 登录/注册/解绑/改密码（含限流+Token失效+登录日志）
    members.ts           # 成员 CRUD/晋升/降级/退役/踢出/委任/导出/时间线/标签
    events.ts            # 活动 CRUD/报名/导出（比赛类型联动赛事）
    training.ts          # 训练科目 CRUD/报名/取消/评分/导出
    recruitment.ts       # 招新申请/审核（自动建新兵）
    hr.ts                # 投诉/处分/捐款（已移除导师）
    competitive.ts       # 比赛/积分/参赛名单（防重复积分）
    announcements.ts     # 公告/通知（等级定向+自动通知推送）
    servers.ts           # 服务器管理+租金缴纳
    directions.ts        # 执行组方向 CRUD
    invitations.ts       # 邀请码生成/验证/报废

packages/web/src/
  App.tsx                # 路由配置
  api/client.ts          # Axios 封装（401自动跳转）
  stores/auth.ts         # 登录状态+权限判断
  layouts/MainLayout.tsx # 侧边栏+顶栏+铃铛红点+通知下拉
  pages/
    Login.tsx            # 登录
    RegisterPage.tsx     # 自助注册（邀请码+Steam64绑定or审核）
    Dashboard.tsx        # 首页仪表盘（四层金字塔+统计卡片+横幅）
    members/
      MembersPage.tsx    # 成员列表（服务端分页+筛选举+导出CSV+晋升确认）
      MemberDetailPage.tsx # 成员详情（编辑/晋升/降级/退役/踢出/委任/标签/时间线）
    OrganizationPage.tsx # 编制职级（四层金字塔+执行组方向+新建方向）
    EventsPage.tsx       # 活动管理（报名/导出/赛事联动/团建上限3个/注意事项）
    TrainingPage.tsx     # 训练考核（报名/取消/导出/队标考核PDF）
    RecruitmentPage.tsx  # 招新管理（审核+邀请码生成）
    CompetitivePage.tsx  # 赛事竞技（阵营/人数/地图/模组/MVP选择器/参赛名单/活动关联）
    AnnouncementsPage.tsx # 公告通知（等级定向推送）
    HrPage.tsx           # 人事社区（处分/捐款/投诉-提交+处理）
    ServersPage.tsx      # 服务器管理（缴费记录）
    SettingsPage.tsx     # 系统设置（战队信息/密码/操作日志）
```

---

## 6. 当前数据库（54人，来自Excel导入）

所有成员 Steam64 + 队标已录入。用户名和密码已清除，队员需自行注册绑定。

管理员 Jet233 已预先绑定（运行 setup-admin 脚本设置初始密码后请立即修改）

---

## 7. 关键设计决策

### 队标
- 多专精拆分：`=S.T.I= =S.T.V= 幻鹰`（非 `=S.T.IV=`）
- 无专精预备役：`[S.T] 成员名`
- 算法在 `members.ts` 的 `generateTag()` / `makeGameId()`

### 注册流程
1. 填 Steam64 + 邀请码
2. Steam64 匹配已有成员 → 直接绑定登录
3. 不匹配 → 进入招新审核队列（管理层审批后自动建新兵）
4. Steam64 在黑名单 → 标记为 `blacklisted` 状态，不可通过

### 安全机制
- bcrypt 密码哈希 / JWT 7天过期 / Token 版本号（改密码后旧Token失效）
- 登录限流：5次失败锁定15分钟
- 登录日志：记录每次登录成功/失败+IP
- 邀请码：注册必须，管理层生成，可设次数+过期时间

### 活动与赛事联动
- 创建正式比赛/训练赛活动 → 自动创建 Match 记录
- 队员报名活动 → 自动加入赛事参赛名单（首发）

### 红点系统
- 侧边栏各栏目显示未处理数（招新待审/投诉待处/活动可报名/训练可报名/未读公告）
- 铃铛汇总所有红点，点击展开下拉跳转
- 查看后消除，已读状态持久化到 localStorage

---

## 8. 部署

```bash
node pack-deploy.js              # 生成 st-squad-deploy.zip
# 传到服务器 → 解压 → setup.bat → pnpm dev:server + pnpm dev:web
```

---

## 9. 待完成

| 项目 | 说明 |
|------|------|
| Steam OpenID 登录 | 需申请 Steam API Key |
| PostgreSQL 切换 | 改 schema provider 即可 |

---

> **一句话给下一个 Agent**：`pnpm install && pnpm dev:web` 即可看到登录页。管理员账号运行 `npx tsx prisma/setup-admin.ts` 初始化。数据库在 `packages/server/prisma/dev.db`。`node pack-deploy.js` 生成部署包。
