@echo off
rem ============================================================================
rem Starts the dashboard's server on this computer and keeps it running.
rem
rem   Double-click this file. A window opens, the server starts, and the
rem   dashboard opens in your browser at http://localhost:5180/
rem   Leave the window open (minimise it). Close it to stop the server.
rem
rem   If the server stops for any reason it is started again after 5 seconds.
rem   If it is already running, this only opens the page.
rem
rem   start-dashboard.cmd quiet     start the server without opening the browser
rem
rem   It also starts the Research Database app, which the Stocks watchlist and
rem   the Gurus tab link to, when .env names its folder (RESEARCH_DB_DIR). That
rem   app runs in a second, minimised window of its own; close that window to
rem   stop it. Nothing is started if it is already running, if .env does not
rem   name the folder, or if Python is not installed.
rem ============================================================================
setlocal
title Economic Dashboard - leave this window open
cd /d "%~dp0"
set "URL=http://localhost:5180/"

call :research

rem Already running? Just open the page.
powershell -NoProfile -Command "try { $null = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 '%URL%'; exit 0 } catch { exit 1 }"
if not errorlevel 1 goto already

where npm >nul 2>nul
if errorlevel 1 goto nonode

if exist node_modules goto opener
echo Installing packages (first run only)...
call npm install
if errorlevel 1 goto failed

:opener
rem Open the page once the server answers. Skipped with "quiet".
if /i "%~1"=="quiet" goto run
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 90; $i++) { try { $null = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%URL%'; Start-Process '%URL%'; break } catch { Start-Sleep -Seconds 1 } }"

:run
echo.
echo [%date% %time%] Starting the dashboard at %URL%
call npm run dev
echo.
echo [%date% %time%] The server stopped (code %errorlevel%). Starting it again in 5 seconds.
echo Close this window to stop it for good.
timeout /t 5 /nobreak >nul
goto run

:already
echo The dashboard is already running at %URL%
if /i not "%~1"=="quiet" start "" "%URL%"
timeout /t 4 >nul
exit /b 0

:nonode
echo Node.js was not found on this computer. Install it from https://nodejs.org and run this again.
pause
exit /b 1

:failed
echo The packages could not be installed. See the messages above.
pause
exit /b 1

rem ---------------------------------------------------------------------------
rem Starts the Research Database app (python scripts\serve.py in the folder that
rem RESEARCH_DB_DIR names) unless it already answers. Never stops the launcher.
rem ---------------------------------------------------------------------------
:research
set "RDB="
set "RURL=http://localhost:5050/app/"
if not exist ".env" exit /b 0
for /f "usebackq tokens=1,* delims==" %%a in (`findstr /b /i "RESEARCH_DB_DIR=" ".env"`) do set "RDB=%%b"
for /f "usebackq tokens=1,* delims==" %%a in (`findstr /b /i "RESEARCH_DB_URL=" ".env"`) do set "RURL=%%b"
if not defined RDB exit /b 0
set "RDB=%RDB:/=\%"
if not exist "%RDB%\scripts\serve.py" exit /b 0
powershell -NoProfile -Command "try { $null = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 '%RURL%'; exit 0 } catch { exit 1 }"
if not errorlevel 1 exit /b 0
where python >nul 2>nul
if errorlevel 1 (
  echo Python was not found, so the Research Database app was not started.
  exit /b 0
)
set "RPORT=5050"
for /f "usebackq" %%p in (`powershell -NoProfile -Command "([uri]'%RURL%').Port"`) do set "RPORT=%%p"
echo [%date% %time%] Starting the Research Database at %RURL%
start "Research Database - leave this window open" /min /d "%RDB%" python scripts\serve.py %RPORT%
exit /b 0
