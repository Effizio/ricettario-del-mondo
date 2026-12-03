@echo off
title Il Ricettario del Mondo - aggiornamento del programma
rem Il Ricettario del Mondo - Autore: Davide Miocic
cd /d "%~dp0"
echo.
echo  Scarico l'ultima versione del programma da GitHub...
echo  (le tue ricette, foto e preferiti restano: sono salvati a parte)
echo.
set "DEST=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $dest=$env:DEST; $z=Join-Path $env:TEMP 'ricettario-main.zip'; $d=Join-Path $env:TEMP 'ricettario-agg'; [Net.ServicePointManager]::SecurityProtocol='Tls12'; Invoke-WebRequest 'https://github.com/Effizio/ricettario-del-mondo/archive/refs/heads/main.zip' -OutFile $z -UseBasicParsing; if(Test-Path $d){Remove-Item $d -Recurse -Force}; Expand-Archive $z $d -Force; $s=Get-ChildItem $d | Select-Object -First 1 -ExpandProperty FullName; Copy-Item (Join-Path $s 'app\*') (Join-Path $dest 'app') -Recurse -Force; Copy-Item (Join-Path $s 'strumenti\*') (Join-Path $dest 'strumenti') -Recurse -Force; foreach($f in @('Avvia Ricettario.vbs','Aggiorna tutto.vbs','CREA Ricettario.exe.bat','LEGGIMI.txt')){ $p=Join-Path $s $f; if(Test-Path $p){ Copy-Item $p $dest -Force } }"
if errorlevel 1 (
  echo.
  echo  Aggiornamento non riuscito: controlla la connessione a internet e riprova.
  pause
  exit /b 1
)
echo  Fatto. Ricreo l'eseguibile e riavvio il programma...
call "%~dp0CREA Ricettario.exe.bat"
