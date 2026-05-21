@echo off
cd /d "%~dp0"

where php >nul 2>nul
if errorlevel 1 (
  echo PHP neni dostupne prikazem php.
  echo Nainstaluj PHP nebo ho pridej do PATH.
  pause
  exit /b 1
)

set "PORT=8765"
set "URL=http://127.0.0.1:%PORT%/index.html"

start "" "%URL%"
php -S 127.0.0.1:%PORT% -t "%~dp0"

echo.
echo Server se zastavil.
pause
