#!/usr/bin/env python3
"""Regenera PROYECTOS_PAQUETES_GREENBORN.md.

Lee los package.json de los paquetes del monorepo greenborn_1 (fuente de versiones)
y busca sus consumidores en todo el directorio de trabajo, comparando el rango
declarado contra la versión actual. No modifica ningún package.json.

Uso: python3 scripts/regenerar_proyectos_paquetes.py
"""
import datetime
import json
import os
import re
import sys

TRABAJO = '/media/debian/Datos_EX4/Trabajo'
MONOREPO = os.path.join(TRABAJO, 'Greenborn/test_desarrollo_agentes/opencode_dev/greenborn_1')
SALIDA = os.path.join(MONOREPO, 'PROYECTOS_PAQUETES_GREENBORN.md')
EXCLUIR = ('node_modules', 'dist', 'build', '.git')
CAMPOS = ('dependencies', 'devDependencies', 'peerDependencies')


def leer_json(ruta):
    with open(ruta, encoding='utf-8') as f:
        return json.load(f)


def paquetes_monorepo():
    """nombre -> {version, ruta}. Solo paquetes con package.json en la raíz de una carpeta del monorepo."""
    res = {}
    for carpeta in sorted(os.listdir(MONOREPO)):
        ruta = os.path.join(MONOREPO, carpeta, 'package.json')
        if os.path.isfile(ruta) and carpeta not in EXCLUIR:
            pj = leer_json(ruta)
            if 'name' in pj and 'version' in pj:
                res[pj['name']] = {'version': pj['version'], 'ruta': carpeta}
    return res


def base_version(rango):
    m = re.search(r'(\d+)\.(\d+)\.(\d+)', rango)
    return tuple(int(x) for x in m.groups()) if m else None


def estado(rango, actual):
    """Actualizado si el rango declarado admite la versión actual; Desactualizado si su base es menor."""
    if rango.startswith('file:'):
        return 'Local (file:)'
    base = base_version(rango)
    act = base_version(actual)
    if base is None or act is None:
        return 'Revisar'
    if base == act:
        return 'Actualizado'
    if base > act:
        return 'Revisar (rango mayor que el monorepo)'
    # Rango con base menor: ¿la versión actual queda dentro del rango?
    if rango.startswith('^'):
        # ^1.x: mismo mayor. ^0.x: mismo menor (semver de npm).
        if base[0] == 0:
            dentro = act[0] == 0 and act[1] == base[1] and act >= base
        else:
            dentro = act[0] == base[0] and act >= base
    elif rango.startswith('~'):
        dentro = act[:2] == base[:2] and act >= base
    else:
        dentro = False
    return 'Actualizado' if dentro else 'Desactualizado'


def proyecto_de(ruta_rel):
    partes = ruta_rel.split(os.sep)
    return partes[0] if partes else ruta_rel


def alias_de(monorepo_nombres):
    """Nombre tal como se declara en un consumidor (con o sin scope) -> nombre canónico del monorepo."""
    alias = {}
    for n in monorepo_nombres:
        alias[n] = n
        alias.setdefault(n.split('/')[-1], n)
    return alias


def buscar_consumidores(monorepo_nombres):
    """Lista de (proyecto, subproyecto, paquete canónico, rango, carpeta absoluta)."""
    alias = alias_de(monorepo_nombres)
    filas = []
    externos = {}
    for raiz, dirs, archivos in os.walk(TRABAJO):
        dirs[:] = [d for d in dirs if d not in EXCLUIR and not d.startswith('.')]
        if raiz.startswith(MONOREPO):
            continue
        if 'package.json' not in archivos:
            continue
        try:
            pj = leer_json(os.path.join(raiz, 'package.json'))
        except (OSError, json.JSONDecodeError) as e:
            print(f'[aviso] no se pudo leer {raiz}/package.json: {e}', file=sys.stderr)
            continue
        ruta_rel = os.path.relpath(raiz, TRABAJO)
        for campo in CAMPOS:
            for nombre, rango in (pj.get(campo) or {}).items():
                if nombre in alias:
                    filas.append((proyecto_de(ruta_rel), ruta_rel, alias[nombre], rango, raiz))
                elif nombre.startswith('@greenborn/'):
                    externos.setdefault(nombre, []).append(ruta_rel)
    return filas, externos


