@echo off
title Il Ricettario del Mondo - creazione eseguibile
cd /d "%~dp0"
echo.
echo  Creo Ricettario.exe con il compilatore .NET incluso in Windows...
echo.
set "CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if not exist "%CSC%" set "CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe"
if not exist "%CSC%" (
  echo  Compilatore .NET non trovato su questo PC.
  echo  Puoi comunque avviare il programma con "Avvia Ricettario.vbs".
  pause
  exit /b 1
)
"%CSC%" /nologo /target:winexe /optimize+ /out:"Ricettario.exe" /win32icon:"strumenti\icona.ico" /r:System.Windows.Forms.dll "strumenti\launcher.cs"
if errorlevel 1 (
  echo  Errore durante la creazione. Usa "Avvia Ricettario.vbs".
  pause
  exit /b 1
)
echo  Fatto: Ricettario.exe creato.
echo.
echo  Creo il collegamento sul Desktop...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$w=New-Object -ComObject WScript.Shell; $s=$w.CreateShortcut([Environment]::GetFolderPath('Desktop')+'\Il Ricettario del Mondo.lnk'); $s.TargetPath='%~dp0Ricettario.exe'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='%~dp0Ricettario.exe,0'; $s.Save()"
echo  Collegamento "Il Ricettario del Mondo" creato sul Desktop.
echo.
start "" "%~dp0Ricettario.exe"
timeout /t 3 >nul
