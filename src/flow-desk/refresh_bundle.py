"""Rebuild only the allowlisted Atlas application bundle; never touch records/config."""
from pathlib import Path
import json,hashlib
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
TARGET=ROOT/'tests/atlas-v1-vault/.obsidian/plugins/program-office-manual-actions'
OLD=ROOT/'tests/phase3b2-codex-vault/.obsidian/plugins/program-office-manual-actions'
def inline(text):return '(function(){const module={exports:{}};const exports=module.exports;\n'+text+'\nreturn module.exports;})()'
base=(OLD/'main.js').read_text(encoding='utf-8')
scope='d:/codexwork/program-office-workbench/tests/phase3b2-codex-vault'
assert base.count(scope)==2
base=base.replace(scope,'d:/codexwork/program-office-workbench/tests/atlas-v1-vault')
assert base.count("'phase3b2-codex-evidence', 'runtime-cwd'")==1
base=base.replace("'phase3b2-codex-evidence', 'runtime-cwd'","'atlas-v1-evidence', 'runtime-cwd'")
view=(HERE/'view.js').read_text(encoding='utf-8').replace("require('./records')",inline((HERE/'records.js').read_text(encoding='utf-8')))
bundle=base+'\nconst AtlasBase = module.exports;\nconst atlasLayer = '+inline(view)+''';
module.exports=class AtlasActions extends AtlasBase {
 async onload() {await super.onload();if(this.running) atlasLayer.installFlowDesk(this);}
};
'''
(TARGET/'main.js').write_text(bundle,encoding='utf-8')
(TARGET/'styles.css').write_text((OLD/'styles.css').read_text(encoding='utf-8')+'\n'+(HERE/'styles.css').read_text(encoding='utf-8'),encoding='utf-8')
receipt=ROOT/'tests/atlas-v1-evidence/build-result.json'
r=json.loads(receipt.read_text(encoding='utf-8'));r['bundle']=hashlib.sha256((TARGET/'main.js').read_bytes()).hexdigest()
receipt.write_text(json.dumps(r,ensure_ascii=False,indent=2),encoding='utf-8')
print('Atlas bundle refreshed; Markdown, Bases and configuration untouched.')
