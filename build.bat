@echo off
chcp 65001 >nul
echo ============================================
echo   ST Squad - 构建部署包
echo ============================================
echo.

echo [1/2] 构建后端（esbuild 单文件打包）...
call npx esbuild packages/server/src/index.ts --bundle --platform=node --format=esm --outfile=build-deploy/server/dist/index.mjs --external:bcryptjs --external:@prisma/client --external:dotenv --external:jsonwebtoken --external:bufferutil --external:utf-8-validate
if %errorlevel% neq 0 (
  echo 后端构建失败！
  pause
  exit /b 1
)
echo 后端构建完成。

echo.
echo [2/2] 构建前端（Vite）...
cd packages\web
call npx vite build --outDir ../../build-deploy/web --emptyOutDir
cd ..\..
if %errorlevel% neq 0 (
  echo 前端构建失败！
  pause
  exit /b 1
)
echo 前端构建完成。

echo.
echo ============================================
echo   构建完成！部署文件在 build-deploy/ 目录
echo ============================================
echo.
echo 打包命令：tar -czf st-squad-deploy.tar.gz -C build-deploy .
echo 上传到服务器后解压并重启 PM2 即可。
pause
