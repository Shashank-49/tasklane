<#
.SYNOPSIS
  Tasklane - one-command launcher for Windows.

.DESCRIPTION
  Checks for Docker, Python and Node (installing anything missing with winget),
  starts Docker Desktop, picks free ports, writes both .env files, starts
  PostgreSQL, installs dependencies, applies migrations, seeds the demo data and
  launches both servers.

  Safe to run repeatedly - every step checks before it acts.

.EXAMPLE
  .\fire-win.ps1            Start everything
  .\fire-win.ps1 stop       Stop the servers and the database
  .\fire-win.ps1 restart    Stop, then start again
  .\fire-win.ps1 reset      Wipe the database and re-seed the demo data
  .\fire-win.ps1 status     Show what is running
  .\fire-win.ps1 logs       Follow the server logs
#>

[CmdletBinding()]
param(
    [ValidateSet('start', 'stop', 'restart', 'reset', 'status', 'logs', 'help')]
    [string]$Command = 'start'
)

$ErrorActionPreference = 'Stop'

$Root   = $PSScriptRoot
$RunDir = Join-Path $Root '.tasklane'
$LogDir = Join-Path $RunDir 'logs'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

# Preferred ports. If one is taken, the next free port is used instead.
$DbPortPref  = 5433
$ApiPortPref = 8000
$WebPortPref = 3000

$TotalSteps = 8
$script:StepNo = 0

# ───────────────────────────────────────────────────────── output helpers ──
function Write-Step($Text) {
    $script:StepNo++
    Write-Host ''
    Write-Host ("[{0}/{1}] " -f $script:StepNo, $TotalSteps) -ForegroundColor Blue -NoNewline
    Write-Host $Text -ForegroundColor White
}
function Write-Ok   ($Text) { Write-Host '      ' -NoNewline; Write-Host 'OK ' -ForegroundColor Green  -NoNewline; Write-Host $Text }
function Write-Info ($Text) { Write-Host '      -  ' -NoNewline -ForegroundColor DarkGray; Write-Host $Text -ForegroundColor DarkGray }
function Write-Warn ($Text) { Write-Host '      !  ' -NoNewline -ForegroundColor Yellow;   Write-Host $Text }
function Stop-WithError($Text) {
    Write-Host ''
    Write-Host "  X  $Text" -ForegroundColor Red
    Write-Host ''
    exit 1
}

function Show-Banner {
    Write-Host ''
    Write-Host '  +------------------------------------------+' -ForegroundColor Cyan
    Write-Host '  |   Tasklane . Internal Task Dashboard     |' -ForegroundColor Cyan
    Write-Host '  +------------------------------------------+' -ForegroundColor Cyan
}

function Test-Command($Name) {
    return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

# ─────────────────────────────────────────────────────────────── ports ──
function Test-PortBusy([int]$Port) {
    # Get-NetTCPConnection is authoritative on Windows: it sees every listener
    # regardless of address family or which process owns it.
    if (Get-Command Get-NetTCPConnection -ErrorAction SilentlyContinue) {
        try {
            if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
                return $true
            }
            return $false
        } catch { }
    }

    # Fallback: try to connect. A successful connection proves something is
    # listening. Both loopback families are probed because a dev server bound to
    # [::1] is invisible over IPv4 and vice versa (Vite binds IPv6, uvicorn IPv4,
    # Docker publishes dual-stack). A bind-test is not usable here: .NET sets
    # SO_REUSEADDR, so binding can succeed on a port already in use.
    # NB: not $host - that is a read-only automatic variable in PowerShell.
    foreach ($address in @('127.0.0.1', '::1')) {
        $client = New-Object System.Net.Sockets.TcpClient
        try {
            $async = $client.BeginConnect($address, $Port, $null, $null)
            if ($async.AsyncWaitHandle.WaitOne(400) -and $client.Connected) {
                $client.EndConnect($async)
                return $true
            }
        } catch {
        } finally {
            $client.Close()
        }
    }
    return $false
}

function Get-FreePort([int]$Start) {
    $port = $Start
    while (Test-PortBusy $port) { $port++ }
    return $port
}

function Test-Url($Url) {
    try {
        Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3 | Out-Null
        return $true
    } catch {
        return $false
    }
}

# Poll a scriptblock until it returns $true.
function Wait-For([int]$TimeoutSeconds, [string]$Label, [scriptblock]$Check) {
    $waited = 0
    while ($waited -lt $TimeoutSeconds) {
        if (& $Check) { return $true }
        Start-Sleep -Seconds 1
        $waited++
        if ($waited % 5 -eq 0) { Write-Info "still waiting for $Label ... ($waited s)" }
    }
    return $false
}

