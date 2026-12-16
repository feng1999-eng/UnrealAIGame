@echo off
setlocal
cd /d "%~dp0ThreeJS"
call npm ci || goto :failed
call npm ci --prefix yae-local || goto :failed
node yae-local/build.cjs || goto :failed
node yae-local/cast/build.cjs || goto :failed
node wind-fx/build.cjs || goto :failed
echo Done. Open the HTML files in ThreeJS.
exit /b 0
:failed
echo Build failed. Check Node.js, npm registry and the files in Model.
exit /b 1
