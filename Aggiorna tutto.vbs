' Il Ricettario del Mondo - avvia il programma ed esegue l'aggiornamento completo
' Doppio clic per aprire il programma in una finestra dedicata (Microsoft Edge / Chrome in modalita app)
Option Explicit
Dim sh, fso, dir, page, url, prof, cands, c, args
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
page = dir & "\app\index.html"
If Not fso.FileExists(page) Then
  MsgBox "Non trovo il file app\index.html." & vbCrLf & "Tieni questo file nella cartella del programma.", 16, "Il Ricettario del Mondo"
  WScript.Quit
End If
url = "file:///" & Replace(Replace(page, "\", "/"), " ", "%20") & "#/aggiorna-tutto"
prof = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\RicettarioDelMondo"
cands = Array( _
  sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Microsoft\Edge\Application\msedge.exe", _
  sh.ExpandEnvironmentStrings("%ProgramW6432%") & "\Microsoft\Edge\Application\msedge.exe", _
  sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\Microsoft\Edge\Application\msedge.exe", _
  sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\Microsoft\Edge\Application\msedge.exe", _
  sh.ExpandEnvironmentStrings("%ProgramW6432%") & "\Google\Chrome\Application\chrome.exe", _
  sh.ExpandEnvironmentStrings("%ProgramFiles(x86)%") & "\Google\Chrome\Application\chrome.exe", _
  sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\Google\Chrome\Application\chrome.exe")
For Each c In cands
  If fso.FileExists(c) Then
    args = " --app=""" & url & """ --user-data-dir=""" & prof & """ --no-first-run --no-default-browser-check --window-size=1400,900"
    sh.Run """" & c & """" & args, 1, False
    WScript.Quit
  End If
Next
' Nessun Edge/Chrome trovato: apre con il browser predefinito
sh.Run """" & url & """", 1, False
