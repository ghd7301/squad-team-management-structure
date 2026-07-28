# ST 战队管理系统 — 部署教程

## 一、在本机生成部署包

双击运行项目根目录下的 `pack-deploy.bat`，会自动生成 `st-squad-deploy.zip`。

把这个 zip 文件复制到目标电脑。

## 二、目标电脑环境准备

### 1. 安装 Node.js

打开 https://nodejs.org ，下载 **LTS 版本（≥ 20）**，一路下一步安装。

验证安装：
```bash
node --version   # 应显示 v20.x.x 或更高
```

### 2. 安装 pnpm

打开命令提示符（Win+R → cmd），执行：
```bash
npm install -g pnpm
```

## 三、部署

1. 把 `st-squad-deploy.zip` 解压到任意目录（如 `D:\st-squad`）
2. 进入解压后的目录，双击 **`setup.bat`**
3. 等待安装完成（约 3-5 分钟）

## 四、启动

打开**两个**命令提示符窗口：

**终端 1（后端）：**
```bash
cd D:\st-squad
pnpm dev:server
```
看到 `Server listening at http://127.0.0.1:3000` 即启动成功。

**终端 2（前端）：**
```bash
cd D:\st-squad
pnpm dev:web
```
看到 `Local: http://localhost:5173` 即启动成功。

浏览器打开 **http://localhost:5173** 即可使用。

## 五、登录

所有成员默认密码：运行 `npx tsx prisma/set-passwords.ts` 查看（首次登录后请修改）

管理层账号（用户名取成员英文+序号，如 `jet233_1`）

## 六、局域网访问

如果其他电脑需要访问，前端 IP 已自动绑定局域网地址。

浏览器打开 `http://部署机IP:5173`（如 `http://192.168.1.100:5173`）

## 七、数据备份

定期备份数据库文件：
```
D:\st-squad\packages\server\prisma\dev.db
```

复制到安全位置即可。恢复时覆盖回去，重启服务端。

## 八、常见问题

**Q：启动报错 "EADDRINUSE"？**
A：端口被占用。关闭已启动的终端窗口，重试。

**Q：页面能打开但数据为空？**
A：检查 `packages/server/prisma/dev.db` 是否存在，重新解压部署包。

**Q：想重置数据？**
```bash
cd D:\st-squad\packages\server
del prisma\dev.db
npx prisma migrate dev --name init
npx tsx prisma/seed-directions.ts
```
