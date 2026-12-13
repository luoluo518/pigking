@echo off
chcp 65001 >nul
title lxf ♥ zx 情侣网站双人联机服务
cd /d "%~dp0"
echo 正在启动 lxf ♥ zx 双人浪漫空间服务...
start "" http://localhost:8080
python server.py
pause
