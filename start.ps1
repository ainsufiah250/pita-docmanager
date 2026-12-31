# Starts the whole prototype: Docker -> database -> backend -> frontend -> browser.
# Run it with:  .\start.cmd
# Safe to run again: anything that is already running is left alone.

$root = $PSScriptRoot
$site = 'http://localhost:5173'
$api  = 'http://localhost:8080/api/auth/status'

function Test-Url($url) {
    try { Invoke-WebRequest $url -UseBasicParsing -TimeoutSec 5 | Out-Null; return $true } catch { return $false }
}

function Test-Docker {
    cmd /c "docker info >nul 2>&1"
    return ($LASTEXITCODE -eq 0)
}

# Repeats a check every 2 seconds until it is true, or stops the script with a message.
function Wait-Until($check, $seconds, $message) {
    $end = (Get-Date).AddSeconds($seconds)
    while (-not (& $check)) {
        if ((Get-Date) -gt $end) { Write-Host "`nPROBLEM: $message" -ForegroundColor Red; exit 1 }
        Write-Host '.' -NoNewline
        Start-Sleep -Seconds 2
    }
    Write-Host ' ready' -ForegroundColor Green
}

Write-Host '1/4 Docker ' -NoNewline
if (-not (Test-Docker)) {
    $paths = "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe", "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
    $exe = $paths | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($exe) { Start-Process $exe }
}
Wait-Until { Test-Docker } 180 'Docker did not start. Open Docker Desktop yourself, then run this command again.'

Write-Host '2/4 Database ' -NoNewline
cmd /c "docker compose -f ""$root\backend\docker-compose.yml"" up -d >nul 2>&1"
Wait-Until { cmd /c "docker exec pita-docmanager-db pg_isready -U postgres >nul 2>&1"; $LASTEXITCODE -eq 0 } 60 'The database did not start. Look at Docker Desktop for the error.'

Write-Host '3/4 Backend ' -NoNewline
if (-not (Test-Url $api)) {
    Start-Process cmd -ArgumentList '/k title PITA backend - keep open && mvn spring-boot:run' -WorkingDirectory "$root\backend" -WindowStyle Minimized
}
Wait-Until { Test-Url $api } 180 'The backend did not start. Open the minimized black window to read the error.'

Write-Host '4/4 Frontend ' -NoNewline
if (-not (Test-Url $site)) {
    $run = 'npm run dev'
    if (-not (Test-Path "$root\frontend\node_modules")) { $run = 'npm install && npm run dev' }
    Start-Process cmd -ArgumentList "/k title PITA frontend - keep open && $run" -WorkingDirectory "$root\frontend" -WindowStyle Minimized
}
Wait-Until { Test-Url $site } 180 'The frontend did not start. Open the minimized black window to read the error.'

if (-not (Select-String -Path "$root\backend\.env" -Pattern '^GEMINI_API_KEY=\S+' -Quiet -ErrorAction SilentlyContinue)) {
    Write-Host 'Note: there is no Gemini key in backend\.env, so the AI runs in MOCK mode.' -ForegroundColor Yellow
}
Write-Host "`nYour website is running: $site" -ForegroundColor Green
Write-Host 'Keep the two black windows open (they are minimized). To stop everything: .\stop.cmd'
Start-Process $site
