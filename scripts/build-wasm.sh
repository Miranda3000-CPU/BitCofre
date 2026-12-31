#!/usr/bin/env bash
set -euo pipefail

if ! command -v go >/dev/null 2>&1; then
  echo "Erro: Go não está instalado neste ambiente."
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GO_DIR="$ROOT_DIR/go-engine"
OUT_DIR="$ROOT_DIR/public/wasm"

mkdir -p "$OUT_DIR"

echo "Executando testes Go do motor BitCofre..."
(cd "$GO_DIR" && go test ./...)

echo "Compilando bitcofre.wasm (GOOS=js GOARCH=wasm)..."
(cd "$GO_DIR" && GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o "$OUT_DIR/bitcofre.wasm" .)

GOROOT_PATH="$(go env GOROOT)"
if [ -f "$GOROOT_PATH/misc/wasm/wasm_exec.js" ]; then
  cp "$GOROOT_PATH/misc/wasm/wasm_exec.js" "$OUT_DIR/wasm_exec.js"
elif [ -f "$GOROOT_PATH/lib/wasm/wasm_exec.js" ]; then
  cp "$GOROOT_PATH/lib/wasm/wasm_exec.js" "$OUT_DIR/wasm_exec.js"
else
  echo "Aviso: wasm_exec.js não encontrado em GOROOT ($GOROOT_PATH)."
fi

echo "Build WASM concluído em $OUT_DIR/bitcofre.wasm"
