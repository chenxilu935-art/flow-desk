"""Native isolated-Vault airspace checks. Run ONLY after prototype approval/build.

Creates/reuses six explicitly fictional fixtures; retains their final demo state.
Never deletes fixtures or rewrites pre-existing business notes. Original UI prefs
are recorded for review, not silently restored over the final requested demo.
"""
from driver import *
from PIL import Image
import hashlib

REPO = Path(__file__).resolve().parents[2]
VAULT = REPO / 'tests/atlas-v1-vault'
EVIDENCE = ROOT / 'skyline-airspace/native'
PLUGIN = 'app.plugins.plugins["program-office-manual-actions"]'
VIEW = 'app.workspace.getLeavesOfType("program-office-flow-desk")[0].view'
MARKER = 'FD Airspace Demo / fictional isolated fixture'
NAMES = ['FD Airspace Demo 01 会议资料', 'FD Airspace Demo 02 教室核对',
         'FD Airspace Demo 03 学生通知', 'FD Airspace Demo 04 下午沟通',
         'FD Airspace Demo 05 已核对名单', 'FD Airspace Demo 06 已整理文件']
TITLES = ['整理会议资料（演示）', '核对教室安排（演示）', '准备学生通知（演示）',
          '下午沟通确认（演示）', '核对活动名单（演示）', '整理课程文件（演示）']
PATHS = ['records/' + name + '.md' for name in NAMES]
q = lambda value: json.dumps(value, ensure_ascii=True)


def until(expression, timeout=8):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        result = js(expression)
        if result:
            return result
        time.sleep(.1)
    raise AssertionError('Timed out: ' + expression[:220])


def open_cockpit():
    js('app.commands.executeCommandById("program-office-manual-actions:open-flow-desk")')
    until('!!app.workspace.getLeavesOfType("program-office-flow-desk")[0]?.view?.contentEl')


def settle():
    js('(async()=>{await ' + PLUGIN + '.whenIdle();})()')
    time.sleep(.25)
    js(VIEW + '.refresh()')
    time.sleep(.15)


def state():
    return js(PLUGIN + '.cockpit.getState()')


def status(path):
    return js('app.metadataCache.getFileCache(app.vault.getFileByPath(' + q(path) + '))?.frontmatter?.status')


def node_expression(path, history=False):
    cls = '.fd-history-node' if history else '.fd-beacon'
    return '[...document.querySelectorAll(".fd-v2 .fd-skyline ' + cls + '")].find(e=>e.dataset.path===' + q(path) + ')'


def svg_click(expression):
    js('(()=>{const e=' + expression + ';if(!e)throw Error("Missing SVG target");'
       'e.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,view:window}));})()')


def scene_complete(path, animate=False):
    node = node_expression(path)
    tool = '(' + node + ')?.querySelector(".fd-beacon-tools [data-action=complete],.fd-beacon-tools [aria-label=完成行动]")'
    # Native keyboard focus reveals the same production focus-within tools.
    js('(()=>{const e=' + tool + ';if(!e)throw Error("Missing complete tool");e.focus();})()')
    svg_click(tool)
    until('!!document.querySelector(".fd-complete-modal")')
    assert status(path) == 'todo', 'Opening confirmation must not complete a task'
    js('(()=>{const e=[...document.querySelectorAll(".fd-complete-modal button")].find(e=>e.textContent.includes("确认完成"));if(!e)throw Error("Missing native confirmation");e.click();})()')
    until('!document.querySelector(".fd-complete-modal")')
    until('app.metadataCache.getFileCache(app.vault.getFileByPath(' + q(path) + '))?.frontmatter?.status==="done"')
    if animate:
        until('!!(' + node_expression(path, True) + ')')
        for index in range(4):
            shot('transition-' + str(index) + '.png', True)
            time.sleep(.08)
    settle()
    assert path in state()['history'] and path not in state()['selected']
    assert js('!!(' + node_expression(path, True) + ')')


