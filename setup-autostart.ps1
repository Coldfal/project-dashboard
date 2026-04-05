# setup-autostart.ps1
# Builds the dashboard and registers it to start automatically at Windows login.
# Run once with: Right-click -> Run with PowerShell (or from any terminal)

$ErrorActionPreference = "Stop"
$TaskName = "ProjectDashboard"
$DashboardPath = $PSScriptRoot

Write-Host ""
Write-Host "Project Dashboard — Autostart Setup" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Build
Write-Host "Step 1/3  Building for production..." -ForegroundColor Yellow
Set-Location $DashboardPath
npm run build
if ($LASTEXITCODE -ne 0) {
    Write-Host "Build failed. Fix errors above and try again." -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}
Write-Host "Build complete." -ForegroundColor Green
Write-Host ""

# Step 2: Register Task Scheduler task
Write-Host "Step 2/3  Registering startup task..." -ForegroundColor Yellow

# Remove existing task if present
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue

$Action = New-ScheduledTaskAction `
    -Execute "powershell.exe" `
    -Argument "-WindowStyle Hidden -NonInteractive -Command `"Set-Location '$DashboardPath'; npm run start 2>&1 | Out-File '$DashboardPath\dashboard.log' -Append`"" `
    -WorkingDirectory $DashboardPath

$Trigger = New-ScheduledTaskTrigger -AtLogon -User $env:USERNAME

$Settings = New-ScheduledTaskSettingsSet `
    -ExecutionTimeLimit (New-TimeSpan -Seconds 0) `
    -RestartCount 5 `
    -RestartInterval (New-TimeSpan -Minutes 1) `
    -MultipleInstances IgnoreNew `
    -StartWhenAvailable

$Principal = New-ScheduledTaskPrincipal `
    -UserId $env:USERNAME `
    -LogonType Interactive `
    -RunLevel Limited

Register-ScheduledTask `
    -TaskName $TaskName `
    -Action $Action `
    -Trigger $Trigger `
    -Settings $Settings `
    -Principal $Principal `
    -Description "Project Dashboard — starts Next.js server at login on port 3000" `
    -Force | Out-Null

Write-Host "Task registered." -ForegroundColor Green
Write-Host ""

# Step 3: Start it now
Write-Host "Step 3/3  Starting dashboard..." -ForegroundColor Yellow
Start-ScheduledTask -TaskName $TaskName
Start-Sleep -Seconds 3

Write-Host ""
Write-Host "Done! Dashboard is running at http://localhost:3000" -ForegroundColor Green
Write-Host "It will start automatically every time you log in." -ForegroundColor Green
Write-Host ""
Write-Host "To open the dashboard:  http://localhost:3000" -ForegroundColor Cyan
Write-Host "To stop it:             Stop-ScheduledTask -TaskName ProjectDashboard" -ForegroundColor Cyan
Write-Host "To remove autostart:    Run remove-autostart.ps1" -ForegroundColor Cyan
Write-Host ""
Read-Host "Press Enter to exit"