def generar():
    monorepo = paquetes_monorepo()
    filas, externos = buscar_consumidores(set(monorepo))
    filas.sort(key=lambda f: (f[0], f[1], f[2]))
    hoy = datetime.date.today().isoformat()

    usados = {f[2] for f in filas}
    sin_uso = sorted(n for n in monorepo if n not in usados)
    por_paquete = {}
    for f in filas:
        por_paquete.setdefault(f[2], set()).add(f[1])

    L = []
    L.append('# Proyectos que usan los paquetes internos Greenborn')
    L.append('')
    L.append(f'> **Documento generado automáticamente** el {hoy} por `scripts/regenerar_proyectos_paquetes.py`. No versionado en git (ver `.gitignore`).')
    L.append('>')
    L.append('> **Política de actualización**: ver regla en `AGENTS.md`. Ante cualquier modificación o bump de versión de un paquete del monorepo, consultar este listado y **preguntar siempre** al usuario si desea actualizar los proyectos que lo implementan.')
    L.append('')
    L.append(f'- **Alcance del escaneo**: `{TRABAJO}` (todos los `package.json` excepto `node_modules`, `dist`, `build`, `.git` y el propio monorepo).')
    L.append(f'- **Fuente de verdad de versiones**: `package.json` de cada paquete en `greenborn_1` ({len(monorepo)} paquetes).')
    L.append('- **Estado**: `Actualizado` si el rango declarado admite la versión actual; `Desactualizado` si el rango es anterior; `Local (file:)` si se referencia por ruta local.')
    L.append('')
    L.append('## Paquetes internos y versión actual')
    L.append('')
    L.append('| Paquete | Versión actual | Carpeta en monorepo | Consumidores |')
    L.append('|---|---|---|---|')
    for nombre in sorted(monorepo):
        m = monorepo[nombre]
        L.append(f"| `{nombre}` | {m['version']} | `{m['ruta']}` | {len(por_paquete.get(nombre, ()))} |")
    L.append('')
    L.append('## Listado por proyecto, subproyecto y paquete')
    L.append('')
    L.append('| Proyecto | Subproyecto | Paquete | Declarado | Versión actual | Estado | Ruta |')
    L.append('|---|---|---|---|---|---|---|')
    for proyecto, sub, nombre, rango, raiz in filas:
        actual = monorepo[nombre]['version']
        L.append(f'| {proyecto} | {sub} | `{nombre}` | {rango} | {actual} | {estado(rango, actual)} | `{raiz}` |')
    L.append('')
    L.append('## Resumen por paquete')
    L.append('')
    L.append('| Paquete | Subproyectos consumidores |')
    L.append('|---|---|')
    for nombre in sorted(por_paquete, key=lambda n: (-len(por_paquete[n]), n)):
        L.append(f'| `{nombre}` | {len(por_paquete[nombre])} |')
    L.append('')
    L.append('## Sin consumidores detectados')
    L.append('')
    if sin_uso:
        for nombre in sin_uso:
            L.append(f'- `{nombre}`')
    else:
        L.append('- Ninguno.')
    L.append('')
    L.append('## Paquetes @greenborn externos al monorepo')
    L.append('')
    if externos:
        for nombre in sorted(externos):
            L.append(f'- `{nombre}`: usado en {", ".join(sorted(set(externos[nombre])))}')
    else:
        L.append('- Ninguno.')
    L.append('')
    L.append('## Cómo regenerar este documento')
    L.append('')
    L.append('```bash')
    L.append('python3 /media/debian/Datos_EX4/Trabajo/Greenborn/test_desarrollo_agentes/scripts/regenerar_proyectos_paquetes.py')
    L.append('```')
    L.append('')

    with open(SALIDA, 'w', encoding='utf-8') as f:
        f.write('\n'.join(L))
    print(f'Escrito {SALIDA}: {len(monorepo)} paquetes, {len(filas)} consumidores, {len(sin_uso)} sin uso.')


if __name__ == '__main__':
    generar()
