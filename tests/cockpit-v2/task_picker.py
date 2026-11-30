"""Exercise actual native picker clicks and persisted UI preferences; no Markdown writes."""
from driver import *
from PIL import Image
import hashlib,subprocess
E=ROOT/'task-picker';E.mkdir(exist_ok=True)
vault=ROOT.parent/'atlas-v1-vault'
assert Path(js('app.vault.adapter.basePath')).resolve()==vault
before={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in vault.rglob('*.md')}
P='app.plugins.plugins["program-office-manual-actions"]'
V='app.workspace.getLeavesOfType("program-office-flow-desk")[0].view'
state=lambda:js(P+'.cockpit.getState()')
original=state()
def settle():
    time.sleep(.25);js('(async()=>{await '+P+'.whenIdle();'+V+'.refresh();})()');time.sleep(.15)
def shot(name):
    (E/name).write_bytes(base64.b64decode(rpc('Page.captureScreenshot',{'format':'png'})['data']))
def click_entry(focus=False):
    selector='.fd-choose-focus' if focus else '.fd-route-empty'
    js('document.querySelector(".fd-v2 '+selector+'").click()');time.sleep(.2)
    assert js('!!document.querySelector(".fd-task-picker .suggestion-item")')
    assert js('(()=>{const r=document.querySelector(".fd-task-picker").getBoundingClientRect();return r.width>0&&r.height>0;})()')
def choose(path):
    js('(()=>{const e=[...document.querySelectorAll(".fd-task-picker .suggestion-item")].find(e=>e.dataset.path==='+json.dumps(path)+');if(!e)throw Error("Missing picker task");e.click();})()');settle()
def reset():
    js('(async()=>{const c='+P+'.cockpit;for(const p of c.getState().selected)await c.remove(p);await c.focus(null);})()');settle()

