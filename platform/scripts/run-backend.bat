@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0.."
set "ROOT=%CD%"
if not exist "%ROOT%\config\application.yml" (
  echo Copy config\application.yml.example to config\application.yml and configure MySQL first.
  pause
  exit /b 1
)
call "%~dp0_read-ports.bat"
if errorlevel 1 exit /b 1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\check-service-owner.ps1" -Port %BACKEND_PORT% -Role backend
if errorlevel 2 exit /b 2
if not errorlevel 1 exit /b 0
if defined MAVEN_HOME (set "MVN=%MAVEN_HOME%\bin\mvn.cmd") else (set "MVN=mvn")
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%ROOT%\scripts\start-expert-relay.ps1"
if errorlevel 1 exit /b 1
echo Backend configuration: %ROOT%\config\application.yml
cd /d "%ROOT%\backend"
"%MVN%" -DskipTests spring-boot:run
if errorlevel 1 pause
