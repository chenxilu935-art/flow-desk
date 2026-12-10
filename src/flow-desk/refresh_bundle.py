"""Rebuild an allowlisted isolated Vault; Flight Plan is trial-only."""
from pathlib import Path
import argparse,json,hashlib,subprocess,shutil
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--vault',choices=['atlas-v1-vault','flight-plan-trial-vault'],default='atlas-v1-vault')
args=parser.parse_args()
trial=args.vault=='flight-plan-trial-vault'
VAULT=ROOT/'tests'/args.vault
assert VAULT.resolve().parent==(ROOT/'tests').resolve() and VAULT.resolve().name==args.vault, 'Vault must remain inside the isolated tests directory.'
TARGET=VAULT/'.obsidian/plugins/program-office-manual-actions'
EVIDENCE=ROOT/'tests'/('flight-plan-evidence' if trial else 'atlas-v1-evidence')
scope=VAULT.as_posix().lower()
def inline(text):return '(function(){const module={exports:{}};const exports=module.exports;\n'+text+'\nreturn module.exports;})()'
assert TARGET.is_dir(), 'Only build into the existing isolated experience Vault.'
manual=ROOT/'src/manual-actions';ai=ROOT/'src/ai-assistant'
base=(manual/'main.js').read_text(encoding='utf-8')
base=base.replace("require('./policy')",inline((manual/'policy.js').read_text(encoding='utf-8')))
base=base.replace('d:/codexwork/program-office-workbench/tests/phase3b11-remediation-vault',scope)
assistant=(ai/'assistant.js').read_text(encoding='utf-8')
for name,path in [("require('./contract')",ai/'contract.js'),("require('./codex-client')",ai/'codex-client.js'),("require('../manual-actions/policy')",manual/'policy.js')]:
 assistant=assistant.replace(name,inline(path.read_text(encoding='utf-8')))
assistant=assistant.replace('d:/codexwork/program-office-workbench/tests/phase3b2-codex-vault',scope).replace("'phase3b2-codex-evidence', 'runtime-cwd'",repr(EVIDENCE.name)+", 'runtime-cwd'")
base+='\nconst ManualBase=module.exports;const aiLayer='+inline(assistant)+';module.exports=class extends ManualBase {async onload(){await super.onload();if(this.running)aiLayer.installAssistant(this);}};\n'
cockpit=(HERE/'cockpit.js').read_text(encoding='utf-8').replace("require('../manual-actions/policy')",inline((manual/'policy.js').read_text(encoding='utf-8')))
view=(HERE/'view.js').read_text(encoding='utf-8').replace("require('./records')",inline((HERE/'records.js').read_text(encoding='utf-8')))
view=view.replace("require('./cockpit')",inline(cockpit))
view=view.replace("require('./skyline-layout')",inline((HERE/'skyline-layout.js').read_text(encoding='utf-8')))
view=view.replace("require('./skyline-scene')",inline((HERE/'skyline-scene.js').read_text(encoding='utf-8')))
v1=subprocess.check_output(['git','show','cockpit-v1:src/flow-desk/view.js'],cwd=ROOT).decode('utf-8')
v1=v1.replace("require('./records')",inline((HERE/'records.js').read_text(encoding='utf-8'))).replace("'program-office-flow-desk'","'program-office-flow-desk-v1'").replace("id:'open-flow-desk'","id:'open-flow-desk-v1'").replace("this.contentEl.addClass('flow-desk')","this.contentEl.addClass('flow-desk','fd-v1')")
planner=''
planner_install=''
planner_css=''
if trial:
 store=(HERE/'flight-plan-store.js').read_text(encoding='utf-8').replace("require('../manual-actions/policy')",inline((manual/'policy.js').read_text(encoding='utf-8')))
 planner_view=(HERE/'flight-plan-view.js').read_text(encoding='utf-8').replace("require('./flight-plan-store')",inline(store))
 planner='\nconst flightPlanLayer='+inline(planner_view)+';\n'
 planner_install='flightPlanLayer.installFlightPlan(this);'
 planner_css='\n'+(HERE/'flight-plan.css').read_text(encoding='utf-8')
bundle=base+'\nconst AtlasBase = module.exports;\nconst atlasLayer = '+inline(view)+''';
const v1Layer='''+inline(v1)+''';
'''+planner+'''
module.exports=class AtlasActions extends AtlasBase {
 async onload() {await super.onload();if(this.running){atlasLayer.installFlowDesk(this);'''+planner_install+'''v1Layer.installFlowDesk(this);}}
};
'''
v1css=subprocess.check_output(['git','show','cockpit-v1:src/flow-desk/styles.css'],cwd=ROOT).decode('utf-8').replace('.flow-desk','.flow-desk.fd-v1')
css=(ai/'assistant.css').read_text(encoding='utf-8')+'\n'+v1css+'\n'+(HERE/'styles.css').read_text(encoding='utf-8')+planner_css
assert 'd:/codexwork/program-office-workbench/tests/phase3b11-remediation-vault' not in bundle
assert 'd:/codexwork/program-office-workbench/tests/phase3b2-codex-vault' not in bundle
(TARGET/'main.js').write_text(bundle,encoding='utf-8')
(TARGET/'styles.css').write_text(css,encoding='utf-8')
for scene in [ROOT/'design-assets/aviation-fieldnotes-v3.png',ROOT/'design-assets/aviation-skyline-alpha-v4.png']:
 if not scene.is_file():continue
 scene_target=TARGET.parents[2]/'Assets/Atlas'/scene.name
 scene_target.parent.mkdir(parents=True,exist_ok=True)
 if not scene_target.exists():shutil.copy2(scene,scene_target)
 assert scene.read_bytes()==scene_target.read_bytes(), 'Versioned scene asset differs; do not overwrite silently.'
EVIDENCE.mkdir(parents=True,exist_ok=True)
if trial:(EVIDENCE/'runtime-cwd').mkdir(exist_ok=True)
receipt=EVIDENCE/'build-result.json'
r=json.loads(receipt.read_text(encoding='utf-8')) if receipt.exists() else {}
r.update(scope=str(VAULT),bundle=hashlib.sha256((TARGET/'main.js').read_bytes()).hexdigest(),flight_plan_enabled=trial,runtime_cwd=str(EVIDENCE/'runtime-cwd'))
receipt.write_text(json.dumps(r,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'vault':args.vault,'flight_plan_enabled':trial,'receipt':str(receipt),'runtime_cwd':str(EVIDENCE/'runtime-cwd')}))