# ──────────────────────────────────────────────────────── prerequisites ──
function Install-WithWinget($WingetId, $Name, $Url) {
    if (-not (Test-Command 'winget')) {
        Stop-WithError "Please install $Name first: $Url"
    }
    Write-Info "installing $Name with winget (this can take a few minutes)..."
    winget install --id $WingetId --exact --silent `
        --accept-package-agreements --accept-source-agreements 2>&1 |
        Out-File -Append (Join-Path $LogDir 'install.log')
    if ($LASTEXITCODE -ne 0) {
        Stop-WithError "Could not install $Name automatically. Install it manually: $Url"
    }
    # winget updates PATH for new processes only, so refresh it for this one.
    $env:Path = [System.Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
                [System.Environment]::GetEnvironmentVariable('Path', 'User')
}

function Confirm-Tool($CommandName, $WingetId, $Name, $Url) {
    if (Test-Command $CommandName) { Write-Ok "$Name is installed"; return }
    Write-Warn "$Name is not installed."
    Install-WithWinget $WingetId $Name $Url
    if (-not (Test-Command $CommandName)) {
        Stop-WithError "$Name was installed but is not on PATH yet. Close this window, open a new one, and run the script again."
    }
    Write-Ok "$Name installed"
}

function Confirm-DockerRunning {
    docker info 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) { Write-Ok 'Docker is running'; return }

    Write-Info 'starting Docker Desktop...'
    $exe = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (Test-Path $exe) {
        Start-Process $exe | Out-Null
    } else {
        Stop-WithError 'Docker Desktop is installed but could not be found. Start it manually, then run this script again.'
    }

    $ready = Wait-For 180 'Docker to start' {
        docker info 2>&1 | Out-Null
        $LASTEXITCODE -eq 0
    }
    if (-not $ready) {
        Stop-WithError 'Docker did not start within three minutes. Open Docker Desktop manually, wait for it to say "Running", then run this script again.'
    }
    Write-Ok 'Docker is running'
}

function Invoke-Compose {
    param([Parameter(ValueFromRemainingArguments = $true)]$Args)
    docker compose version 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) { & docker compose @Args }
    else { & docker-compose @Args }
}

# ──────────────────────────────────────────────────────────── lifecycle ──
function Get-SavedPort($Name, $Default) {
    $file = Join-Path $RunDir "$Name.port"
    if (Test-Path $file) { return [int](Get-Content $file -Raw).Trim() }
    return $Default
}

function Stop-Tree([int]$ProcessId) {
    # Kill children first: npm spawns vite, uvicorn may spawn workers.
    try {
        Get-CimInstance Win32_Process -Filter "ParentProcessId=$ProcessId" -ErrorAction SilentlyContinue |
            ForEach-Object { Stop-Tree $_.ProcessId }
    } catch { }
    try { Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue } catch { }
}

function Stop-All {
    Show-Banner
    Write-Host ''
    Write-Host 'Stopping Tasklane...' -ForegroundColor White
    Write-Host ''

    foreach ($svc in @('api', 'web')) {
        $pidFile = Join-Path $RunDir "$svc.pid"
        if (Test-Path $pidFile) {
            $procId = [int](Get-Content $pidFile -Raw).Trim()
            if (Get-Process -Id $procId -ErrorAction SilentlyContinue) {
                Stop-Tree $procId
                Write-Host '      ' -NoNewline
                Write-Host 'OK ' -ForegroundColor Green -NoNewline
                Write-Host "stopped $svc"
            }
            Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
        }
    }

    # Catch anything started outside this script.
    Get-Process -Name 'uvicorn' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -and ($_.CommandLine -match 'app\.main:app' -or $_.CommandLine -match 'vite(\.js)?\s+dev') } |
        ForEach-Object { Stop-Tree $_.ProcessId }

    if (Test-Command 'docker') {
        docker info 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) {
            Push-Location $Root
            Invoke-Compose down 2>&1 | Out-Null
            Pop-Location
            Write-Host '      ' -NoNewline
            Write-Host 'OK ' -ForegroundColor Green -NoNewline
            Write-Host 'stopped the database'
        }
    }
    Write-Host ''
    Write-Host 'All stopped.' -ForegroundColor Green
    Write-Host ''
}

function Show-Status {
    Show-Banner
    Write-Host ''
    Write-Host 'Status' -ForegroundColor White
    Write-Host ''
    $apiPort = Get-SavedPort 'api' $ApiPortPref
    $webPort = Get-SavedPort 'web' $WebPortPref

    function Show-Line($Label, $Url, $Display) {
        if (Test-Url $Url) {
            Write-Host '      * ' -ForegroundColor Green -NoNewline
            Write-Host ('{0,-10} {1}' -f $Label, $Display)
        } else {
            Write-Host '      o ' -ForegroundColor Red -NoNewline
            Write-Host ('{0,-10} ' -f $Label) -NoNewline
            Write-Host 'not running' -ForegroundColor DarkGray
        }
    }
    Show-Line 'App' "http://localhost:$webPort"        "http://localhost:$webPort"
    Show-Line 'API' "http://localhost:$apiPort/health" "http://localhost:$apiPort/docs"

    $dbUp = $false
    if (Test-Command 'docker') {
        docker info 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) {
            $dbUp = [bool](docker ps -q -f name=tasklane-db)
        }
    }
    if ($dbUp) {
        Write-Host '      * ' -ForegroundColor Green -NoNewline
        Write-Host ('{0,-10} port {1}' -f 'Database', (Get-SavedPort 'db' $DbPortPref))
    } else {
        Write-Host '      o ' -ForegroundColor Red -NoNewline
        Write-Host ('{0,-10} ' -f 'Database') -NoNewline
        Write-Host 'not running' -ForegroundColor DarkGray
    }
    Write-Host ''
}

# ──────────────────────────────────────────────────────────────── start ──
function Start-All([switch]$Reset) {
    Show-Banner
    Write-Host ''
    Write-Host '  Setting everything up. First run takes a few minutes; after that it is quick.' -ForegroundColor DarkGray

    # 1 - prerequisites
    Write-Step 'Checking the tools we need'
    Confirm-Tool 'docker' 'Docker.DockerDesktop' 'Docker'  'https://www.docker.com/products/docker-desktop/'
    Confirm-Tool 'python' 'Python.Python.3.13'   'Python'  'https://www.python.org/downloads/'
    Confirm-Tool 'node'   'OpenJS.NodeJS.LTS'    'Node.js' 'https://nodejs.org/'
    Confirm-DockerRunning

    # 2 - ports
    Write-Step 'Choosing ports'
    $dbPort = Get-FreePort $DbPortPref
    if ((Test-PortBusy $ApiPortPref) -and -not (Test-Url "http://localhost:$ApiPortPref/health")) {
        $apiPort = Get-FreePort ($ApiPortPref + 1)
    } else {
        $apiPort = $ApiPortPref
    }
    $webPort = Get-FreePort $WebPortPref

    # If the database container already exists, keep the port it is published on.
    # `docker port` can print more than one mapping (IPv4 and IPv6); take the
    # first line and read the port off the end of it.
    $existing = @(docker port tasklane-db 5432 2>$null) | Where-Object { $_ } | Select-Object -First 1
    if ($existing) { $dbPort = [int](($existing -split ':')[-1]).Trim() }

    Set-Content -Path (Join-Path $RunDir 'db.port')  -Value $dbPort  -NoNewline
    Set-Content -Path (Join-Path $RunDir 'api.port') -Value $apiPort -NoNewline
    Set-Content -Path (Join-Path $RunDir 'web.port') -Value $webPort -NoNewline
    Write-Ok "database :$dbPort   api :$apiPort   app :$webPort"
    if ($webPort -ne $WebPortPref) { Write-Warn "port $WebPortPref was busy, using $webPort instead" }

    # 3 - configuration
    Write-Step 'Writing configuration'
    $backendEnv = Join-Path $Root 'backend\.env'
    $secret = $null
    if (Test-Path $backendEnv) {
        $line = Select-String -Path $backendEnv -Pattern '^JWT_SECRET=' -ErrorAction SilentlyContinue |
                Select-Object -First 1
        if ($line) { $secret = $line.Line.Substring('JWT_SECRET='.Length) }
    }
    if (-not $secret) {
        $bytes = New-Object byte[] 36
        [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        $secret = [Convert]::ToBase64String($bytes).Replace('+', '-').Replace('/', '_').TrimEnd('=')
    }
    @(
        "DATABASE_URL=postgresql+psycopg://tasklane:tasklane@localhost:$dbPort/tasklane"
        "JWT_SECRET=$secret"
        'ACCESS_TOKEN_EXPIRE_MINUTES=1440'
        'DEBUG=true'
        "CORS_ORIGINS=http://localhost:$webPort,http://127.0.0.1:$webPort"
    ) | Set-Content -Path $backendEnv -Encoding ASCII
    "VITE_API_URL=http://localhost:$apiPort/api/v1" |
        Set-Content -Path (Join-Path $Root 'frontend\.env') -Encoding ASCII
    Write-Ok 'backend\.env and frontend\.env written'

    # 4 - database
    Write-Step 'Starting the database'
    Push-Location $Root
    $env:DB_PORT = "$dbPort"
    Invoke-Compose up -d db 2>&1 | Out-File -Append (Join-Path $LogDir 'docker.log')
    Pop-Location
    $ready = Wait-For 120 'the database' {
        docker exec tasklane-db pg_isready -U tasklane -d tasklane 2>&1 | Out-Null
        $LASTEXITCODE -eq 0
    }
    if (-not $ready) { Stop-WithError "The database did not become ready. See $LogDir\docker.log" }
    Write-Ok "PostgreSQL ready on port $dbPort"

    # 5 - backend dependencies
    Write-Step 'Installing backend dependencies'
    $venv       = Join-Path $Root 'backend\.venv'
    $venvPython = Join-Path $venv 'Scripts\python.exe'
    if (-not (Test-Path $venvPython)) {
        Write-Info 'creating the Python environment...'
        python -m venv $venv 2>&1 | Out-File -Append (Join-Path $LogDir 'install.log')
        if (-not (Test-Path $venvPython)) { Stop-WithError 'Could not create the Python virtual environment.' }
    }
    $reqFile     = Join-Path $Root 'backend\requirements.txt'
    $currentHash = (Get-FileHash $reqFile -Algorithm SHA256).Hash
    $hashFile    = Join-Path $RunDir 'req.sha'
    $savedHash   = if (Test-Path $hashFile) { (Get-Content $hashFile -Raw).Trim() } else { '' }
    if ($currentHash -ne $savedHash) {
        Write-Info 'installing Python packages (a minute or two the first time)...'
        & $venvPython -m pip install --quiet --upgrade pip 2>&1 | Out-File -Append (Join-Path $LogDir 'install.log')
        & $venvPython -m pip install --quiet -r $reqFile     2>&1 | Out-File -Append (Join-Path $LogDir 'install.log')
        if ($LASTEXITCODE -ne 0) { Stop-WithError "Installing Python packages failed. See $LogDir\install.log" }
        Set-Content -Path $hashFile -Value $currentHash -NoNewline
    }
    Write-Ok 'Python packages ready'

    # 6 - schema and demo data
    Write-Step 'Preparing the database'
    Push-Location (Join-Path $Root 'backend')
    & (Join-Path $venv 'Scripts\alembic.exe') upgrade head 2>&1 | Out-File -Append (Join-Path $LogDir 'db.log')
    if ($LASTEXITCODE -ne 0) { Pop-Location; Stop-WithError "Database migration failed. See $LogDir\db.log" }
    Write-Ok 'schema up to date'

    if ($Reset) {
        & $venvPython -m app.db.seed --reset 2>&1 | Out-File -Append (Join-Path $LogDir 'db.log')
        if ($LASTEXITCODE -ne 0) { Pop-Location; Stop-WithError "Re-seeding failed. See $LogDir\db.log" }
    } else {
        # The seed script is a no-op when data already exists.
        & $venvPython -m app.db.seed 2>&1 | Out-File -Append (Join-Path $LogDir 'db.log')
        if ($LASTEXITCODE -ne 0) { Pop-Location; Stop-WithError "Seeding failed. See $LogDir\db.log" }
    }

    # Report what is actually in the database, rather than asserting numbers.
    $summary = (& $venvPython -m app.db.report 2>$null) | Select-Object -Last 1
    Pop-Location
    if (-not $summary) { Stop-WithError "Could not read the database after seeding. See $LogDir\db.log" }
    Write-Ok "demo data ready - $summary"

    # 7 - frontend dependencies
    Write-Step 'Installing frontend dependencies'
    $nodeModules = Join-Path $Root 'frontend\node_modules'
    $pkgJson     = Join-Path $Root 'frontend\package.json'
    $needsInstall = (-not (Test-Path $nodeModules)) -or
                    ((Get-Item $pkgJson).LastWriteTime -gt (Get-Item $nodeModules).LastWriteTime)
    if ($needsInstall) {
        Write-Info 'installing npm packages (a minute or two the first time)...'
        Push-Location (Join-Path $Root 'frontend')
        & npm.cmd install --no-audit --no-fund 2>&1 | Out-File -Append (Join-Path $LogDir 'install.log')
        $npmExit = $LASTEXITCODE
        Pop-Location
        if ($npmExit -ne 0) { Stop-WithError "Installing npm packages failed. See $LogDir\install.log" }
        (Get-Item $nodeModules).LastWriteTime = Get-Date
    }
    Write-Ok 'npm packages ready'

    # 8 - servers
    Write-Step 'Starting the servers'
    $apiLog = Join-Path $LogDir 'api.log'
    $webLog = Join-Path $LogDir 'web.log'
    '' | Set-Content $apiLog; '' | Set-Content $webLog

    $api = Start-Process -FilePath (Join-Path $venv 'Scripts\uvicorn.exe') `
        -ArgumentList 'app.main:app', '--host', '127.0.0.1', '--port', "$apiPort" `
        -WorkingDirectory (Join-Path $Root 'backend') `
        -RedirectStandardOutput $apiLog -RedirectStandardError (Join-Path $LogDir 'api.err.log') `
        -NoNewWindow -PassThru
    Set-Content -Path (Join-Path $RunDir 'api.pid') -Value $api.Id -NoNewline

    $ready = Wait-For 90 'the API' { Test-Url "http://localhost:$apiPort/health" }
    if (-not $ready) {
        Get-Content $apiLog -Tail 20 -ErrorAction SilentlyContinue
        Get-Content (Join-Path $LogDir 'api.err.log') -Tail 20 -ErrorAction SilentlyContinue
        Stop-WithError "The API did not start. See $LogDir\api.log"
    }
    Write-Ok "API running on port $apiPort"

    # package.json already pins the default port; only override when it moved.
    $npmArgs = if ($webPort -eq $WebPortPref) { @('run', 'dev') } else { @('run', 'dev', '--', '--port', "$webPort") }
    $web = Start-Process -FilePath 'npm.cmd' -ArgumentList $npmArgs `
        -WorkingDirectory (Join-Path $Root 'frontend') `
        -RedirectStandardOutput $webLog -RedirectStandardError (Join-Path $LogDir 'web.err.log') `
        -NoNewWindow -PassThru
    Set-Content -Path (Join-Path $RunDir 'web.pid') -Value $web.Id -NoNewline

    $ready = Wait-For 120 'the app' { Test-Url "http://localhost:$webPort" }
    if (-not $ready) {
        Get-Content $webLog -Tail 20 -ErrorAction SilentlyContinue
        Stop-WithError "The app did not start. See $LogDir\web.log"
    }
    Write-Ok "app running on port $webPort"

    # ── ready ──
    $url = "http://localhost:$webPort"
    Write-Host ''
    Write-Host '  Tasklane is running.' -ForegroundColor Green
    Write-Host ''
    Write-Host '  Open          ' -NoNewline; Write-Host $url
    Write-Host '  Sign in       ' -NoNewline; Write-Host 'aditi@tasklane.dev'
    Write-Host '  Password      ' -NoNewline; Write-Host 'Password123!'
    Write-Host ''
    Write-Host "  API docs      http://localhost:$apiPort/docs" -ForegroundColor DarkGray
    Write-Host "  Logs          $LogDir"                        -ForegroundColor DarkGray
    Write-Host '  Reset data    .\fire-win.ps1 reset'           -ForegroundColor DarkGray
    Write-Host '  Stop          .\fire-win.ps1 stop'            -ForegroundColor DarkGray
    Write-Host ''

    Start-Process $url | Out-Null

    Write-Host '  Press Ctrl+C to stop everything.' -ForegroundColor DarkGray
    Write-Host ''
    try {
        # Stay in the foreground so Ctrl+C reaches the finally block below.
        while ($true) {
            Start-Sleep -Seconds 1
            if ($api.HasExited -or $web.HasExited) {
                Write-Warn 'A server stopped unexpectedly. Check the logs above.'
                break
            }
        }
    } finally {
        Write-Host ''
        Stop-All
    }
}

# ───────────────────────────────────────────────────────────────── main ──
switch ($Command) {
    'start'   { Start-All }
    'reset'   { Start-All -Reset }
    'stop'    { Stop-All }
    'restart' { Stop-All; Start-All }
    'status'  { Show-Status }
    'logs'    { Get-Content (Join-Path $LogDir 'api.log'), (Join-Path $LogDir 'web.log') -Wait -Tail 20 }
    'help'    {
        Show-Banner
        Write-Host ''
        Write-Host '  .\fire-win.ps1            start everything'
        Write-Host '  .\fire-win.ps1 stop       stop the servers and database'
        Write-Host '  .\fire-win.ps1 restart    stop, then start again'
        Write-Host '  .\fire-win.ps1 reset      wipe and re-seed the demo data'
        Write-Host '  .\fire-win.ps1 status     show what is running'
        Write-Host '  .\fire-win.ps1 logs       follow the server logs'
        Write-Host ''
    }
}
