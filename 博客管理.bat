@echo off
chcp 936 >nul
setlocal
pushd "%~dp0"

:menu
echo.
echo ========================================
echo      Leo's Blog 管理工具
echo ========================================
echo.
echo   [1] 新建文章
echo   [2] 本地预览
echo   [3] 生成静态文件
echo   [4] 部署到 GitHub
echo   [5] 清理缓存
echo   [6] 安装依赖
echo   [0] 退出
echo.
set /p choice=请输入序号: 
if "%choice%"=="1" goto newpost
if "%choice%"=="2" goto preview
if "%choice%"=="3" goto generate
if "%choice%"=="4" goto deploy
if "%choice%"=="5" goto clean
if "%choice%"=="6" goto install
if "%choice%"=="0" goto end
goto menu

:newpost
echo.
echo ===== 新建文章 =====
set /p title=请输入文章标题: 
if "%title%"=="" goto menu
call node_modules\.bin\hexo.cmd new "%title%"
echo.
echo 已创建: source\_posts\%title%.md
pause
goto menu

:preview
echo.
echo ===== 本地预览 =====
echo 正在启动服务器...
start "Hexo Server" cmd /k "chcp 936 >nul && pushd "%~dp0" && node_modules\.bin\hexo.cmd server -p 4000"
timeout /t 3 /nobreak >nul
start http://localhost:4000
echo.
echo 服务器已启动，预览: http://localhost:4000
echo 关闭新弹出的黑色窗口即可停止服务器
pause
goto menu

:generate
echo.
echo ===== 生成静态文件 =====
call node_modules\.bin\hexo.cmd clean
call node_modules\.bin\hexo.cmd generate
echo.
echo 生成完成！
pause
goto menu

:deploy
echo.
echo ===== 部署到 GitHub =====
call node_modules\.bin\hexo.cmd clean
call node_modules\.bin\hexo.cmd deploy
echo.
echo ========================================
echo  部署完成！1-2分钟后访问:
echo  https://leojie0810.github.io
echo ========================================
pause
goto menu

:clean
echo.
echo ===== 清理缓存 =====
call node_modules\.bin\hexo.cmd clean
echo.
echo 清理完成！
pause
goto menu

:install
echo.
echo ===== 安装依赖 =====
call npm install
echo.
echo 安装完成！
pause
goto menu

:end
popd
endlocal
