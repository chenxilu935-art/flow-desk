"""Bundle the existing manual extension plus the read-only AI layer, for one new test Vault."""
from pathlib import Path
import hashlib
import json

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OLD = ROOT / 'src/manual-actions'
TARGET = ROOT / 'tests/phase3b2-codex-vault/.obsidian/plugins/program-office-manual-actions'
EVIDENCE = ROOT / 'tests/phase3b2-codex-evidence'
assert TARGET.is_dir(), 'Create the independent Vault copy first; never install elsewhere.'
frozen=json.loads((EVIDENCE/'frozen-before.json').read_text(encoding='utf-8'))
for path in (OLD/'main.js',OLD/'policy.js',OLD/'manifest.json'):
    assert hashlib.sha256(path.read_bytes()).hexdigest()==frozen[path.relative_to(ROOT).as_posix()], 'Frozen manual source changed'

def inline(text):
    return '(function(){const module={exports:{}};const exports=module.exports;\n' + text + '\nreturn module.exports;})()'

source = (OLD / 'main.js').read_text(encoding='utf-8')
old_scope = "const ALLOWED_VAULT = 'd:/codexwork/program-office-workbench/tests/phase3b11-remediation-vault';"
assert source.count(old_scope) == 1
source = source.replace(old_scope, "const ALLOWED_VAULT = 'd:/codexwork/program-office-workbench/tests/phase3b2-codex-vault';")
needle = "const policy = require('./policy');"
assert source.count(needle) == 1
source = source.replace(needle, 'const policy = ' + inline((OLD/'policy.js').read_text(encoding='utf-8')) + ';')
assistant = (HERE/'assistant.js').read_text(encoding='utf-8')
contract = (HERE/'contract.js').read_text(encoding='utf-8')
assert assistant.count("require('./contract')") == 1
assistant = assistant.replace("require('./contract')", inline(contract))
assert assistant.count("require('./codex-client')") == 1
assistant = assistant.replace("require('./codex-client')", inline((HERE/'codex-client.js').read_text(encoding='utf-8')))
if "require('../manual-actions/policy')" in assistant:
    assistant = assistant.replace("require('../manual-actions/policy')", inline((OLD/'policy.js').read_text(encoding='utf-8')))
bundle = source + '\nconst BaseManualActions = module.exports;\nconst aiLayer = ' + inline(assistant) + ''';
module.exports = class WorkbenchActions extends BaseManualActions {
  async onload() {
    await super.onload();
    if (this.running) aiLayer.installAssistant(this);
  }
};
'''
(TARGET/'main.js').write_text(bundle, encoding='utf-8')
manifest=json.loads((OLD/'manifest.json').read_text(encoding='utf-8'))
manifest.update(version='0.3.0', description='Manual actions and an optional independent Codex assistant, isolated test Vault only.')
(TARGET/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
(TARGET/'styles.css').write_bytes((HERE/'assistant.css').read_bytes())
result={'target':str(TARGET),'old_source_unchanged':True,'vault_scope':'tests/phase3b2-codex-vault','modules':{str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for p in [OLD/'main.js',OLD/'policy.js',HERE/'assistant.js',HERE/'contract.js',HERE/'assistant.css',HERE/'codex-client.js',TARGET/'main.js']}}
(EVIDENCE/'build-result.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
print(json.dumps(result,indent=2))
