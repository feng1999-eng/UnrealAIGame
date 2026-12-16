@echo off
setlocal
set "UE=D:\UE5.9\UE_5.9\Engine\Binaries\Win64\UnrealEditor.exe"
if not exist "%UE%" (
  echo Unreal Engine 5.9 not found at "%UE%".
  pause
  exit /b 1
)
start "Shrine Lake" "%UE%" "%~dp0ThirdPersonGame.uproject" /Game/YaeWind/L_ShrineLake -game -windowed -ResX=1600 -ResY=900 -nosplash -ModelContextProtocolPort=8010 "-ExecCmds=r.ScreenPercentage 135"