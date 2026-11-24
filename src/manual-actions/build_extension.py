"""Bundle the local CommonJS policy for Obsidian's single-file plugin loader. No dependencies."""
from pathlib import Path
import hashlib,json

SOURCE=Path(__file__).resolve().parent
ROOT=SOURCE.parents[1]
TARGET=ROOT/'tests/phase3b11-remediation-vault/.obsidian/plugins/program-office-manual-actions'
assert TARGET.is_dir(), 'The user-authorized extension directory must already exist.'
main=(SOURCE/'main.js').read_text(encoding='utf-8')
policy=(SOURCE/'policy.js').read_text(encoding='utf-8')
needle="const policy = require('./policy');"
assert main.count(needle)==1
bundled=main.replace(needle,"const policy = (() => { const module = {exports:{}}; const exports = module.exports;\n"+policy+"\nreturn module.exports; })();")
(TARGET/'main.js').write_text(bundled,encoding='utf-8')
for name in ('manifest.json','policy.js'):
    (TARGET/name).write_bytes((SOURCE/name).read_bytes())
result={'source_main_sha256':hashlib.sha256(main.encode()).hexdigest(),'source_policy_sha256':hashlib.sha256(policy.encode()).hexdigest(),'deployed_main_sha256':hashlib.sha256((TARGET/'main.js').read_bytes()).hexdigest(),'target':str(TARGET),'single_file_loader':True}
(ROOT/'tests/phase3b11-remediation-evidence/build-result.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
print(json.dumps(result))
