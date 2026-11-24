"""Build only the dedicated Atlas test Vault, preserving all earlier sources and fixtures."""
from pathlib import Path
import hashlib
import json
import shutil

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OLD = ROOT / 'tests/phase3b2-codex-vault'
VAULT = ROOT / 'tests/atlas-v1-vault'
EVIDENCE = ROOT / 'tests/atlas-v1-evidence'
ASSETS = Path('D:/小狐/学生助理工作台/Asset')
hashfile = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()

def inline(text):
    return '(function(){const module={exports:{}};const exports=module.exports;\n'+text+'\nreturn module.exports;})()'

assert not VAULT.exists(), 'Never overwrite an existing experience Vault.'
EVIDENCE.mkdir(parents=True, exist_ok=True)
frozen = {str(p.relative_to(ROOT)):hashfile(p) for folder in [ROOT/'src/manual-actions',ROOT/'src/ai-assistant',OLD] for p in folder.rglob('*') if p.is_file()}
(EVIDENCE/'frozen-before.json').write_text(json.dumps(frozen,ensure_ascii=False,indent=2),encoding='utf-8')
shutil.copytree(OLD,VAULT)
target=VAULT/'.obsidian/plugins/program-office-manual-actions'
base=(target/'main.js').read_text(encoding='utf-8')
old_scope='d:/codexwork/program-office-workbench/tests/phase3b2-codex-vault'
new_scope=str(VAULT).replace('\\','/').lower()
assert base.count(old_scope)==2, 'Scope changes must cover only manual and AI guards.'
base=base.replace(old_scope,new_scope)
cwd="'phase3b2-codex-evidence', 'runtime-cwd'"
assert base.count(cwd)==1
base=base.replace(cwd,"'atlas-v1-evidence', 'runtime-cwd'")
view=(HERE/'view.js').read_text(encoding='utf-8')
assert view.count("require('./records')")==1
view=view.replace("require('./records')",inline((HERE/'records.js').read_text(encoding='utf-8')))
bundle=base+'\nconst AtlasBase = module.exports;\nconst atlasLayer = '+inline(view)+''';
module.exports=class AtlasActions extends AtlasBase {
  async onload() { await super.onload(); if (this.running) atlasLayer.installFlowDesk(this); }
};
'''
(target/'main.js').write_text(bundle,encoding='utf-8')
(target/'styles.css').write_text((target/'styles.css').read_text(encoding='utf-8')+'\n'+(HERE/'styles.css').read_text(encoding='utf-8'),encoding='utf-8')
manifest=json.loads((target/'manifest.json').read_text(encoding='utf-8'))
manifest.update(version='0.3.1',description='Warm Aviation Atlas cockpit, isolated experience Vault only.')
(target/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
assets_target=VAULT/'Assets/Atlas';assets_target.mkdir(parents=True)
for asset in ASSETS.glob('*.png'): shutil.copy2(asset,assets_target/asset.name)
workspace=json.loads((VAULT/'.obsidian/workspace.json').read_text(encoding='utf-8'))
workspace['main']={'id':'atlas-main','type':'split','direction':'vertical','children':[{'id':'atlas-tabs','type':'tabs','children':[{'id':'atlas-leaf','type':'leaf','state':{'type':'program-office-flow-desk','state':{},'icon':'plane','title':'Flow Desk · 驾驶舱'}}]}]}
workspace['active']='atlas-leaf'
workspace.get('left',{}).update(collapsed=False,width=210)
(VAULT/'.obsidian/workspace.json').write_text(json.dumps(workspace,ensure_ascii=False,indent=2),encoding='utf-8')
profile=EVIDENCE/'runtime-profile';profile.mkdir(exist_ok=True)
(EVIDENCE/'runtime-cwd').mkdir(exist_ok=True)
(profile/'obsidian.json').write_text(json.dumps({'vaults':{'atlasv1':{'path':str(VAULT),'open':True,'ts':1795155983000}},'updateDisabled':True}),encoding='utf-8')
(EVIDENCE/'Open-Flow-Desk.cmd').write_text('@echo off\nstart "" "D:\\Obsidian\\Obsidian.exe" --user-data-dir="'+str(profile)+'"\n',encoding='utf-8')
assert all(hashfile(ROOT/path)==digest for path,digest in frozen.items())
same={p.relative_to(OLD).as_posix():hashfile(p) for p in OLD.rglob('*') if p.is_file() and p.suffix in ['.md','.base']}
assert all(hashfile(VAULT/path)==digest for path,digest in same.items())
receipt={'scope':str(VAULT),'old_files_unchanged':len(frozen),'markdown_and_bases_unchanged':len(same),'assets':{p.name:hashfile(p) for p in ASSETS.glob('*.png')},'bundle':hashfile(target/'main.js'),'source_files':[str(p.relative_to(ROOT)) for p in HERE.iterdir() if p.is_file()]}
(EVIDENCE/'build-result.json').write_text(json.dumps(receipt,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in receipt.items() if k!='assets'},ensure_ascii=True))
