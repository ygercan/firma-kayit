@echo off
chcp 65001 >nul
title Firma Kayit Sistemi - Sunucu Kurulumu

net session >nul 2>&1
if %errorlevel% neq 0 (
  echo [HATA] Bu script Yonetici olarak calistirilmalidir!
  echo Sag tiklayip "Yonetici olarak calistir" secin.
  pause
  exit /b 1
)

echo ==============================================
echo   Firma Kayit Sistemi - Windows Servis Kurulumu
echo ==============================================
echo.
set "DEFAULT_DIR=C:\FirmaKayitVeri"
set /p "DATA_DIR=Veri klasoru [%DEFAULT_DIR%]: "
if "%DATA_DIR%"=="" set "DATA_DIR=%DEFAULT_DIR%"

set "DEFAULT_PORT=8787"
set /p "PORT=Sunucu portu [%DEFAULT_PORT%]: "
if "%PORT%"=="" set "PORT=%DEFAULT_PORT%"

echo.
echo Servis kuruluyor ve arka planda baslatiliyor...
"%~dp0firma-server-windows-x64.exe" install --data-dir "%DATA_DIR%" --port %PORT%

echo.
echo Bu pencereyi kapatabilirsiniz. Sunucu arka planda calismaya devam eder.
echo Yonetim Paneli: http://localhost:%PORT%
echo.
pause
