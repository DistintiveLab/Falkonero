#!/usr/bin/env bash
# Instala o plugin Zotero Saver (QML) no Falkon.
set -euo pipefail

PLUGIN_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/zoterosaver"
TARGET_DIR="${HOME}/.local/share/falkon/plugins"

mkdir -p "${TARGET_DIR}"
# Remove qualquer versão anterior (inclusive a antiga versão em Python).
rm -rf "${TARGET_DIR}/zoterosaver"
cp -r "${PLUGIN_DIR}" "${TARGET_DIR}/"

echo "Plugin instalado em ${TARGET_DIR}/zoterosaver"
echo "Ative em Falkon: Preferências → Extensões → Zotero Saver, e reinicie o Falkon."
