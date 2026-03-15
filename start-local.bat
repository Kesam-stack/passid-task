@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies...
  npm install
)
echo Starting PASSID local sandbox...
start http://localhost:3000
npm run dev
