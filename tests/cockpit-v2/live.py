from driver import *
from PIL import Image
E=ROOT/'cockpit-v2';E.mkdir(exist_ok=True)
assert Path(js('app.vault.adapter.basePath')).resolve()==ROOT.parent/'atlas-v1-vault'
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
shot('01-selected.png')
js('[...document.querySelectorAll(".fd-beacon")].find(e=>e.dataset.path==="records/AA Cockpit v2 Test.md").querySelectorAll(".fd-beacon-tools button")[1].click()');wait()
shot('02-confirm.png')
assert js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Test.md")).frontmatter.status')=='todo'
js('[...document.querySelectorAll(".modal button")].find(b=>b.innerText.includes("确认完成")).click()');wait()
assert js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Test.md")).frontmatter.status')=='done'
assert path in js('app.plugins.plugins["program-office-manual-actions"].cockpit.getState().history')
shot('03-completed.png')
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
frames=[Image.open(E/name).convert('RGB') for name in ['01-selected.png','02-confirm.png','03-completed.png','04-undone.png']]
frames[0].save(E/'skyline-demo.gif',save_all=True,append_images=frames[1:],duration=[1600,1600,2400,1800],loop=0)
(E/'result.json').write_text(json.dumps({'result':'PASS','native_app':'1.12.7','selection':True,'focus':True,'confirm_before_write':True,'complete_markdown':'done','undo_markdown':'todo','history':True,'detail':True,'narrow_no_overflow':True,'v1_rollback':True,'fixture':path},indent=2),encoding='utf-8')
print('PASS: selected, focus, confirm, Markdown done, history, Undo todo, native preview, narrow, v1 rollback')
