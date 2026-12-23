@echo off
setlocal
title DeepSeek Chat Launcher

set "PROJECT=%~dp0"
cd /d "%PROJECT%"

where docker >nul 2>nul
if errorlevel 1 (
    echo [错误] 未找到 docker 命令，请先安装并打开 Docker Desktop。
    pause
    exit /b 1
)

docker info >nul 2>nul
if not errorlevel 1 goto DOCKER_READY

echo [信息] Docker 引擎未运行，正在启动 Docker Desktop ...
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" (
    start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
) else (
    echo [错误] 未找到 Docker Desktop.exe，请手动打开 Docker Desktop 后重试。
    pause
    exit /b 1
)

echo [信息] 等待 Docker 引擎就绪（最多约 2 分钟）...
set /a COUNT=0
:WAIT_DOCKER
docker info >nul 2>nul
if not errorlevel 1 goto DOCKER_READY
set /a COUNT+=1
if %COUNT% GEQ 60 (
    echo [错误] 等待 Docker 引擎超时，请手动打开 Docker Desktop 后重试。
    pause
    exit /b 1
)
timeout /t 2 >nul
goto WAIT_DOCKER

:DOCKER_READY
echo [信息] 启动容器 ...
docker compose up -d --no-build
if errorlevel 1 (
    echo.
    echo [错误] 容器启动失败。请把下面的信息发给 Marvis：
    docker compose ps
    docker compose logs --tail 30 backend
    pause
    exit /b 1
)

echo [信息] 等待服务就绪 ...
set /a COUNT=0
:WAIT_API
powershell -NoProfile -Command "try{(Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8080/api/health' -TimeoutSec 3).StatusCode}catch{exit 1}" >nul 2>nul
if not errorlevel 1 goto READY
set /a COUNT+=1
if %COUNT% GEQ 30 (
    echo [警告] 等待 60 秒仍未就绪，仍尝试打开页面。
    goto READY
)
timeout /t 2 >nul
goto WAIT_API

:READY
docker compose ps
echo.
echo [完成] 服务已就绪，正在打开 http://localhost:8080
start "" "http://localhost:8080"
timeout /t 5 >nul
exit /b 0