def shot(name, skyline=False):
    params = {'format': 'png', 'captureBeyondViewport': True}
    if skyline:
        rect = js('(()=>{const r=document.querySelector(".fd-v2 .fd-skyline").getBoundingClientRect();const x=Math.max(0,r.x),y=Math.max(0,r.y);return{x,y,width:Math.min(innerWidth,r.right)-x,height:Math.min(innerHeight,r.bottom)-y,scale:1};})()')
        assert rect['width'] > 0 and rect['height'] > 0
        params['clip'] = rect
    target = EVIDENCE / name
    target.write_bytes(base64.b64decode(rpc('Page.captureScreenshot', params)['data']))
    return target


def bring_skyline():
    js('(()=>{const v=' + VIEW + ';v.contentEl.scrollTop=Math.max(0,v.skyline.offsetTop-12);})()')
    time.sleep(.15)


def hash_files(paths):
    return {str(p.relative_to(REPO)): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}


def markdown_hashes():
    return hash_files(p for p in VAULT.rglob('*.md') if p.relative_to(VAULT).as_posix() not in PATHS)


def geometry():
    return js('''(()=>{
      const svg=document.querySelector('.fd-v2 .fd-skyline-scene');
      const viewport=svg?.closest('.fd-sky-scroll')||svg?.parentElement;
      if(!svg||!viewport)throw Error('Missing integrated SVG scene');
      const marks=[...svg.querySelectorAll('.fd-beacon')].map(e=>{
        const b=e.querySelector('.fd-beacon-title').getBoundingClientRect();
        const bb=e.getBBox();
        return{path:e.dataset.path,cls:e.getAttribute('class'),transform:e.getAttribute('transform'),box:{x:b.x,y:b.y,width:b.width,height:b.height},bbox:{x:bb.x,y:bb.y,width:bb.width,height:bb.height}};
      });
      const overlaps=[];
      for(let i=0;i<marks.length;i++)for(let j=i+1;j<marks.length;j++){
        const a=marks[i].box,b=marks[j].box;
        if(Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x)>2&&Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)>2)overlaps.push([marks[i].path,marks[j].path]);
      }
      return{viewBox:svg.getAttribute('viewBox'),rootWidth:document.querySelector('.fd-v2').clientWidth,rootScrollWidth:document.querySelector('.fd-v2').scrollWidth,viewportWidth:viewport.clientWidth,viewportScrollWidth:viewport.scrollWidth,marks,overlaps};
    })()''')


