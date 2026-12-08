@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 请安装 Node.js 22 或更新版本，再运行本文件。
  pause
  exit /b 1
)
start "" "http://127.0.0.1:8767/"
node scripts/serve.mjs
pause
