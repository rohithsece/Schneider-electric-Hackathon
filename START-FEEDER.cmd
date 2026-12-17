@echo off
cd /d "%~dp0"
if not exist node_modules\next\dist\bin\next (
 echo Run pnpm install in this folder first.
 pause
 exit /b 1
)
node scripts\grid\start.mjs
pause
