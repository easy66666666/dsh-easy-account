#!/usr/bin/env bash
# 开发机依赖就位：dsh-easy-account 里 @deepseek-ai/dsh-api-terminal-controller 必须与
# dsh 宿主加载的是同一 realpath（ESM 按 realpath 去重，同一模块实例才包得到
# 宿主正在用的 TerminalController 类）。正式装机由 pnpm store 去重天然保证同实例，
# 无需本脚本。
set -euo pipefail
HOST=${1:-/home/work/code/dsh-harness-host}
SRC="$HOST/node_modules/@deepseek-ai/dsh-api-terminal-controller"
DST="$(cd "$(dirname "$0")/.." && pwd)/node_modules/@deepseek-ai"
[ -d "$SRC" ] || { echo "宿主包不存在：$SRC"; exit 1; }
mkdir -p "$DST"
rm -rf "$DST/dsh-api-terminal-controller"
ln -s "$SRC" "$DST/dsh-api-terminal-controller"
node -e "console.log('resolve 验证 =>', require('fs').realpathSync('$DST/dsh-api-terminal-controller'))"
