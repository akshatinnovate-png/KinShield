@echo off
title KinShield
cd /d "%~dp0bank"
set "PYX="
for %%V in (3.13 3.12 3.14 3.11) do if not defined PYX py -%%V -c "pass" >nul 2>&1 && set "PYX=py -%%V"
if not defined PYX python -c "import sys; sys.exit(sys.version_info < (3, 11))" >nul 2>&1 && set "PYX=python"
if not defined PYX goto nopython
%PYX% tasks.py start %*
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" if "%~1"=="" pause
exit /b %RC%

:nopython
echo KinShield needs Python 3.11 or newer.
echo Install it from https://www.python.org/downloads/ and tick "Add python.exe to PATH".
echo Then double-click this file again.
if "%~1"=="" pause
exit /b 1
