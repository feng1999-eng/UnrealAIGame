param(
    [string]$EditorPath,
    [ValidateRange(50, 100)][int]$ScreenPercentage = 70
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$project = Get-ChildItem -LiteralPath $root -Filter '*.uproject' -File | Select-Object -First 1
if (-not $project) { throw 'No .uproject next to Tools' }

if (-not $EditorPath) {
    $version = (Get-Content -LiteralPath $project.FullName -Raw | ConvertFrom-Json).EngineAssociation
    $registered = Get-ItemPropertyValue -LiteralPath "HKLM:\SOFTWARE\EpicGames\Unreal Engine\$version" -Name InstalledDirectory -ErrorAction SilentlyContinue
    foreach ($dir in @($registered, "$HOME/Epic Games/UE_$version", "$env:ProgramFiles/Epic Games/UE_$version")) {
        if (-not $dir) { continue }
        $exe = Join-Path $dir 'Engine/Binaries/Win64/UnrealEditor.exe'
        if (Test-Path -LiteralPath $exe) {
            $EditorPath = $exe
            break
        }
    }
}
if (-not $EditorPath) { throw 'Set -EditorPath to UnrealEditor.exe' }

# Scope the 8 GB GPU profile to this game window. Other levels keep their own quality settings.
$settings = @(
    't.MaxFPS 60', 'r.VSync 0', "r.ScreenPercentage $ScreenPercentage",
    'sg.ShadowQuality 2', 'sg.GlobalIlluminationQuality 2', 'sg.ReflectionQuality 2',
    'r.TranslucencyLightingVolume.Dim 24', 'r.Shadow.Virtual.ResolutionLodBiasLocal 1',
    'r.Shadow.Virtual.SMRT.RayCountLocal 2', 'r.Shadow.Virtual.SMRT.SamplesPerRayLocal 2',
    'r.MotionBlurQuality 0', 'r.Lumen.Reflections.MaxRoughnessToTrace 0.29',
    'r.Lumen.Reflections.DownsampleFactor 2', 'r.VolumetricFog.GridPixelSize 16',
    'r.VolumetricFog.GridSizeZ 64', 'r.TSR.History.ScreenPercentage 100',
    'r.TSR.History.UpdateQuality 1', 'r.TSR.History.SampleCount 12',
    'r.DynamicGlobalIlluminationMethod', 'r.ReflectionMethod', 'r.Nanite', 'r.Shadow.Virtual.Enable'
)
$arguments = @(
    ('"' + $project.FullName + '"'), '/Game/Runtime/Maps/L_LynaePlay', '-game',
    '-windowed', '-ResX=1600', '-ResY=900', '-ForceRes', '-NoSplash', '-ModelContextProtocolPort=8027',
    ('-UserDir="' + $root + '/Saved/MetroPlay"'),
    ('-AbsLog="' + $root + '/Saved/Logs/MetroPlay.log"'),
    ('-ExecCmds="' + ($settings -join ',') + '"')
)
Start-Process -FilePath $EditorPath -ArgumentList $arguments -WindowStyle Normal -PassThru
