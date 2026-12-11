#!/bin/zsh
set -e
cd -- "${0:A:h}"
if [[ ! -d node_modules ]]; then
  npm ci
fi
print "打开浏览器访问 http://127.0.0.1:5173/"
npm run dev -- --port 5173 --strictPort
