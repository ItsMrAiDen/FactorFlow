#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Download it from https://nodejs.org/ and run this file again."
  read -r -p "Press Enter to exit..."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies for the first time..."
  npm install
fi

if [ ! -f "dist/index.html" ]; then
  echo "Building FactorFlow..."
  npm run build
fi

echo "Starting FactorFlow on http://localhost:4173 ..."
(sleep 1 && open "http://localhost:4173" 2>/dev/null || xdg-open "http://localhost:4173" 2>/dev/null || true) &
npm run serve
