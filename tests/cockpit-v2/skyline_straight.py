"""Native Obsidian regression restricted to the existing isolated Vault."""
from driver import *
from PIL import Image
import hashlib, re, sys, subprocess

E=ROOT/'skyline-straight'; E.mkdir(exist_ok=True)
vault=ROOT.parent/'atlas-v1-vault'
assert Path(js('app.vault.adapter.basePath')).resolve()==vault
P='program-office-manual-actions'
view='app.workspace.getLeavesOfType("program-office-flow-desk")[0].view'
path='records/AA Cockpit v2 Test.md'

def wait():
    time.sleep(.3)
    js('(async()=>{await app.plugins.plugins["program-office-manual-actions"].whenIdle();const v=app.workspace.getLeavesOfType("program-office-flow-desk")[0]?.view;if(v&&!v.closed)v.refresh();})()')
    time.sleep(.15)
def snapshot():
    return js('''(()=>{const selectors=['.fd-nav','.fd-masthead','.fd-focus-deck','.fd-grid','.fd-lower','.fd-footer'];return Object.fromEntries(selectors.map(s=>{const e=document.querySelector(s),c=getComputedStyle(e);return [s,{html:e.innerHTML.replace(/\\d{2}:\\d{2}/g,'CLOCK'),font:c.font,color:c.color,background:c.background,padding:c.padding,columns:c.gridTemplateColumns,width:e.getBoundingClientRect().width}];}));})()''')
def shot(name,crop=False):
    options={'format':'png'}
    if crop:
        options['clip']=js('(()=>{const r=document.querySelector(".fd-skyline").getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scale:1};})()')
    (E/name).write_bytes(base64.b64decode(rpc('Page.captureScreenshot',options)['data']))
def task_button(index):
    js(f'[...document.querySelectorAll(".fd-beacon")].find(e=>e.dataset.path==={json.dumps(path)}).querySelectorAll(".fd-beacon-tools button")[{index}].click()')
def state(): return js('app.plugins.plugins["program-office-manual-actions"].cockpit.getState()')

js('app.workspace.getLeavesOfType("program-office-flow-desk-v1").forEach(l=>l.detach())')
rpc('Emulation.setDeviceMetricsOverride',{'width':1600,'height':1250,'deviceScaleFactor':1,'mobile':False})
js('app.commands.executeCommandById("program-office-manual-actions:open-flow-desk")');wait()
js('app.plugins.plugins["program-office-manual-actions"].cockpit.remove("records/AA Cockpit v2 Test.md")')
js(view+'.showAllActions=false');wait()
if '--baseline' in sys.argv:
    (E/'outside-before.json').write_text(json.dumps(snapshot(),ensure_ascii=False,indent=2),encoding='utf-8')
    shot('outside-before.png')
    print('Captured pre-build surrounding UI baseline.');sys.exit()

before={p.relative_to(vault).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in vault.rglob('*.md')}
outside=json.loads((E/'outside-before.json').read_text(encoding='utf-8'))
current=snapshot()
(E/'outside-after.json').write_text(json.dumps(current,ensure_ascii=False,indent=2),encoding='utf-8')
for pair in [outside,current]:
    # The clock's machine-readable seconds naturally advance between captures.
    pair['.fd-masthead']['html']=re.sub(r' datetime="[^"]*"','',pair['.fd-masthead']['html'])
    # Reversible completion changes filesystem mtime, while restoring exact Markdown bytes.
    pair['.fd-lower']['html']=re.sub(r'修改于 \d{2}/\d{2} CLOCK','修改于 MTIME',pair['.fd-lower']['html'])
