"""Rebuild only the allowlisted Atlas application bundle; never touch records/config."""
from pathlib import Path
import json,hashlib,subprocess,shutil
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
TARGET=ROOT/'tests/atlas-v1-vault/.obsidian/plugins/program-office-manual-actions'
OLD=ROOT/'tests/phase3b2-codex-vault/.obsidian/plugins/program-office-manual-actions'
def inline(text):return '(function(){const module={exports:{}};const exports=module.exports;\n'+text+'\nreturn module.exports;})()'
assert TARGET.is_dir(), 'Only build into the existing isolated experience Vault.'
manual=ROOT/'src/manual-actions';ai=ROOT/'src/ai-assistant'
base=(manual/'main.js').read_text(encoding='utf-8')
base=base.replace("require('./policy')",inline((manual/'policy.js').read_text(encoding='utf-8')))
base=base.replace('d:/codexwork/program-office-workbench/tests/phase3b11-remediation-vault','d:/codexwork/program-office-workbench/tests/atlas-v1-vault')
assistant=(ai/'assistant.js').read_text(encoding='utf-8')
for name,path in [("require('./contract')",ai/'contract.js'),("require('./codex-client')",ai/'codex-client.js'),("require('../manual-actions/policy')",manual/'policy.js')]:
 assistant=assistant.replace(name,inline(path.read_text(encoding='utf-8')))
assistant=assistant.replace('d:/codexwork/program-office-workbench/tests/phase3b2-codex-vault','d:/codexwork/program-office-workbench/tests/atlas-v1-vault').replace("'phase3b2-codex-evidence', 'runtime-cwd'","'atlas-v1-evidence', 'runtime-cwd'")
base+='\nconst ManualBase=module.exports;const aiLayer='+inline(assistant)+';module.exports=class extends ManualBase {async onload(){await super.onload();if(this.running)aiLayer.installAssistant(this);}};\n'
cockpit=(HERE/'cockpit.js').read_text(encoding='utf-8').replace("require('../manual-actions/policy')",inline((manual/'policy.js').read_text(encoding='utf-8')))
view=(HERE/'view.js').read_text(encoding='utf-8').replace("require('./records')",inline((HERE/'records.js').read_text(encoding='utf-8')))
view=view.replace("require('./cockpit')",inline(cockpit))
view=view.replace("require('./skyline-layout')",inline((HERE/'skyline-layout.js').read_text(encoding='utf-8')))
view=view.replace("require('./skyline-scene')",inline((HERE/'skyline-scene.js').read_text(encoding='utf-8')))
v1=subprocess.check_output(['git','show','cockpit-v1:src/flow-desk/view.js'],cwd=ROOT).decode('utf-8')
v1=v1.replace("require('./records')",inline((HERE/'records.js').read_text(encoding='utf-8'))).replace("'program-office-flow-desk'","'program-office-flow-desk-v1'").replace("id:'open-flow-desk'","id:'open-flow-desk-v1'").replace("this.contentEl.addClass('flow-desk')","this.contentEl.addClass('flow-desk','fd-v1')")
bundle=base+'\nconst AtlasBase = module.exports;\nconst atlasLayer = '+inline(view)+''';
const v1Layer='''+inline(v1)+''';
module.exports=class AtlasActions extends AtlasBase {
 async onload() {await super.onload();if(this.running){atlasLayer.installFlowDesk(this);v1Layer.installFlowDesk(this);}}
};
'''
(TARGET/'main.js').write_text(bundle,encoding='utf-8')
v1css=subprocess.check_output(['git','show','cockpit-v1:src/flow-desk/styles.css'],cwd=ROOT).decode('utf-8').replace('.flow-desk','.flow-desk.fd-v1')
(TARGET/'styles.css').write_text((ai/'assistant.css').read_text(encoding='utf-8')+'\n'+v1css+'\n'+(HERE/'styles.css').read_text(encoding='utf-8'),encoding='utf-8')
for scene in [ROOT/'design-assets/aviation-fieldnotes-v3.png',ROOT/'design-assets/aviation-skyline-alpha-v4.png']:
 if not scene.is_file():continue
 scene_target=TARGET.parents[2]/'Assets/Atlas'/scene.name
 scene_target.parent.mkdir(parents=True,exist_ok=True)
 if not scene_target.exists():shutil.copy2(scene,scene_target)
 assert scene.read_bytes()==scene_target.read_bytes(), 'Versioned scene asset differs; do not overwrite silently.'
receipt=ROOT/'tests/atlas-v1-evidence/build-result.json'
r=json.loads(receipt.read_text(encoding='utf-8'));r['bundle']=hashlib.sha256((TARGET/'main.js').read_bytes()).hexdigest()
receipt.write_text(json.dumps(r,ensure_ascii=False,indent=2),encoding='utf-8')
print('Atlas bundle refreshed; Markdown, Bases and configuration untouched.')
