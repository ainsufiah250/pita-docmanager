@echo off
rem Stops the backend and frontend windows opened by start.cmd, then the database. Your data is kept.
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='cmd.exe'\" | Where-Object { $_.CommandLine -match 'title PITA (backend|frontend) - keep open' } | ForEach-Object { taskkill /F /T /PID $_.ProcessId | Out-Null }"
docker compose -f "%~dp0backend\docker-compose.yml" stop
echo Stopped. Your documents are still saved.
