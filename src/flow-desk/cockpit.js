'use strict';
const { TFile, parseYaml } = require('obsidian');
const { createHash } = require('crypto');
const policy = require('../manual-actions/policy');
const hash = text => createHash('sha256').update(text, 'utf8').digest('hex');
const dayKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
function flightProgress(date = new Date()) {
  return Math.max(0, Math.min(1, (date.getHours() * 60 + date.getMinutes() + date.getSeconds()/60 - 540) / 720));
}
function frontmatter(text) {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) throw new Error('任务缺少有效属性。');
  const value = parseYaml(match[1]);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('任务属性无效。');
  return value;
}
const uniquePaths = value => Array.isArray(value) ? [...new Set(value.filter(p => typeof p === 'string' && policy.businessKind(p, {record_type:'personal-task'}) === 'personal-task'))] : [];

// UI preferences only. Markdown remains the sole source of business facts.
function createCockpit(plugin) {
  const { vault, workspace, metadataCache, fileManager } = plugin.app;
  let loaded = false, disposed = false, undoToken = null, undoTimer = null;
  let prefs = { day: dayKey(new Date()), selected: [], history: [], focus: null };
  const listeners = new Set(), eventRefs = [];
  const originalSave = plugin.saveData;
  const emit = () => { if (!disposed) for (const fn of listeners) { try { fn(getState()); } catch (error) { plugin.report(error); } } };
  function today() {
    const day = dayKey(new Date());
    if (prefs.day !== day) { prefs = {day, selected:[], history:[], focus:null}; undoToken = null; }
  }
  function eligible(path, status) {
    const file = vault.getAbstractFileByPath(path);
    const fm = file instanceof TFile && metadataCache.getFileCache(file)?.frontmatter;
    return !!fm && policy.businessKind(path, fm) === 'personal-task' && fm.owner === 'self' && fm.status === status;
  }
  function getState() {
    today();
    const selected = prefs.selected.filter(path => eligible(path, 'todo'));
    const history = prefs.history.filter(path => eligible(path, 'done'));
    return { day:prefs.day, loaded, selected, history, focus:selected.includes(prefs.focus) ? prefs.focus : null,
      undo:undoToken && Date.now() < undoToken.expiresAt ? {path:undoToken.path, expiresAt:undoToken.expiresAt} : null,
      undoNote:'撤销仅恢复任务状态；已清理的个案当前行动指针需人工核对。' };
  }
  const ready = Promise.resolve(plugin.loadData()).then(data => {
    if (disposed) return;
    const saved = data?.cockpitV2;
    if (saved && saved.day === prefs.day) {
      const selected = uniquePaths(saved.selected).slice(0,5);
      prefs = {day:prefs.day, selected, history:uniquePaths(saved.history), focus:selected.includes(saved.focus) ? saved.focus : null};
    }
    loaded = true; emit();
  });
  // The older pointer writer saves only pendingPointers. Preserve this UI section
  // for every save without changing that frozen business implementation.
  async function mergedSave(data) {
    await ready;
    today();
    return originalSave.call(plugin, {...await plugin.loadData(), ...data, cockpitV2:{...prefs, selected:[...prefs.selected], history:[...prefs.history]}});
  }
  plugin.saveData = mergedSave;
  const assertLive = () => { if (disposed) throw new Error('驾驶舱已关闭，未执行操作。'); plugin.assertRunning(); };
  const run = action => ready.then(() => plugin.enqueue(async () => { assertLive(); today(); return action(); }));
  const persist = async () => { await plugin.saveData({...await plugin.loadData(), cockpitV2:prefs}); emit(); };
  function assertClean(file, text) {
    let leaves;
    if (typeof workspace.iterateAllLeaves === 'function') {
      leaves=[]; workspace.iterateAllLeaves(leaf => leaves.push(leaf));
    } else if (typeof workspace.getLeavesOfType === 'function') leaves=workspace.getLeavesOfType('markdown');
    else throw new Error('无法检查原生编辑器，未写入。');
    for (const leaf of leaves) {
      const view=leaf.view;
      if (view?.file?.path !== file.path) continue;
      if (view.file !== file || view.dirty === true || (view.editor && (typeof view.editor.getValue !== 'function' || view.editor.getValue() !== text))) {
        throw new Error('任务在原生编辑器中有未保存更改，请先保存后重试。');
      }
    }
  }
  async function snapshot(path, status) {
    assertLive();
    const file=vault.getAbstractFileByPath(path);
    if (!(file instanceof TFile) || file.path !== path || !policy.businessKind(path,{record_type:'personal-task'})) throw new Error('任务已移动、删除或不在允许范围。');
    const revision=plugin.revision, text=await vault.read(file), fm=frontmatter(text);
    assertLive();
    if (vault.getAbstractFileByPath(path)!==file || revision!==plugin.revision) throw new Error('读取时笔记发生更改，请重试。');
    if (policy.businessKind(path,fm)!=='personal-task' || fm.owner!=='self' || fm.status!==status) throw new Error('仅支持本人当前待办；任务状态已变化。');
    assertClean(file,text);
    return {path,file,text,hash:hash(text),revision,mtime:file.stat.mtime,size:file.stat.size};
  }
  async function setStatus(before, from, to, expectedHash, expiresAt = Infinity) {
    // Re-read immediately before the native update and guard its synchronous callback.
    const current=await snapshot(before.path,from);
    if (current.file!==before.file || current.hash!==(expectedHash || before.hash)) throw new Error('任务已被编辑，未覆盖后续更改。');
    await fileManager.processFrontMatter(current.file,fm => {
      assertLive();
      if (Date.now()>=expiresAt) throw new Error('撤销已过期。');
      if (vault.getAbstractFileByPath(current.path)!==current.file || plugin.revision!==current.revision || current.file.stat.mtime!==current.mtime || current.file.stat.size!==current.size) throw new Error('写入前任务发生更改，请重试。');
      assertClean(current.file,current.text);
      if (policy.businessKind(current.path,fm)!=='personal-task' || fm.owner!=='self' || fm.status!==from) throw new Error('写入前任务状态发生更改。');
      fm.status=to;
    });
    // A native editor may receive its external-change refresh after this write.
    // Do not mistake that short refresh delay for an unsaved edit after commit.
    const text=await vault.read(current.file), fm=frontmatter(text);
    if (vault.getAbstractFileByPath(current.path)!==current.file || fm.record_type!=='personal-task' || fm.owner!=='self' || fm.status!==to) throw new Error('写入后核验失败，请从原生笔记核对状态。');
    return {...current,text,hash:hash(text)};
  }
  async function select(path) { return run(async () => {
    await snapshot(path,'todo');
    prefs.selected = prefs.selected.filter(p => eligible(p,'todo'));
    if (!prefs.selected.includes(path)) {
      if (prefs.selected.length>=5) throw new Error('今日最多选择 5 项行动，请先移除一项。');
      prefs.selected.push(path);
    }
    await persist(); return getState();
  }); }
  async function remove(path) { return run(async () => {
    prefs.selected=prefs.selected.filter(p=>p!==path); if (prefs.focus===path) prefs.focus=null;
    await persist(); return getState();
  }); }
  async function focus(path) { return run(async () => {
    if (path!==null) { if (!prefs.selected.includes(path)) throw new Error('请先加入今日行动。'); await snapshot(path,'todo'); }
    prefs.focus=path; await persist(); return getState();
  }); }
  async function complete(path) { return run(async () => {
    if (!prefs.selected.includes(path)) throw new Error('任务不在今日行动中。');
    const before=await snapshot(path,'todo'), wasFocus=prefs.focus===path, index=prefs.selected.indexOf(path);
    const after=await setStatus(before,'todo','done');
    const completedAt=Date.now();
    undoToken={path,file:after.file,hash:after.hash,expiresAt:completedAt+15000,day:prefs.day,wasFocus,index};
    clearTimeout(undoTimer); undoTimer=setTimeout(()=>{undoToken=null;emit();},15000);
    prefs.selected=prefs.selected.filter(p=>p!==path); if (wasFocus) prefs.focus=null;
    if (!prefs.history.includes(path)) prefs.history.push(path);
    await persist(); return getState();
  }); }
  async function undo() { return run(async () => {
    const token=undoToken;
    if (!token || token.day!==prefs.day || Date.now()>=token.expiresAt) throw new Error('撤销已过期。');
    // Do not recreate Case.personal_task: the existing pointer lifecycle owns it.
    const before=await snapshot(token.path,'done');
    if (before.file!==token.file || before.hash!==token.hash || Date.now()>=token.expiresAt) throw new Error('完成后任务已更改，撤销失效。');
    await setStatus(before,'done','todo',token.hash,token.expiresAt);
    undoToken=null; clearTimeout(undoTimer);
    prefs.history=prefs.history.filter(p=>p!==token.path);
    if (!prefs.selected.includes(token.path) && prefs.selected.length<5) prefs.selected.splice(Math.min(token.index,prefs.selected.length),0,token.path);
    if (token.wasFocus && prefs.selected.includes(token.path)) prefs.focus=token.path;
    await persist(); return getState();
  }); }
  for (const [emitter,event] of [[vault,'modify'],[vault,'delete'],[vault,'rename'],[metadataCache,'changed']]) {
    if (typeof emitter.on==='function') eventRefs.push([emitter,emitter.on(event,emit)]);
  }
  function dispose() {
    if (disposed) return;
    disposed=true; clearTimeout(undoTimer); undoToken=null; listeners.clear();
    for (const [emitter,ref] of eventRefs) if (typeof emitter.offref==='function') emitter.offref(ref);
    if (plugin.saveData===mergedSave) plugin.saveData=originalSave;
  }
  return {ready,getState,select,remove,focus,complete,undo,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},dispose};
}
module.exports={createCockpit,flightProgress};
