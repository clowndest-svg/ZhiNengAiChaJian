param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskData = Join-Path $taskRoot 'data\remote-console'
$taskName = 'BiZhiRemoteConsole'
if ($Remove) {
    New-Item -ItemType File -Force -Path (Join-Path $taskData 'disabled') | Out-Null
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
    Write-Output 'Remote access disabled; local services are still running.'
    exit
}
if (!(Test-Path -LiteralPath (Join-Path $taskData 'config.json'))) { throw 'Remote console credentials have not been prepared.' }
$taskNode = (Get-Command node.exe -ErrorAction Stop).Source
[IO.File]::WriteAllText((Join-Path $taskData 'node-path.txt'), $taskNode)
$taskDisabled = Join-Path $taskData 'disabled'
if (Test-Path -LiteralPath $taskDisabled) { Remove-Item -LiteralPath $taskDisabled }
$taskUser = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$taskAction = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\wscript.exe" -Argument ('"' + (Join-Path $taskRoot 'start-remote-console-hidden.vbs') + '"') -WorkingDirectory $taskRoot
$taskPrincipal = New-ScheduledTaskPrincipal -UserId $taskUser -LogonType Interactive -RunLevel Limited
$taskLogon = New-ScheduledTaskTrigger -AtLogOn -User $taskUser
$taskLogon.Delay = 'PT15S'
$taskPeriodic = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Minutes 5)
$taskSettings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -DontStopOnIdleEnd
Register-ScheduledTask -TaskName $taskName -Action $taskAction -Trigger @($taskLogon,$taskPeriodic) -Principal $taskPrincipal -Settings $taskSettings -Force | Out-Null
Start-ScheduledTask -TaskName $taskName
Write-Output 'Hidden remote-console tunnel installed for logon and periodic recovery.'