def run():
    assert Path(js('app.vault.adapter.basePath')).resolve() == VAULT.resolve(), 'Only the allowlisted isolated Vault may run this test'
    assert js('!!' + PLUGIN + '?.running'), 'Existing manual service must be active'
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    old_notes = markdown_hashes()
    business_files = sorted(p for folder in ['src/manual-actions', 'src/ai-assistant'] for p in (REPO / folder).rglob('*') if p.is_file())
    business_files += [REPO / 'src/flow-desk/cockpit.js', REPO / 'src/flow-desk/records.js']
    assert len(business_files) == 13, 'Review business-file inventory before expanding scope'
    business_before = hash_files(business_files)
    open_cockpit()
    until(PLUGIN + '.cockpit.getState().loaded')
    original = state()
    (EVIDENCE / 'before.json').write_text(json.dumps({'original_ui_preferences': original, 'guarded_fixture_paths': PATHS, 'old_markdown_sha256': old_notes, 'business_sha256': business_before}, ensure_ascii=False, indent=2), encoding='utf-8')
    js('window.__airspaceErrors=[];window.__airspaceError=e=>window.__airspaceErrors.push(String(e.message||e.reason));window.addEventListener("error",window.__airspaceError);window.addEventListener("unhandledrejection",window.__airspaceError)')
    try:
        # Prefix AND fictional source guard prevent accidental reuse of real notes.
        for name, path in zip(NAMES, PATHS):
            exists = js('!!app.vault.getFileByPath(' + q(path) + ')')
            if exists:
                assert js('(()=>{const fm=app.metadataCache.getFileCache(app.vault.getFileByPath(' + q(path) + '))?.frontmatter;return fm?.record_type==="personal-task"&&Array.isArray(fm.source)&&fm.source.includes(' + q(MARKER) + ');})()'), 'Refusing to overwrite an unmarked existing note: ' + path
            else:
                created = js('(async()=>{const f=await ' + PLUGIN + '.createRecord("task",' + q(name) + ');return f.path;})()')
                assert created == path, 'Unexpected filename; no duplicate fixtures may be created'
            assert path.startswith('records/FD Airspace Demo ')
            index = PATHS.index(path)
            js('(async()=>{const f=app.vault.getFileByPath(' + q(path) + ');if(!f||f.path!==' + q(path) + ')throw Error("Fixture identity changed");await app.fileManager.processFrontMatter(f,fm=>{if(fm.record_type!=="personal-task")throw Error("Unexpected fixture type");fm.owner="self";fm.status="todo";fm.next_action=' + q(TITLES[index]) + ';fm.source=["fictional",' + q(MARKER) + '];const now=new Date();const day=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");fm.due=' + ('day+"T17:30:00+08:00"' if index == 3 else 'null') + ';});})()')
        open_cockpit()
        until('(()=>{const paths=' + q(PATHS) + ';return paths.every(p=>app.metadataCache.getFileCache(app.vault.getFileByPath(p))?.frontmatter?.status==="todo");})()')
        settle()
        js('(async()=>{const c=' + PLUGIN + '.cockpit;for(const p of c.getState().selected)await c.remove(p);await c.focus(null);})()')
        settle()
        # Both empty selectors must be real native modals; cancelling changes nothing.
        for selector, name in [('.fd-choose-focus', '00-focus-picker.png'), ('.fd-route-empty', '01-route-picker.png')]:
            svg_click('document.querySelector(".fd-v2 ' + selector + '")')
            until('!!document.querySelector(".fd-task-picker .suggestion-item")')
            shot(name)
            js(VIEW + '.taskPicker.close()')
            assert state()['selected'] == [] and state()['focus'] is None
        for path in PATHS[4:]:
            js(PLUGIN + '.cockpit.select(' + q(path) + ')')
            settle()
            scene_complete(path)
        for path in PATHS[:4]:
            js(PLUGIN + '.cockpit.select(' + q(path) + ')')
        js(PLUGIN + '.cockpit.focus(' + q(PATHS[0]) + ')')
        settle()
        assert state()['selected'] == PATHS[:4] and state()['focus'] == PATHS[0]
        assert all(path in state()['history'] for path in PATHS[4:])
        assert js('document.querySelectorAll(".fd-v2 .fd-skyline .fd-pending-beacon").length') == 3
        assert js('document.querySelectorAll(".fd-v2 .fd-skyline .fd-timed-beacon").length') == 1
        assert js('document.querySelector(".fd-v2 .fd-skyline .fd-timed-beacon").getAttribute("aria-label")||document.querySelector(".fd-v2 .fd-skyline .fd-timed-beacon").textContent').find('17:30') >= 0
        assert js('(()=>{const e=[...document.querySelectorAll(".fd-v2 .fd-pending-beacon")];return e.every(n=>!n.querySelector("time,.fd-beacon-time")&&!n.hasAttribute("data-percent")&&!/\\d{2}:\\d{2}/.test(n.getAttribute("aria-label")||""));})()'), 'Untimed fixtures must not acquire implied clock times'
        rpc('Emulation.setDeviceMetricsOverride', {'width': 1600, 'height': 1300, 'deviceScaleFactor': 1, 'mobile': False})
        js(VIEW + '.contentEl.scrollTop=0')
        time.sleep(.2)
        shot('desktop-full.png')
        bring_skyline()
        shot('desktop-skyline.png', True)
        before_transform = js('(' + node_expression(PATHS[0]) + ').getAttribute("transform")')
        scene_complete(PATHS[0], animate=True)
        shot('complete.png', True)
        assert status(PATHS[0]) == 'done'
        js('(()=>{const b=[...document.querySelectorAll(".fd-v2 .fd-skyline button")].find(e=>e.textContent.includes("撤销完成"));if(!b)throw Error("Missing undo");b.click();})()')
        until('app.metadataCache.getFileCache(app.vault.getFileByPath(' + q(PATHS[0]) + '))?.frontmatter?.status==="todo"')
        settle()
        assert js('(' + node_expression(PATHS[0]) + ').getAttribute("transform")') == before_transform, 'Undo must restore the same untimed spatial slot'
        assert state()['focus'] == PATHS[0]
        shot('undo.png', True)
        frames = [Image.open(EVIDENCE / name).convert('RGB') for name in ['desktop-skyline.png', 'transition-0.png', 'transition-1.png', 'transition-2.png', 'transition-3.png', 'complete.png', 'undo.png']]
        size = (max(f.width for f in frames), max(f.height for f in frames))
        canvases = []
        for frame in frames:
            canvas = Image.new('RGB', size, frame.getpixel((0, 0)));canvas.paste(frame, (0, 0));canvases.append(canvas)
        canvases[0].save(EVIDENCE / 'complete-undo.gif', save_all=True, append_images=canvases[1:], duration=[1300,100,100,100,100,1300,1300], loop=0)
        geometries = {}
        for width in [1600, 760, 500]:
            rpc('Emulation.setDeviceMetricsOverride', {'width': width, 'height': 1300, 'deviceScaleFactor': 1, 'mobile': False})
            settle();bring_skyline()
            snapshot = geometry()
            assert not snapshot['overlaps'], 'Beacon label overlap: ' + str(snapshot['overlaps'])
            assert snapshot['rootScrollWidth'] <= snapshot['rootWidth'] + 2, 'Horizontal scrolling must stay inside Skyline'
            if width < 1000:
                assert snapshot['viewportScrollWidth'] > snapshot['viewportWidth'], 'Narrow Skyline should scroll internally'
            geometries[str(width)] = snapshot
            shot(str(width) + '-skyline.png', True)
            shot(str(width) + '-viewport.png')
        saved = state()
        js(VIEW + '.refresh()');settle()
        assert all(state()[key] == saved[key] for key in ['selected', 'focus', 'history'])
        js('(async()=>{await app.plugins.disablePlugin("program-office-manual-actions");await app.plugins.enablePlugin("program-office-manual-actions");app.commands.executeCommandById("program-office-manual-actions:open-flow-desk");})()')
        until(PLUGIN + '?.cockpit?.getState().loaded')
        open_cockpit();settle()
        assert all(state()[key] == saved[key] for key in ['selected', 'focus', 'history'])
        for path in PATHS[4:]:
            assert js('(' + node_expression(path, True) + ').dataset.timeKnown') == 'false'
            assert js('(' + node_expression(path, True) + ').getAttribute("aria-label")').find('完成时刻未记录') >= 0
        # Original record titles retain their native detail behavior.
        svg_click('(' + node_expression(PATHS[1]) + ').querySelector(".fd-beacon-title")')
        until('document.querySelector(".fd-v2 .fd-detail").hidden===false')
        assert not js('!!document.querySelector(".fd-task-picker")')
        js(VIEW + '.closePreview()')
        svg_click(node_expression(PATHS[4], True))
        until('app.workspace.getActiveFile()?.path===' + q(PATHS[4]))
        open_cockpit();settle()
        assert old_notes == markdown_hashes(), 'Pre-existing Markdown changed'
        assert business_before == hash_files(business_files), 'Frozen business source changed'
        assert js('window.__airspaceErrors') == [], 'Browser errors: ' + str(js('window.__airspaceErrors'))
        report = {'result': 'PASS', 'fixtures': PATHS, 'final_pending': 3, 'final_timed': 1, 'timed_at': '17:30', 'final_fixture_history': 2, 'other_history_preserved': len([p for p in state()['history'] if p not in PATHS]), 'original_markdown_unchanged': len(old_notes), 'business_files_unchanged': len(business_files), 'completion_confirmation_and_undo': True, 'untimed_slot_restored': True, 'refresh_reload_persistence': True, 'unknown_completion_times_labelled': True, 'native_picker_entries': True, 'native_preview_and_history_open': True, 'javascript_errors': [], 'geometry': geometries, 'final_state': state(), 'fixtures_retained': True}
        (EVIDENCE / 'result.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
        print('PASS: real six-fictional-fixture airspace, native completion/undo, persistence, geometry, old notes and business unchanged. Fixtures retained.')
    finally:
        js('window.removeEventListener("error",window.__airspaceError);window.removeEventListener("unhandledrejection",window.__airspaceError)')
        rpc('Emulation.clearDeviceMetricsOverride')


if __name__ == '__main__':
    run()
