@echo off
title Stremio Showcase
if not exist "%~dp0setup\install.ps1" (
  echo.
  echo   Please unzip the folder first: right-click the zip, choose "Extract All",
  echo   then open Install again from the new folder.
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup\install.ps1"
echo.
pause
