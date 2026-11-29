' Runs health.ps1 without a console window (Task Scheduler "manabi-lab health").
' Calling powershell.exe directly shows a black window (with Chrome's log) even with -WindowStyle Hidden.
' Waits until it ends (True), so the task's "Running" state and the 1-hour limit still apply.
' Keep this file ASCII only: wscript reads it as ANSI, and UTF-8 Japanese breaks the lines.
Dim dir : dir = Left(WScript.ScriptFullName, InStrRev(WScript.ScriptFullName, "\"))
WScript.Quit CreateObject("WScript.Shell").Run("powershell -NoProfile -ExecutionPolicy Bypass -File """ & dir & "health.ps1""", 0, True)
