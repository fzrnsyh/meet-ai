@echo off
cd /d "%~dp0"
title Meet AI
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Unduh versi LTS di https://nodejs.org lalu buka file ini lagi.
  pause
  exit /b 1
)
if not exist .env (
  copy .env.example .env >nul
  echo Tempel API key setelah GEMINI_API_KEY= lalu simpan dan tutup Notepad.
  notepad .env
)
if not exist node_modules\ws (
  echo Menyiapkan aplikasi, tunggu sebentar...
  call npm install --omit=dev
  if errorlevel 1 (
    echo Gagal menyiapkan. Cek internet lalu coba lagi.
    pause
    exit /b 1
  )
)
start "" /b cmd /c "timeout /t 3 >nul & start http://localhost:3100"
node server/index.js
pause
