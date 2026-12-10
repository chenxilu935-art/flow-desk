"""Native Flight Plan trial regression. Explicitly run only with isolated CDP 9340.

Creates/reuses four visibly fictional notes, leaves them for trial use, and never
touches any other Markdown. No import of the older cockpit CDP driver.
"""
from pathlib import Path
import base64
import hashlib
import json
import re
import time

import requests
import websocket
from PIL import Image

REPO = Path(__file__).resolve().parents[2]
VAULT = REPO / 'tests' / 'flight-plan-trial-vault'
EVIDENCE = REPO / 'tests' / 'flight-plan-evidence'
PLUGIN_ID = 'program-office-manual-actions'
P = 'app.plugins.plugins[' + json.dumps(PLUGIN_ID) + ']'
V = 'app.workspace.getLeavesOfType("program-office-flight-plan")[0].view'
MARKER = 'FICTIONAL — Flight Plan native trial fixture; not real office work'
NAMES = ['FP Trial 01 拖动演示', 'FP Trial 02 可选时间', 'FP Trial 03 跨周演示', 'FP Trial 04 冲突演示']
PATHS = ['records/' + name + '.md' for name in NAMES]
DUE = '2099-12-31'
MIME = 'application/x-flow-desk-task'
q = lambda value: json.dumps(value, ensure_ascii=True)


class Driver:
    def __init__(self):
        pages = requests.get('http://127.0.0.1:9340/json/list', timeout=5).json()
        page = next(p for p in pages if p['type'] == 'page' and p['url'].startswith('app://obsidian.md'))
        self.ws = websocket.create_connection(page['webSocketDebuggerUrl'], timeout=45, suppress_origin=True)
        self.seq = 0

    def rpc(self, method, params=None):
        self.seq += 1
        self.ws.send(json.dumps({'id': self.seq, 'method': method, 'params': params or {}}))
        while True:
            result = json.loads(self.ws.recv())
            if result.get('id') == self.seq:
                if 'error' in result:
                    raise RuntimeError(result['error'])
                return result.get('result', {})

    def js(self, expression):
        result = self.rpc('Runtime.evaluate', {'expression': expression, 'returnByValue': True,
                                              'awaitPromise': True, 'userGesture': True})
        if result.get('exceptionDetails'):
            raise RuntimeError(result)
        return result.get('result', {}).get('value')


def hashes(paths, root):
    return {str(p.relative_to(root)): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}


