param(
    [ValidateSet('full', 'basic')][string]$Mode = 'full',
    [switch]$Check,
    [ValidateSet('python', 'spring')][string]$Service
)
$ErrorActionPreference = 'Stop'
$backend = Split-Path $PSScriptRoot -Parent
$pythonDir = Join-Path $backend 'python\image-pipeline'
$springDir = Join-Path $backend 'spring\api'
$python = Join-Path $pythonDir '.venv\Scripts\python.exe'
$jar = Join-Path $springDir 'target\api-0.0.1-SNAPSHOT.jar'

try {
    # Child terminals inherit configuration; secrets are never command arguments.
    if ($Service -eq 'python') {
        Set-Location -LiteralPath $pythonDir
        & $python -m uvicorn image_pipeline.api:create_app --factory --host 127.0.0.1 --port 8001 --workers 1
        exit $LASTEXITCODE
    }
    if ($Service -eq 'spring') {
        Set-Location -LiteralPath $springDir
        & java -jar $jar
        exit $LASTEXITCODE
    }

    if (-not (Test-Path -LiteralPath $python)) { throw 'Python environment missing. Follow STARTUP.md to create python\image-pipeline\.venv.' }
    & $python -c 'import uvicorn, fastapi, image_pipeline.api'
    if ($LASTEXITCODE -ne 0) { throw 'Python API dependencies are missing. Follow STARTUP.md.' }
    if ($Mode -eq 'full') {
        & $python -c 'import torch, torchvision, transformers, accelerate; assert torch.cuda.is_available(), "Full mode requires CUDA-enabled PyTorch and an available GPU"'
        if ($LASTEXITCODE -ne 0) { throw 'GPU prerequisites failed. Complete vision setup or use -Mode basic.' }
    }
    if (-not (Get-Command java -ErrorAction SilentlyContinue)) { throw 'Install JDK 21 and add its bin directory to PATH.' }
    & java -version
    $maven = Get-Command mvn.cmd -ErrorAction SilentlyContinue
    if ($maven) { $mavenPath = $maven.Source }
    else { $mavenPath = Join-Path $springDir 'mvnw.cmd' }
    foreach ($port in @(8001, 8080)) {
        $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
        try { $listener.Start() }
        catch { throw "Port $port is already in use. Stop the existing API before launching another instance." }
        finally { $listener.Stop() }
    }
    if ($Check) {
        Write-Host 'Local prerequisite checks passed. Database, model cache, Maven build, and live API readiness were not checked.'
        exit 0
    }

    if (-not $env:DB_URL) { $env:DB_URL = 'jdbc:mysql://localhost:3306/memory_palace' }
    if (-not $env:DB_USERNAME) {
        $env:DB_USERNAME = Read-Host 'MySQL username [root]'
        if (-not $env:DB_USERNAME) { $env:DB_USERNAME = 'root' }
    }
    if (-not $env:DB_PASSWORD) {
        $secret = Read-Host 'MySQL password' -AsSecureString
        $env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', $secret).Password
        Remove-Variable secret
    }
    if (-not $env:STORAGE_ROOT) { $env:STORAGE_ROOT = Join-Path $springDir 'data\images' }
    $env:SERVER_PORT = '8080'
    $env:IMAGE_ANALYSIS_PYTHON_URL = 'http://127.0.0.1:8001'
    if ($Mode -eq 'full') {
        $env:IMAGE_VISION_ENABLED = '1'
        $env:IMAGE_PEOPLE_ENABLED = '1'
        $env:IMAGE_PEOPLE_TILES = '1'
        $env:IMAGE_ANALYSIS_ENABLED = 'true'
        $env:IMAGE_ANALYSIS_INCLUDE_PEOPLE = 'true'
    } else {
        $env:IMAGE_VISION_ENABLED = '0'
        $env:IMAGE_PEOPLE_ENABLED = '0'
        $env:IMAGE_PEOPLE_TILES = '0'
        $env:IMAGE_ANALYSIS_ENABLED = 'false'
        $env:IMAGE_ANALYSIS_INCLUDE_PEOPLE = 'false'
    }
    Push-Location -LiteralPath $springDir
    try {
        & $mavenPath package
        if ($LASTEXITCODE -ne 0) { throw 'Java build failed. Check JDK 21, Maven, and dependency download access.' }
    } finally { Pop-Location }

    foreach ($api in @('python', 'spring')) {
        Start-Process powershell.exe -ArgumentList @('-NoProfile', '-NoExit', '-ExecutionPolicy', 'Bypass', '-File', ('"{0}"' -f $PSCommandPath), '-Service', $api) -WorkingDirectory $backend | Out-Null
    }
    Write-Host 'API terminals opened. Startup may take a moment; check each terminal for errors.'
    Write-Host 'Python: http://127.0.0.1:8001/health | Docs: http://127.0.0.1:8001/docs'
    Write-Host 'Spring: http://localhost:8080/api/health'
    Write-Host 'Stop each API with Ctrl+C in its terminal. See STARTUP.md for verification.'
} catch {
    Write-Host "Startup failed: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
