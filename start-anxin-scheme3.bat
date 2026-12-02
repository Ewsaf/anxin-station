@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ===========================================
echo 安心驿站 - React SPA + Node + MySQL 8 + Redis
echo ===========================================
echo.

echo 构建前端 SPA...
call npm run build:web
if errorlevel 1 (
  echo 前端构建失败，已停止
  pause
  exit /b 1
)

netstat -ano | findstr ":3306" >nul
if errorlevel 1 (
  echo 启动 MySQL 8...
  start "anxin-mysql" /min "C:\Users\gujinbin\WorkBuddy\2026-11-13-16-17-07\psy-booking\server\mysql-dist\mysql-8.0.28-winx64\bin\mysqld.exe" --no-defaults --port=3306 --datadir="C:\Users\gujinbin\WorkBuddy\2026-11-13-16-17-07\psy-booking\server\mysql-data" --basedir="C:\Users\gujinbin\WorkBuddy\2026-11-13-16-17-07\psy-booking\server\mysql-dist\mysql-8.0.28-winx64" --default-time-zone=+00:00 --console
) else (
  echo MySQL 8 已在运行
)

netstat -ano | findstr ":6379" >nul
if errorlevel 1 (
  echo 启动 Redis...
  start "anxin-redis" /min "%~dp0tools\redis\redis-server.exe" --port 6379 --bind 127.0.0.1 --save "" --appendonly no
) else (
  echo Redis 已在运行
)

timeout /t 2 >nul
echo.
echo React SPA 已构建（web/dist），Express 负责托管与 API
echo 用户端: http://127.0.0.1:3001/
echo 管理端: http://127.0.0.1:3002/admin
echo 登录页: http://127.0.0.1:3001/login 或 http://127.0.0.1:3002/login
echo 管理员: admin / Knyy@2026
echo 端口 / 名称 / logo 可在管理端“系统配置”修改，也可编辑 data\site-config.json
echo.
call npm start
pause
