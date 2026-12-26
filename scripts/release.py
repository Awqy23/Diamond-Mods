#!/usr/bin/env python3
"""Verify binary release JARs and regenerate the store's live catalogue."""
import argparse, hashlib, json, re, shutil, sys, zipfile
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / 'site'
DOWNLOADS = SITE / 'downloads'
CATALOG = SITE / 'catalog.json'
SEMVER = re.compile(r'(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)')
def version_key(value):
    if not isinstance(value, str) or not SEMVER.fullmatch(value):
        raise ValueError(f'Expected stable numeric version x.y.z, got {value!r}')
    return tuple(map(int, value.split('.')))
def digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''): h.update(chunk)
    return h.hexdigest()
def inspect_jar(path):
    if not path.is_file() or path.suffix.lower() != '.jar': raise ValueError(f'Not a JAR: {path}')
    if path.stat().st_size > 64 * 1024 * 1024: raise ValueError(f'JAR exceeds release limit: {path.name}')
    with zipfile.ZipFile(path) as jar:
        if sum(x.file_size for x in jar.infolist()) > 128 * 1024 * 1024: raise ValueError(f'JAR unpacked size exceeds release limit: {path.name}')
        if jar.namelist().count('fabric.mod.json') != 1: raise ValueError(f'Missing/duplicate fabric.mod.json: {path.name}')
        info = jar.getinfo('fabric.mod.json')
        if info.file_size > 65536: raise ValueError(f'Invalid metadata size: {path.name}')
        metadata = json.loads(jar.read(info))
        bad = jar.testzip()
        if bad: raise ValueError(f'Corrupt member {bad!r} in {path.name}')
    version_key(metadata['version'])
    if not isinstance(metadata.get('id'), str): raise ValueError(f'Missing Fabric mod ID: {path.name}')
    if not isinstance(metadata.get('depends', {}).get('minecraft'), str): raise ValueError(f'Missing exact Minecraft version: {path.name}')
    return metadata
def verify_asset(relative):
    if not isinstance(relative, str) or not relative.startswith('assets/') or '..' in Path(relative).parts: raise ValueError(f'Invalid asset path: {relative!r}')
    candidate = (SITE / relative).resolve()
    if not candidate.is_relative_to(SITE.resolve()) or not candidate.is_file(): raise ValueError(f'Missing published asset: {relative}')
def update_listing(m):
    if m.get('tier') not in ('free', 'paid'): raise ValueError(f'Invalid tier for {m.get("id")}')
    verify_asset(m['cover'])
    for photo in m.get('gallery', []): verify_asset(photo['src'])
    # Never publish paid binary files without an explicitly configured real commerce system.
    if m['tier']=='paid': return
    prefix, fabric_id = m.get('binaryPrefix'), m.get('fabricId')
    if not prefix or not fabric_id: raise ValueError(f'Missing binary identity: {m["id"]}')
    if not re.fullmatch(r'[A-Za-z0-9_-]+', prefix): raise ValueError('Unsafe binary prefix')
    candidates = []
    for path in DOWNLOADS.glob(prefix + '-*.jar'):
        data = inspect_jar(path)
        if data['id'] != fabric_id: raise ValueError(f'Fabric ID mismatch: {path.name}')
        if path.name != f'{prefix}-{data["version"]}.jar': raise ValueError(f'Filename/version mismatch: {path.name}')
        candidates.append((version_key(data['version']), path, data))
    if not candidates: raise ValueError(f'No release binary found for {prefix}')
    _, path, data = max(candidates, key=lambda x:x[0])
    sha = digest(path)
    if m.get('version') == data['version'] and m.get('sha256') and sha != m['sha256']:
        raise ValueError(f'Released version {data["version"]} was changed; bump version.')
    m.update(version=data['version'], minecraft=data['depends']['minecraft'], loader='Fabric',
             download=path.relative_to(SITE).as_posix(), size=path.stat().st_size, sha256=sha)
    print(f'{m["name"]}: {m["version"]} / {path.name} / {sha}')
def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--add', action='append', type=Path, default=[], help='Publish verified free JAR(s), preserving old versions')
    parser.add_argument('--check', action='store_true', help='Fail if catalogue needs an update; do not write')
    args=parser.parse_args()
    if args.check and args.add: parser.error('--check and --add cannot be combined')
    previous=json.loads(CATALOG.read_text(encoding='utf-8'))
    if previous.get('schemaVersion')!=1 or not isinstance(previous.get('mods'),list): raise ValueError('Invalid catalog format')
    listings=previous['mods']
    if len({m['id'] for m in listings}) != len(listings): raise ValueError('Duplicate listing ID')
    for source in args.add:
        data=inspect_jar(source)
        m=next((x for x in listings if x.get('fabricId')==data['id'] and x.get('tier')=='free'),None)
        if m is None: raise ValueError(f'Unknown or non-free Fabric mod {data["id"]}; add public free storefront metadata first')
        prefix=m['binaryPrefix']
        if not re.fullmatch(r'[A-Za-z0-9_-]+',prefix): raise ValueError('Unsafe binary prefix')
        DOWNLOADS.mkdir(parents=True,exist_ok=True)
        target=DOWNLOADS/f'{prefix}-{data["version"]}.jar'
        if target.exists() and digest(source)!=digest(target): raise ValueError(f'Immutable release already exists: {target.name}; bump version')
        if not target.exists(): shutil.copy2(source,target)
    updated=json.loads(json.dumps(previous))
    for m in updated['mods']: update_listing(m)
    if args.check:
        if updated!=previous: raise ValueError('Catalogue is out of date; run python3 scripts/release.py')
    elif updated!=previous:
        temp=CATALOG.with_suffix('.json.tmp')
        temp.write_text(json.dumps(updated,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
        temp.replace(CATALOG)
        print('Updated live catalogue.')
    else: print('Catalogue is up to date.')
if __name__=='__main__':
    try: main()
    except (OSError,ValueError,KeyError,TypeError,zipfile.BadZipFile) as exc: sys.exit(f'Release verification failed: {exc}')
