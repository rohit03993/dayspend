@echo off
title 365 Tracker - Windows Desktop Activity Sync
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0track-desktop.ps1"
pause
