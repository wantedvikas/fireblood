#!/bin/sh
# Compiles the fire physics to docs/fire.wasm. Needs: brew install llvm lld
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_CC="${BLOOD_CC:-/opt/homebrew/opt/llvm/bin/clang}"
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-/opt/homebrew/opt/lld/bin/wasm-ld}"
blood build fire --target wasm32-unknown-unknown --emit cdylib -o docs/fire.wasm