assert current==outside,'Surrounding UI changed: '+repr([(s,k) for s in current for k in current[s] if current[s][k]!=outside[s][k]])
shot('01-empty-desktop.png');shot('01-empty-skyline.png',True)
assert js('document.querySelectorAll(".fd-time-route").length')==1
assert not js('!!document.querySelector(".fd-beacon-route")')
# The reviewed fixture already exists. Do not invent schedules or change its schema.
assert (vault/path).is_file()
assert js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Test.md")).frontmatter.status')=='todo'
js('app.workspace.getLeavesOfType("markdown").forEach(l=>l.detach())')
js('app.plugins.plugins["program-office-manual-actions"].cockpit.remove("records/AA Cockpit v2 Test.md")');wait()
js(view+'.showAllActions=true;'+view+'.refresh()')
js('(()=>{const r=[...document.querySelectorAll(".fd-priorities .fd-record")].find(e=>e.dataset.path==="records/AA Cockpit v2 Test.md");if(!r)throw Error("Fixture missing");r.querySelectorAll("button")[1].click();})()');wait()
assert path in state()['selected']
assert js('[...document.querySelectorAll(".fd-pending-beacon")].some(e=>e.dataset.path==="records/AA Cockpit v2 Test.md")')
assert not js('!![...document.querySelectorAll(".fd-timed-beacon")].find(e=>e.dataset.path==="records/AA Cockpit v2 Test.md")')
assert not js('[...document.querySelectorAll(".fd-pending-beacon")].find(e=>e.dataset.path==="records/AA Cockpit v2 Test.md").querySelector("time")?.textContent')
shot('02-added.png',True)
task_button(2);wait();assert path not in state()['selected']
js('app.plugins.plugins["program-office-manual-actions"].cockpit.select("records/AA Cockpit v2 Test.md")');wait()
task_button(1);wait();shot('03-confirm.png')
assert js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Test.md")).frontmatter.status')=='todo'
js('[...document.querySelectorAll(".modal button")].find(b=>b.innerText.includes("确认完成")).click()');time.sleep(.15)
shot('04-landing.png',True);wait()
assert js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Test.md")).frontmatter.status')=='done'
assert path in state()['history'];shot('05-completed.png',True)
assert js('(()=>{const n=document.querySelector(".fd-history-node"),p=document.querySelector(".fd-now");return parseFloat(n.style.left)<=parseFloat(p.style.left)+.01;})()')
rpc('Emulation.setEmulatedMedia',{'features':[{'name':'prefers-reduced-motion','value':'reduce'}]})
assert js('getComputedStyle(document.querySelector(".fd-history-node")).animationName')=='none'
rpc('Emulation.setEmulatedMedia',{'features':[]})
js('document.querySelector(".fd-history-node").click()');wait()
assert js('app.workspace.getMostRecentLeaf().view.file.path')==path
js('app.commands.executeCommandById("program-office-manual-actions:open-flow-desk")');wait()
js('document.querySelector(".fd-undo button").click()');wait()
assert js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Test.md")).frontmatter.status')=='todo'
assert path in state()['selected'];shot('06-undone.png',True)
js('[...document.querySelectorAll(".fd-beacon")].find(e=>e.dataset.path==="records/AA Cockpit v2 Test.md").querySelector(".fd-beacon-title").click()');wait()
assert js('document.querySelector(".fd-detail h2")?.innerText')=='AA Cockpit v2 Test'
js(view+'.closePreview()')
for width in [1600,760,500]:
    rpc('Emulation.setDeviceMetricsOverride',{'width':width,'height':1250,'deviceScaleFactor':1,'mobile':False});wait()
    assert js('(()=>{const r=document.querySelector(".fd-v2");return r.scrollWidth<=r.clientWidth+1;})()')
    assert js('(()=>{const r=document.querySelector(".fd-time-route").getBoundingClientRect();return r.height===1 && r.width>700;})()')
    shot(f'width-{width}.png')
    if width==1600:shot('skyline-running.png',True)
js('app.commands.executeCommandById("program-office-manual-actions:open-flow-desk-v1")');wait()
assert js('!!document.querySelector(".fd-v1")')
js('app.commands.executeCommandById("program-office-manual-actions:open-flow-desk")')
js('app.workspace.getLeavesOfType("program-office-flow-desk-v1").forEach(l=>l.detach())')
js('app.plugins.plugins["program-office-manual-actions"].cockpit.remove("records/AA Cockpit v2 Test.md")');wait()
after={p.relative_to(vault).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in vault.rglob('*.md')}
assert before==after,'Markdown must be byte-identical after Undo.'
protected=[]
repo=vault.parents[1]
for folder in ['src/manual-actions','src/ai-assistant']:
    protected.extend(p.relative_to(repo).as_posix() for p in (repo/folder).glob('*') if p.is_file())
protected.extend(['src/flow-desk/cockpit.js','src/flow-desk/records.js'])
subprocess.run(['git','diff','--quiet','HEAD','--',*protected],cwd=repo,check=True)
frames=[Image.open(E/n).convert('RGB') for n in ['02-added.png','04-landing.png','05-completed.png','06-undone.png']]
size=(max(f.width for f in frames),max(f.height for f in frames))
canvases=[]
for frame in frames:
    canvas=Image.new('RGB',size,frame.getpixel((0,0)));canvas.paste(frame,(0,0));canvases.append(canvas)
frames=canvases
frames[0].save(E/'interaction.gif',save_all=True,append_images=frames[1:],duration=[1600,150,1600,1600],loop=0)
(E/'result.json').write_text(json.dumps({'result':'PASS','outside_skyline_identical':True,'straight_route':True,'date_only_unscheduled':True,'add_remove':True,'confirm_before_write':True,'markdown_complete_undo':True,'history_opens_original':True,'history_behind_plane':True,'reduced_motion':True,'preview':True,'widths_no_root_overflow':[1600,760,500],'v1_rollback':True,'markdown_restored_count':len(before),'protected_business_files':len(protected)},indent=2),encoding='utf-8')
rpc('Emulation.clearDeviceMetricsOverride')
print('PASS: straight Skyline; surrounding UI identical; add/remove/confirm/complete/history/Undo; widths1600/760/500; v1; Markdown restored.')
