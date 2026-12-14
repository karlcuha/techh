@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  where py >nul 2>nul
  if errorlevel 1 (python -m venv .venv) else (py -3 -m venv .venv)
)
if not exist ".venv\Scripts\python.exe" goto fail
call .venv\Scripts\activate.bat
python -m pip install -r backend\requirements.txt || goto fail
call npm install || goto fail
call npm run build || goto fail
echo Open http://localhost:5173
call npm run dev
:fail
pause
