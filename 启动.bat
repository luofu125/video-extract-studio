@echo off
setlocal
cd /d "%~dp0"

rem 清除宿主环境残留变量，否则 electron.exe 会退化成纯 Node 运行
set ELECTRON_RUN_AS_NODE=

echo.
echo   拾帧 FrameGlean  -  开发模式（从源码启动）
echo   ========================================
echo.

if exist "bin\ffmpeg.exe" goto RUN
where ffmpeg >nul 2>nul
if errorlevel 1 goto NOFFMPEG

if not exist "node_modules\electron\dist\electron.exe" goto INSTALL
goto RUN

:INSTALL
echo   首次运行，正在准备运行环境，约需 1-2 分钟...
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
call npm install --registry=https://npmmirror.com
if errorlevel 1 goto NPMFAIL
if not exist "node_modules\electron\dist\electron.exe" call node node_modules\electron\install.js
echo   环境准备完成。
echo.
goto RUN

:RUN
start "" "node_modules\electron\dist\electron.exe" . %*
exit /b 0

:NOFFMPEG
echo   [错误] 未检测到 ffmpeg
echo.
echo   本工具依赖 ffmpeg 完成所有转码，请先安装：
echo       winget install Gyan.FFmpeg
echo   或从 https://www.gyan.dev/ffmpeg/builds/ 下载后加入 PATH
echo.
pause
exit /b 1

:NPMFAIL
echo.
echo   [错误] 依赖安装失败，请检查网络后重试
pause
exit /b 1
