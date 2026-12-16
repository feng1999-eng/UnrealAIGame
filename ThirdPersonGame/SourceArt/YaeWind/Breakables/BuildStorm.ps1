# Run from a PowerShell session when the editor for this project is closed.
$ErrorActionPreference='Stop'
$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$project = Join-Path $projectRoot 'ThirdPersonGame.uproject'
$engine = 'D:\UE5.9\UE_5.9\Engine'
$editor = Join-Path $engine 'Binaries\Win64\UnrealEditor-Cmd.exe'
if (-not (Test-Path -LiteralPath $project)) {throw $project}
if (Get-Process -Name UnrealEditor -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -like '*ThirdPersonGame*' }) {throw 'Close ThirdPersonGame in Unreal before building.'}
& (Join-Path $engine 'Build\BatchFiles\Build.bat') ThirdPersonGameEditor Win64 Development -WaitMutex -NoHotReloadFromIDE -MaxParallelActions=1 "-project=$project"
if ($LASTEXITCODE -ne 0) {throw 'Build failed.'}
$map = Join-Path $projectRoot 'Content\YaeWind\L_ShrineLake.umap'
$backup = Join-Path $projectRoot ('Saved\Backups\BeforeStorm_'+(Get-Date -Format yyyyMMdd_HHmmss))
[void](New-Item -Path $backup -ItemType Directory)
Copy-Item -LiteralPath $map -Destination $backup
$scriptFile=Join-Path $PSScriptRoot 'PrepareStorm.py'
& $editor $project '-run=pythonscript' "-script=$scriptFile" -nullrhi -unattended -nosplash -nosound -nop4 -NoLiveCoding -NoAssetRegistryCache -NoAutoLoadPackages -corelimit=2 -ModelContextProtocolPort=8007 "-abslog=$backup\PrepareStorm.log"
if ($LASTEXITCODE -ne 0 -or -not (Select-String -LiteralPath "$backup\PrepareStorm.log" -Pattern 'WIND map ready' -Quiet)) {throw "Map preparation failed. Backups and log in $backup"}
foreach($angle in @(0,110)){
    $log = Join-Path $backup "Storm$angle.log"
    & $editor $project /Game/YaeWind/L_ShrineLake -game -windowed -ForceRes -RenderOffscreen -unattended -nosplash -nop4 -NoLiveCoding -nosound "-abslog=$log" -StormTest "-StormYaw=$angle" -LakeCaptureStep=10 -ResX=1024 -ResY=576 -corelimit=4 -ModelContextProtocolPort=8006
    if ($LASTEXITCODE -ne 0) { throw "Test error. See $log" }
    $outputText = [IO.File]::ReadAllText($log)
    if ($outputText -notmatch 'Lake capture complete' -or $outputText -notmatch 'Lake cast complete' -or $outputText -notmatch 'Lake motion A_TP_Jump') {throw "Missing cast or jump. See $log"}
    if ($angle -eq 0 -and ($outputText -notmatch 'Storm fracture SM_SunWard' -or $outputText -notmatch 'Storm destroyed props=[1-9]')) {throw "Target was missed. See $log"}
    if ($angle -eq 110 -and $outputText -notmatch 'Storm contact actor=None distance=3800') {throw "Check flight distance. See $log"}
    Select-String -LiteralPath $log -Pattern 'Storm |Lake frames:' | ForEach-Object { $_.Line }
}
Write-Output "Storm checks passed. Logs at $backup"