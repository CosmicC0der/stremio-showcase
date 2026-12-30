@echo off
title Stremio Showcase
if not exist "%~dp0setup\uninstall.ps1" (
  echo.
  echo   Please unzip the folder first: right-click the zip, choose "Extract All",
  echo   then open Uninstall again from the new folder.
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup\uninstall.ps1"
echo.
pause
