#!/usr/bin/env bash
# Arranca Aula Inclusiva PRO con el entorno de ESTA carpeta (spec 050): lo que cambias aqui es lo que corre.
# Uso (WSL o Linux):  ./iniciar.sh        Puerto: AULA_PORT=8000 (por defecto)
cd "$(dirname "$0")" || exit 1
if [ -x .venv/bin/python ]; then
  exec .venv/bin/python aula_inclusiva_pro.py "$@"
fi
echo "No hay .venv en esta carpeta: se usa python3 del sistema (sin respaldos locales si no estan instalados)."
exec python3 aula_inclusiva_pro.py "$@"
