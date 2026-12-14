@echo off
setlocal
set "NODE_BIN=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
where node.exe >nul 2>nul && set "NODE_BIN=node.exe"
"%NODE_BIN%" "%~dp0server.mjs"