def main():
    d = Driver()
    js, rpc = d.js, d.rpc
    actual = js('app.vault.adapter.basePath').replace('\\', '/').rstrip('/').lower()
    assert actual == str(VAULT).replace('\\', '/').lower(), 'Wrong Vault: no fixtures or writes allowed'
    assert js('!!' + P + '.flightPlan'), 'Load the Flight Plan trial bundle before running'
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    # Existing fixtures may be reused only after checking their explicit marker.
    for path in PATHS:
        if (VAULT / path).exists():
            assert js('(()=>{const f=app.vault.getFileByPath(' + q(path) + '),m=app.metadataCache.getFileCache(f)?.frontmatter;return m?.record_type==="personal-task"&&Array.isArray(m.source)&&m.source.includes(' + q(MARKER) + ');})()'), 'Unmarked existing fixture: ' + path
    original = hashes((p for p in VAULT.rglob('*.md') if p.relative_to(VAULT).as_posix() not in PATHS), VAULT)
    source_paths = list((REPO / 'src/manual-actions').glob('*')) + list((REPO / 'src/ai-assistant').glob('*'))
    source_paths += [REPO / 'src/flow-desk/cockpit.js', REPO / 'src/flow-desk/records.js']
    business_before = hashes((p for p in source_paths if p.is_file()), REPO)
    (EVIDENCE / 'before.json').write_text(json.dumps({'vault': actual, 'original_markdown': original,
                                                     'business_sources': business_before}, indent=2), encoding='utf8')
    js('window.__fpTrialErrors=[];window.__fpTrialError=e=>window.__fpTrialErrors.push(String(e.message||e.reason));window.addEventListener("error",window.__fpTrialError);window.addEventListener("unhandledrejection",window.__fpTrialError)')

    def until(expression, timeout=10):
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            value = js(expression)
            if value:
                return value
            time.sleep(.1)
        raise AssertionError('Timed out: ' + expression)

    def settle():
        js('(async()=>{await ' + P + '.whenIdle();await ' + V + '.refresh();})()')
        time.sleep(.25)

    def open_plan():
        js('app.commands.executeCommandById(' + q(PLUGIN_ID + ':open-flight-plan') + ')')
        until('!!app.workspace.getLeavesOfType("program-office-flight-plan")[0]?.view.board')
        settle()

    def native_patch(path, patch, clear=False):
        assert path in PATHS
        js('(async()=>{const f=app.vault.getFileByPath(' + q(path) + ');await app.fileManager.processFrontMatter(f,m=>{if(m.record_type!=="personal-task"||!Array.isArray(m.source)||!m.source.includes(' + q(MARKER) + '))throw Error("Fixture guard");Object.assign(m,' + q(patch) + ');' + ('delete m.planned_date;delete m.planned_time;' if clear else '') + '});})()')
        time.sleep(.2)

    def fm(path):
        return js('JSON.parse(JSON.stringify(app.metadataCache.getFileCache(app.vault.getFileByPath(' + q(path) + '))?.frontmatter||{}))')

    def plan(path, date=None, clock=None):
        expected = {'date': date, 'time': clock}
        until('(()=>{const m=app.metadataCache.getFileCache(app.vault.getFileByPath(' + q(path) + '))?.frontmatter;return m&&(m.planned_date??null)===' + q(date) + '&&(m.planned_time||null)===' + q(clock) + ';})()')
        return expected

    def click(selector):
        js('(()=>{const e=document.querySelector(' + q(selector) + ');if(!e)throw Error("Missing selector: "+' + q(selector) + ');e.click();})()')
        time.sleep(.15)

    def button(modal, text):
        js('(()=>{const b=[...document.querySelectorAll(' + q(modal + ' button') + ')].find(b=>b.textContent.trim()===' + q(text) + ');if(!b)throw Error("Missing button "+' + q(text) + ');b.click();})()')
        time.sleep(.15)

    def task_selector(path, suffix=''):
        # JSON strings are also valid quoted CSS attribute values.
        return '.fd-flight-plan .fp-task[data-path=' + json.dumps(path, ensure_ascii=False) + ']' + suffix

    def body(path):
        return re.sub(rb'^(?:\xef\xbb\xbf)?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)', b'', (VAULT / path).read_bytes(), count=1)

    def drag(path, date):
        target = '.fp-day[data-date=' + q(date) + ']' if date else '.fp-pool'
        payload = js('(()=>{const s=document.querySelector(' + q(task_selector(path)) + '),t=document.querySelector(' + q('.fd-flight-plan ' + target) + ');if(!s||!t)throw Error("Missing drag target");const dt=new DataTransfer();s.dispatchEvent(new DragEvent("dragstart",{bubbles:true,cancelable:true,dataTransfer:dt}));const data=dt.getData(' + q(MIME) + ');if(!data)throw Error("Missing task MIME");t.dispatchEvent(new DragEvent("dragover",{bubbles:true,cancelable:true,dataTransfer:dt}));t.dispatchEvent(new DragEvent("drop",{bubbles:true,cancelable:true,dataTransfer:dt}));s.dispatchEvent(new DragEvent("dragend",{bubbles:true,dataTransfer:dt}));return JSON.parse(data);})()')
        assert payload['path'] == path
        until('!!document.querySelector(".fp-confirm-modal")')
        return payload

    native_drag_receipts = []

    def native_drag(path, date):
        """Use trusted browser mouse input, not constructed DragEvents/DataTransfer."""
        target = '.fd-flight-plan .fp-day[data-date=' + q(date) + ']' if date else '.fd-flight-plan .fp-pool'
        source = task_selector(path)
        js('(()=>{const s=document.querySelector(' + q(source) + '),t=document.querySelector(' + q(target) + ');if(!s||!t)throw Error("Missing native drag target");s.scrollIntoView({block:"nearest",inline:"nearest"});t.scrollIntoView({block:"nearest",inline:"nearest"});window.__fpNativeDragEvents=[];window.__fpNativeDragCapture=e=>{if(!e.target.closest?.(".fd-flight-plan"))return;const row={type:e.type,trusted:e.isTrusted};if(e.type==="drop")row.data=e.dataTransfer?.getData(' + q(MIME) + ');window.__fpNativeDragEvents.push(row)};for(const k of ["dragstart","dragover","drop","dragend"])document.addEventListener(k,window.__fpNativeDragCapture,true);})()')
        time.sleep(.2)
        points = js('(()=>{const s=document.querySelector(' + q(source) + ').getBoundingClientRect(),t=document.querySelector(' + q(target) + ').getBoundingClientRect();const p={sx:s.left+Math.min(12,s.width/3),sy:s.bottom-5,tx:t.left+t.width/2,ty:t.top+Math.min(80,t.height/2)};if([p.sx,p.tx].some(x=>x<0||x>=innerWidth)||[p.sy,p.ty].some(y=>y<0||y>=innerHeight))throw Error("Native drag endpoints outside viewport");return p;})()')
        released = False
        try:
            rpc('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': points['sx'], 'y': points['sy'], 'buttons': 0})
            rpc('Input.dispatchMouseEvent', {'type': 'mousePressed', 'x': points['sx'], 'y': points['sy'], 'button': 'left', 'buttons': 1, 'clickCount': 1})
            time.sleep(.12)
            for step in range(1, 19):
                fraction = step / 18
                rpc('Input.dispatchMouseEvent', {'type': 'mouseMoved', 'x': points['sx'] + (points['tx'] - points['sx']) * fraction,
                                                'y': points['sy'] + (points['ty'] - points['sy']) * fraction, 'button': 'left', 'buttons': 1})
                time.sleep(.035)
            time.sleep(.15)
            rpc('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': points['tx'], 'y': points['ty'], 'button': 'left', 'buttons': 0, 'clickCount': 1})
            released = True
            until('!!document.querySelector(".fp-confirm-modal")')
            events = js('window.__fpNativeDragEvents')
            assert any(e['type'] == 'dragstart' and e['trusted'] for e in events), events
            drops = [e for e in events if e['type'] == 'drop' and e['trusted']]
            assert drops and json.loads(drops[-1]['data'])['path'] == path, events
            native_drag_receipts.append({'path': path, 'target_date': date, 'input': 'CDP mousePressed / 18 mouseMoved / mouseReleased', 'events': events})
        finally:
            # Release the pointer on failure too; never fall back to synthetic drag.
            if not released:
                rpc('Input.dispatchMouseEvent', {'type': 'mouseReleased', 'x': points['tx'], 'y': points['ty'], 'button': 'left', 'buttons': 0, 'clickCount': 1})
            js('for(const k of ["dragstart","dragover","drop","dragend"])document.removeEventListener(k,window.__fpNativeDragCapture,true)')

    def confirm(cancel_schedule=False):
        button('.fp-confirm-modal', '确认取消排程' if cancel_schedule else '确认安排')
        until('!document.querySelector(".fp-confirm-modal")')
        settle()

    def edit(path, date, clock):
        click(task_selector(path, ' .fp-task-plan'))
        until('!!document.querySelector(".fp-editor-modal .fp-date-input")')
        js('(()=>{for(const [s,v]of [[".fp-date-input",' + q(date) + '],[".fp-time-input",' + q(clock) + ']]){const e=document.querySelector(".fp-editor-modal "+s);e.value=v;e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));}})()')
        button('.fp-editor-modal', '预览安排')
        until('!!document.querySelector(".fp-confirm-modal")')

    def shot(name, width=1600):
        # Let native notices expire; do not hide messages or errors with test CSS.
        until('![...document.querySelectorAll(".notice")].some(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=="none"&&Number(s.opacity)>0})', timeout=22)
        rpc('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 1100, 'deviceScaleFactor': 1, 'mobile': False})
        time.sleep(.25)
        out = EVIDENCE / name
        out.write_bytes(base64.b64decode(rpc('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': True})['data']))
        return out

    frames = []
    try:
        # Find existing legal relation targets; their records and pointers remain untouched.
        relations = js('(()=>{const all=app.vault.getMarkdownFiles().map(f=>({path:f.path,fm:app.metadataCache.getFileCache(f)?.frontmatter}));return Object.fromEntries(["case","project"].map(k=>{const r=all.find(r=>r.path.startsWith("records/")&&r.fm?.record_type===k);return[k,r?.path||null]}));})()')
        assert relations['case'] and relations['project'], 'Trial requires existing legal case/project fixtures'
        for index, (name, path) in enumerate(zip(NAMES, PATHS)):
            if not (VAULT / path).exists():
                made = js('(async()=>{const f=await ' + P + '.createRecord("task",' + q(name) + ');await app.fileManager.processFrontMatter(f,m=>{m.source=[' + q(MARKER) + ']});return f.path;})()')
                assert made == path
            native_patch(path, {'owner': 'self', 'status': 'todo', 'next_action': ['虚构演示：移动安排', '虚构演示：可选时间', '虚构演示：跨周计划', '虚构演示：冲突保护'][index],
                                'source': [MARKER], 'due': DUE, 'related_case': '[[' + relations['case'][:-3] + ']]',
                                'related_project': '[[' + relations['project'][:-3] + ']]'}, clear=True)
        open_plan()
        dates = js('[...document.querySelectorAll(".fd-flight-plan .fp-day")].map(e=>e.dataset.date)')
        assert len(dates) == 7
        from datetime import date, timedelta
        assert date.fromisoformat(dates[0]).weekday() == 0
        assert dates == [(date.fromisoformat(dates[0]) + timedelta(days=i)).isoformat() for i in range(7)]
        # Wait for native metadata then capture the unchanged semantic fields/body.
        for path in PATHS:
            plan(path)
            until('app.metadataCache.getFileCache(app.vault.getFileByPath(' + q(path) + '))?.frontmatter?.due===' + q(DUE))
        baseline = {}
        for path in PATHS:
            baseline[path] = {'fm': {k: v for k, v in fm(path).items() if k not in ('planned_date', 'planned_time', 'position')},
                              'body': body(path)}
        frames.append(shot('01-unplanned-1600.png'))
        before = (VAULT / PATHS[0]).read_bytes()
        drag(PATHS[0], dates[0])
        assert (VAULT / PATHS[0]).read_bytes() == before, 'Preview wrote before confirmation'
        shot('02-preview.png')
        button('.fp-confirm-modal', '取消')
        until('!document.querySelector(".fp-confirm-modal")')
        assert (VAULT / PATHS[0]).read_bytes() == before, 'Cancelled preview wrote a record'
        native_drag(PATHS[0], dates[0])
        assert (VAULT / PATHS[0]).read_bytes() == before, 'Trusted drag wrote before confirmation'
        confirm(); plan(PATHS[0], dates[0])
        frames.append(shot('03-monday.png'))
        drag(PATHS[0], dates[2]); confirm(); plan(PATHS[0], dates[2])
        frames.append(shot('04-wednesday.png'))
        edit(PATHS[0], dates[2], '09:45')
        plan(PATHS[0], dates[2])
        confirm(); plan(PATHS[0], dates[2], '09:45')
        frames.append(shot('05-time.png'))
        drag(PATHS[0], dates[3]); confirm(); plan(PATHS[0], dates[3], '09:45')
        edit(PATHS[0], dates[3], ''); confirm(); plan(PATHS[0], dates[3])
        edit(PATHS[0], dates[2], '09:45'); confirm()
        native_drag(PATHS[0], None)
        plan(PATHS[0], dates[2], '09:45')
        confirm(True); plan(PATHS[0])
        frames.append(shot('06-cancelled.png'))

        # Other-week assignments never leak into the unscheduled pool.
        edit(PATHS[2], (date.fromisoformat(dates[0]) + timedelta(days=7)).isoformat(), ''); confirm()
        assert not js('!!document.querySelector(' + q(task_selector(PATHS[2])) + ')')
        click('.fp-week-nav button[aria-label="下一周"]'); settle()
        assert js('document.querySelector(".fp-day").dataset.date') == (date.fromisoformat(dates[0]) + timedelta(days=7)).isoformat()
        assert js('!!document.querySelector(' + q(task_selector(PATHS[2])) + ')')
        assert not js('!!document.querySelector(' + q('.fp-pool ' + task_selector(PATHS[2]).replace('.fd-flight-plan ', '')) + ')')
        click('.fp-week-nav button[aria-label="上一周"]'); settle()
        assert js('document.querySelector(".fp-day").dataset.date') == dates[0]
        click('.fp-week-nav button[aria-label="本周"]'); settle()
        assert js('document.querySelector(".fp-day").dataset.date') == dates[0]

        # Native conflict after preview must reject the stale proposal.
        drag(PATHS[3], dates[0])
        native_patch(PATHS[3], {'planned_date': dates[4]})
        button('.fp-confirm-modal', '确认安排')
        until('document.querySelector(".fp-feedback")?.textContent.length>0')
        assert js('!!document.querySelector(".fp-confirm-modal")')
        plan(PATHS[3], dates[4])
        shot('07-conflict.png')
        button('.fp-confirm-modal', '取消')
        native_patch(PATHS[3], {}, clear=True); settle()

        # Leave a readable multi-day sample, while keeping the cross-week fixture.
        edit(PATHS[0], dates[2], ''); confirm(); plan(PATHS[0], dates[2])
        edit(PATHS[3], dates[4], ''); confirm(); plan(PATHS[3], dates[4])

        # Reuse the native detail and original Markdown opening route.
        click(task_selector(PATHS[0], ' .fp-task-open'))
        until('document.querySelector(".fd-flight-plan .fd-detail")?.hidden===false')
        assert '虚构演示：移动安排' in js('document.querySelector(".fd-flight-plan .fd-detail").textContent')
        button('.fd-flight-plan .fd-detail', '打开 Markdown 主记录')
        until('app.workspace.getActiveFile()?.path===' + q(PATHS[0]))
        open_plan(); js(V + '.closePreview()')
        edit(PATHS[1], dates[1], '10:15'); confirm(); plan(PATHS[1], dates[1], '10:15')
        settle(); plan(PATHS[1], dates[1], '10:15')
        js('(async()=>{await app.plugins.disablePlugin(' + q(PLUGIN_ID) + ');await app.plugins.enablePlugin(' + q(PLUGIN_ID) + ');})()')
        open_plan()
        plan(PATHS[1], dates[1], '10:15')
        assert js('document.querySelector(' + q(task_selector(PATHS[1], ' .fp-task-time')) + ').textContent') == '10:15'
        assert js('document.querySelector(' + q(task_selector(PATHS[1])) + ').closest(".fp-day").dataset.date') == dates[1]
        plan(PATHS[0], dates[2]); plan(PATHS[3], dates[4])
        time.sleep(7)
        shot('08-final-1600.png')
        shot('09-final-760.png', 760)
        assert js('document.querySelector(".fp-week-scroll").scrollWidth>=document.querySelector(".fp-week-scroll").clientWidth')

        for path in PATHS:
            actual_fm = {k: v for k, v in fm(path).items() if k not in ('planned_date', 'planned_time', 'position')}
            assert actual_fm == baseline[path]['fm'], 'Unexpected field change: ' + path
            assert body(path) == baseline[path]['body'], 'Body changed: ' + path
        assert original == hashes((VAULT / p for p in original), VAULT), 'An original Markdown changed'
        assert business_before == hashes((REPO / p for p in business_before), REPO), 'Business source changed'
        assert js('window.__fpTrialErrors') == [], js('window.__fpTrialErrors')
        images = [Image.open(p).convert('RGB') for p in frames]
        images[0].save(EVIDENCE / 'interaction.gif', save_all=True, append_images=images[1:], duration=1400, loop=0)
        result = {'result': 'PASS', 'cdp_port': 9340, 'vault': actual, 'fixtures_retained': PATHS,
                  'original_markdown_unchanged': len(original), 'business_source_files_unchanged': len(business_before),
                  'preview_cancel_no_write': True, 'native_drag_mime': MIME, 'optional_time_and_cancel': True,
                  'trusted_mouse_drag_receipts': native_drag_receipts, 'native_pool_to_day_and_back': len(native_drag_receipts) == 2,
                  'week_navigation_and_pool': True, 'stale_preview_rejected': True, 'native_detail_and_markdown': True,
                  'refresh_and_full_plugin_reload': True, 'javascript_errors': [],
                  'final_plan': {p: {'date': fm(p).get('planned_date'), 'time': fm(p).get('planned_time')} for p in PATHS}}
        (EVIDENCE / 'result.json').write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding='utf8')
        print(json.dumps(result, ensure_ascii=False))
    finally:
        # Keep trial fixtures and their visible final plans, even on a failed assertion.
        try:
            js('window.removeEventListener("error",window.__fpTrialError);window.removeEventListener("unhandledrejection",window.__fpTrialError)')
            rpc('Emulation.clearDeviceMetricsOverride')
        finally:
            d.ws.close()


if __name__ == '__main__':
    main()
