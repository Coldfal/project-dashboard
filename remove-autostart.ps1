# remove-autostart.ps1
# Stops the dashboard server and removes the autostart task.

$TaskName = "ProjectDashboard"

Write-Host ""
Write-Host "Removing Project Dashboard autostart..." -ForegroundColor Yellow

# Stop if running
$task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
if ($task) {
    if ($task.State -eq "Running") {
        Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
        Write-Host "Stopped running task." -ForegroundColor Gray
    }
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Host "Autostart task removed." -ForegroundColor Green
} else {
    Write-Host "No autostart task found (already removed)." -ForegroundColor Gray
}

Write-Host ""
Read-Host "Press Enter to exit"
