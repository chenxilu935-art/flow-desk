from driver import *
from PIL import Image
import hashlib
E=ROOT/'cockpit-reference-v3';E.mkdir(exist_ok=True)
assert Path(js('app.vault.adapter.basePath')).resolve()==ROOT.parent/'atlas-v1-vault'
vault=ROOT.parent/'atlas-v1-vault'
before={p.relative_to(vault).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in vault.rglob('*.md')}
P='program-office-manual-actions'
def shot(name):
 (E/name).write_bytes(base64.b64decode(rpc('Page.captureScreenshot',{'format':'png'})['data']))
def wait():time.sleep(.4)
js('app.commands.executeCommandById("program-office-manual-actions:open-flow-desk")');wait()
assert js('!!document.querySelector(".fd-v2")')
# Create a reviewed fictional fixture via the existing business service, not a parallel writer.
path='records/AA Cockpit v2 Test.md'
js('(async()=>{const p=app.plugins.plugins["program-office-manual-actions"];if(!app.vault.getFileByPath("records/AA Cockpit v2 Test.md"))await p.createRecord("task","AA Cockpit v2 Test");})()');wait()
js('app.workspace.getLeavesOfType("markdown").forEach(l=>l.detach());app.commands.executeCommandById("program-office-manual-actions:open-flow-desk")');wait()
js('(async()=>{const f=app.vault.getFileByPath("records/AA Cockpit v2 Test.md");await app.fileManager.processFrontMatter(f,fm=>{fm.owner="self";fm.next_action="验证航标完成与撤销（虚构测试）";});})()');wait()
rpc('Emulation.setDeviceMetricsOverride',{'width':1600,'height':1200,'deviceScaleFactor':1,'mobile':False});wait()
time.sleep(1.5)
js('app.plugins.plugins["program-office-manual-actions"].cockpit.remove("records/AA Cockpit v2 Test.md")');wait()
js('app.workspace.getLeavesOfType("program-office-flow-desk")[0].view.showAllActions=true;app.workspace.getLeavesOfType("program-office-flow-desk")[0].view.refresh()')
js('(()=>{const r=[...document.querySelectorAll(".fd-priorities .fd-record")].find(e=>e.dataset.path==="records/AA Cockpit v2 Test.md"||e.innerText.includes("AA Cockpit v2 Test"));if(!r)throw Error("fixture not visible");r.querySelectorAll("button")[1].click();})()');wait()
js('(async()=>{await app.plugins.plugins["program-office-manual-actions"].whenIdle();app.workspace.getLeavesOfType("program-office-flow-desk")[0].view.refresh();})()');wait()
state=js('app.plugins.plugins["program-office-manual-actions"].cockpit.getState()');assert path in state['selected']
js('[...document.querySelectorAll(".fd-beacon")].find(e=>e.dataset.path==="records/AA Cockpit v2 Test.md").querySelector(".fd-beacon-tools button").click()');wait()
assert js('app.plugins.plugins["program-office-manual-actions"].cockpit.getState().focus')==path
assert js('!!document.querySelector(".fd-beacons").closest(".fd-horizon")')
assert js('!!document.querySelector(".fd-small-plane svg") && !document.querySelector(".fd-small-plane .lucide-plane")')
assert not js('[...document.querySelectorAll(".fd-section-heading")].some(e=>/INCOMING|MY ACTIONS|WAITING|IN FLIGHT|RECENT RECORDS/.test(e.innerText))')
shot('01-selected.png')
js('[...document.querySelectorAll(".fd-beacon")].find(e=>e.dataset.path==="records/AA Cockpit v2 Test.md").querySelectorAll(".fd-beacon-tools button")[1].click()');wait()
shot('02-confirm.png')
assert js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Test.md")).frontmatter.status')=='todo'
js('[...document.querySelectorAll(".modal button")].find(b=>b.innerText.includes("确认完成")).click()');time.sleep(.08)
shot('03a-landing.png');time.sleep(.12);shot('03b-landing.png');wait()
assert js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Test.md")).frontmatter.status')=='done'
assert path in js('app.plugins.plugins["program-office-manual-actions"].cockpit.getState().history')
shot('03-completed.png')
rpc('Emulation.setEmulatedMedia',{'features':[{'name':'prefers-reduced-motion','value':'reduce'}]})
assert js('getComputedStyle(document.querySelector(".fd-history-node")).animationName')=='none'
rpc('Emulation.setEmulatedMedia',{'features':[]})
js('document.querySelector(".fd-history-node").click()');wait()
assert js('app.workspace.getMostRecentLeaf().view.file.path')==path
js('app.commands.executeCommandById("program-office-manual-actions:open-flow-desk")');wait()
js('document.querySelector(".fd-undo button").click()');wait()
assert js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Test.md")).frontmatter.status')=='todo'
assert path in js('app.plugins.plugins["program-office-manual-actions"].cockpit.getState().selected')
shot('04-undone.png')
js('[...document.querySelectorAll(".fd-beacon")].find(e=>e.dataset.path==="records/AA Cockpit v2 Test.md").querySelector(".fd-beacon-title").click()');wait()
assert js('document.querySelector(".fd-detail h2")?.innerText')=='AA Cockpit v2 Test'
shot('detail.png')
js('app.workspace.getLeavesOfType("program-office-flow-desk")[0].view.closePreview()')
for width,name in [(760,'narrow.png'),(1600,'desktop.png')]:
 rpc('Emulation.setDeviceMetricsOverride',{'width':width,'height':1500 if width==1600 else 1200,'deviceScaleFactor':1,'mobile':False});wait()
 layout=js('(()=>{const e=document.querySelector(".fd-v2");return {client:e.clientWidth,scroll:e.scrollWidth};})()')
 assert layout['scroll']<=layout['client']+1,layout
 shot(name)
# v1 is a live rollback view in the same plugin and the same Vault.
js('app.commands.executeCommandById("program-office-manual-actions:open-flow-desk-v1")');wait()
assert js('!!document.querySelector(".fd-v1")')
js('app.commands.executeCommandById("program-office-manual-actions:open-flow-desk")')
after={p.relative_to(vault).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in vault.rglob('*.md')}
assert before==after,'All Markdown must return to its original bytes after test Undo'
frames=[Image.open(E/name).convert('RGB') for name in ['01-selected.png','02-confirm.png','03a-landing.png','03b-landing.png','03-completed.png','04-undone.png']]
frames[0].save(E/'skyline-demo.gif',save_all=True,append_images=frames[1:],duration=[1400,1400,120,160,1600,1400],loop=0)
(E/'result.json').write_text(json.dumps({'result':'PASS','native_app':'1.12.7','selection':True,'focus':True,'confirm_before_write':True,'complete_markdown':'done','undo_markdown':'todo','history_opens_original':True,'same_scene_beacons':True,'custom_airliner_svg':True,'reduced_motion':True,'detail':True,'narrow_no_overflow':True,'v1_rollback':True,'markdown_restored_byte_identical':len(before),'fixture':path},indent=2),encoding='utf-8')
print('PASS: selected, focus, confirm, Markdown done, history, Undo todo, native preview, narrow, v1 rollback')
