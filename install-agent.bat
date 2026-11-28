@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === 小知（BiZhi）多 Agent 插件一键安装器 ===
echo 正在将 bizhi-companion 注册到 Antigravity / Claude / Codex / DeepSeek Harness...
node tools\install-agent.mjs %*
if errorlevel 1 (
  echo 安装过程中出现错误，请检查上面的输出。
  pause
  exit /b 1
)
echo 完成！重启对应 Agent 或新开会话即可使用 bizhi_* 工具与设置。
pause
