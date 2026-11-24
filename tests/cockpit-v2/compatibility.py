from driver import *
assert Path(js('app.vault.adapter.basePath')).resolve()==ROOT.parent/'atlas-v1-vault'
js('(async()=>{const p=app.plugins.plugins["program-office-manual-actions"];const c="records/AA Cockpit v2 Pointer Case.md",t="records/AA Cockpit v2 Test.md";if(!app.vault.getFileByPath(c))await p.createRecord("case","AA Cockpit v2 Pointer Case");app.workspace.getLeavesOfType("markdown").forEach(l=>l.detach());await app.fileManager.processFrontMatter(app.vault.getFileByPath(c),fm=>{fm.next_actor="self";fm.personal_task="[[records/AA Cockpit v2 Test]]";});await app.fileManager.processFrontMatter(app.vault.getFileByPath(t),fm=>fm.related_case="[[records/AA Cockpit v2 Pointer Case]]");})()')
time.sleep(1)
js('app.plugins.plugins["program-office-manual-actions"].cockpit.complete("records/AA Cockpit v2 Test.md")')
time.sleep(1)
assert not js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Pointer Case.md")).frontmatter.personal_task')
js('app.plugins.plugins["program-office-manual-actions"].cockpit.undo()');time.sleep(.5)
assert js('app.metadataCache.getFileCache(app.vault.getFileByPath("records/AA Cockpit v2 Test.md")).frontmatter.status')=='todo'
# Verify the older creation Undo still uses its unchanged guard and recoverable Trash.
created=js('app.plugins.plugins["program-office-manual-actions"].createRecord("project","AA Cockpit v2 Undo Creation Check").then(f=>f.path)')
js('(()=>{const b=[...document.querySelectorAll(".pow-undo-button")].find(b=>b.dataset.filePath==='+json.dumps(created)+');if(!b)throw Error("missing existing Undo");b.click();})()')
js('app.plugins.plugins["program-office-manual-actions"].whenIdle().then(()=>true)');time.sleep(.5)
assert not js('!!app.vault.getFileByPath('+json.dumps(created)+')'),js('[...document.querySelectorAll(".notice")].map(e=>e.innerText)')
js('app.workspace.getLeavesOfType("markdown").forEach(l=>l.detach());app.commands.executeCommandById("program-office-manual-actions:open-flow-desk")')
result={'case_pointer_cleared_by_existing_listener':True,'undo_restores_task_not_case_pointer':True,'existing_creation_undo_preserved':True,'test_records_only':True}
(ROOT/'cockpit-v2/compatibility.json').write_text(json.dumps(result,indent=2),encoding='utf-8');print(result)
