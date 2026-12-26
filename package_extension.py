"""Generate a flat unpacked-extension archive without exporting local user records."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json, re, sys
root = Path(__file__).resolve().parent
manifest = json.loads((root / 'manifest.json').read_text())
files = {'manifest.json','rpc.js','dashboard.html',manifest['action']['default_popup'],manifest['background']['service_worker']}
for item in manifest['content_scripts']:
    files.update(item['js'])
for name in list(files):
    if name.endswith('.html'):
        files.update(re.findall(r'(?:src|href)="([^"]+)"',(root / name).read_text()))
out = Path(sys.argv[1]) if len(sys.argv)>1 else Path('SSC-Study-'+manifest['version']+'.zip')
with ZipFile(out,'x',ZIP_DEFLATED) as z:
    for name in sorted(files):
        assert Path(name).name==name and name.endswith(('.json','.js','.html','.css'))
        z.write(root/name,name)
with ZipFile(out) as z:
    assert not z.testzip() and 'manifest.json' in z.namelist()
    print(out, manifest['version'],len(files),'files')
