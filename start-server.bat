@echo off
chcp 65001 >nul
cd /d "%~dp0"
title CodeBot AR - Local Server
node server.js
echo.
echo Server stopped. Press any key to close...
pause >nul