js('window.__pickerErrors=[];window.__pickerError=e=>window.__pickerErrors.push(String(e.message||e.reason));window.addEventListener("error",window.__pickerError);window.addEventListener("unhandledrejection",window.__pickerError)')
rpc('Emulation.setDeviceMetricsOverride',{'width':1600,'height':1200,'deviceScaleFactor':1,'mobile':False})
try:
    reset()
    paths=js(V+'.rows.filter(r=>r.fm.record_type==="personal-task"&&r.fm.owner==="self"&&r.fm.status==="todo").map(r=>r.path)')
    assert len(paths)>=6
    # Both empty entry points must open actual native task selectors.
    click_entry();shot('01-route-picker.png');js(V+'.taskPicker.close()')
    assert state()['selected']==[]
    click_entry(True);shot('02-focus-picker.png')
    assert js('document.querySelectorAll(".fd-task-picker .suggestion-item").length')==len(paths)
    choose(paths[0]);assert state()['focus']==paths[0] and state()['selected']==[paths[0]]
    assert js('!!document.querySelector(".fd-v2 .fd-focus-title")');shot('03-focus-selected.png')
    # Name still opens the original detail panel, never the picker.
    js(V+'.showAllActions=true;'+V+'.refresh()')
    js('[...document.querySelectorAll(".fd-v2 .fd-priorities .fd-record")].find(e=>e.dataset.path==='+json.dumps(paths[0])+').querySelector("button").click()');time.sleep(.2)
    assert js('document.querySelector(".fd-v2 .fd-detail").hidden') is False
    assert not js('!!document.querySelector(".fd-task-picker")');js(V+'.closePreview()')
    click_entry()
    assert js('[...document.querySelectorAll(".fd-task-picker .suggestion-item")].find(e=>e.dataset.path==='+json.dumps(paths[0])+').dataset.selected')=='true'
    assert js('[...document.querySelectorAll(".fd-task-picker .suggestion-item")].find(e=>e.dataset.path==='+json.dumps(paths[0])+').innerText.includes("已加入今日行动")')
    choose(paths[0]);assert state()['selected']==[paths[0]]
    click_entry();choose(paths[1]);assert state()['selected']==paths[:2] and state()['focus']==paths[0]
    assert js('[...document.querySelectorAll(".fd-v2 .fd-beacon")].some(e=>e.dataset.path==='+json.dumps(paths[1])+')');shot('04-route-selected.png')
    # Persist across explicit refresh and a complete plugin reload.
    js(V+'.refresh()');assert state()['selected']==paths[:2]
    js('(async()=>{await app.plugins.disablePlugin("program-office-manual-actions");await app.plugins.enablePlugin("program-office-manual-actions");app.commands.executeCommandById("program-office-manual-actions:open-flow-desk");})()');settle()
    assert state()['selected']==paths[:2] and state()['focus']==paths[0]
    # Clear only the current focus; selecting an existing task must reuse its membership.
    js(P+'.cockpit.focus(null)');settle();click_entry(True);choose(paths[1])
    assert state()['focus']==paths[1] and state()['selected']==paths[:2]
    # Fifth allowed; sixth rejected with feedback and no silent replacement.
    js('(async()=>{for(const p of '+json.dumps(paths[2:5])+')await '+P+'.cockpit.select(p);})()');settle()
    click_entry();choose(paths[5]);assert state()['selected']==paths[:5]
    assert js('[...document.querySelectorAll(".notice")].some(e=>e.innerText.includes("最多选择 5"))')
    # A stale item must still be rejected by the existing business service.
    reset();click_entry();stale=js(V+'.taskPicker.getItems()[0]')
    stale['path']='records/Does Not Exist Picker Test.md'
    js(V+'.taskPicker.onChooseItem('+json.dumps(stale,ensure_ascii=True)+')');settle()
    assert state()['selected']==[];js(V+'.taskPicker.close()')
    js(V+'.rows=[];document.querySelector(".fd-v2 .fd-choose-focus").click()');time.sleep(.2)
    assert js('document.querySelector(".fd-task-picker").innerText.includes("没有可选择的本人待办")')
    js(V+'.taskPicker.close();'+V+'.refresh()')
    assert js('window.__pickerErrors')==[]
    assert before=={str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in vault.rglob('*.md')}
    assert subprocess.run(['git','diff','--quiet','HEAD','--','src/flow-desk/styles.css','src/flow-desk/cockpit.js','src/flow-desk/records.js','src/manual-actions','src/ai-assistant'],cwd=vault.parents[1]).returncode==0
    frames=[Image.open(E/n).convert('RGB') for n in ['01-route-picker.png','02-focus-picker.png','03-focus-selected.png','04-route-selected.png']]
    frames[0].save(E/'interaction.gif',save_all=True,append_images=frames[1:],duration=1600,loop=0)
    (E/'result.json').write_text(json.dumps({'result':'PASS','both_empty_entries':True,'all_eligible_candidates':len(paths),'native_picker_visible':True,'focus_updates_immediately':True,'route_selection':True,'selected_labels_and_deduplication':True,'name_opens_details':True,'refresh_and_plugin_reload_persist':True,'existing_focus_reuses_selection':True,'sixth_rejected_with_feedback':True,'stale_path_rejected':True,'javascript_errors':0,'markdown_unchanged':len(before),'css_and_business_unchanged':True},indent=2),encoding='utf8')
    print('PASS: both entry points, native selection/focus, duplicate and limit feedback, details, refresh/reload persistence; all Markdown unchanged.')
finally:
    js(V+'.taskPicker?.close()');reset()
    js('(async()=>{const c='+P+'.cockpit;for(const p of '+json.dumps(original['selected'])+')await c.select(p);await c.focus('+json.dumps(original['focus'])+');})()')
    js(V+'.showAllActions=false;'+V+'.refresh();window.removeEventListener("error",window.__pickerError);window.removeEventListener("unhandledrejection",window.__pickerError)')
    rpc('Emulation.clearDeviceMetricsOverride')
