@echo off
chcp 65001 >nul
title Firma Kayit Sistemi - Servis Kaldir

net session >nul 2>&1
if %errorlevel% neq 0 (
  echo [HATA] Bu script Yonetici olarak calistirilmalidir!
  echo Sag tiklayip "Yonetici olarak calistir" secin.
  pause
  exit /b 1
)

"%~dp0firma-server-windows-x64.exe" uninstall
echo.
pause
