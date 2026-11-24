'use strict';
const assert=require('node:assert/strict');
const Module=require('node:module');
class TFile {
  constructor(path){this.path=path;this.extension='md';this.basename=path.slice(path.lastIndexOf('/')+1,-3);this.stat={mtime:1,size:0};}
}
const originalLoad=Module._load;
Module._load=function(name,...args){if(name==='obsidian')return {TFile,parseYaml:JSON.parse};return originalLoad.call(this,name,...args);};
const {createCockpit,flightProgress}=require('./cockpit');
Module._load=originalLoad;
const encode=fm=>'---\n'+JSON.stringify(fm)+'\n---\n\nOriginal body and [[source]] evidence.\n';
const decode=text=>JSON.parse(text.split('\n')[1]);
function fixture(saved={}){
  const files=new Map(),texts=new Map(),events=[];let data=structuredClone(saved),pending=Promise.resolve();
  const plugin={running:true,revision:0,assertRunning(){assert(this.running);},report(error){throw error;},
    async loadData(){return structuredClone(data);},async saveData(value){data=structuredClone(value);},
    enqueue(action){const result=pending.then(action);pending=result.catch(()=>{});return result;}};
  const listeners=new Map();
  const emitter={on(event,fn){const ref={event,fn};listeners.set(ref,ref);return ref;},offref(ref){listeners.delete(ref);}};
  function put(path,extra={}){const file=new TFile(path),text=encode({record_type:'personal-task',owner:'self',status:'todo',...extra});files.set(path,file);texts.set(path,text);file.stat.size=text.length;return file;}
  const vault={...emitter,getAbstractFileByPath:p=>files.get(p),async read(file){return texts.get(file.path);}};
  const leaves=[];
  const workspace={iterateAllLeaves(fn){leaves.forEach(fn);}};
  const metadataCache={...emitter,getFileCache:file=>({frontmatter:decode(texts.get(file.path))})};
  const fileManager={async processFrontMatter(file,fn){
    if(fileManager.beforeWrite)fileManager.beforeWrite(file);
    const fm=decode(texts.get(file.path));fn(fm);texts.set(file.path,encode(fm));file.stat.mtime++;file.stat.size=texts.get(file.path).length;plugin.revision++;
    events.push(file.path);
    for(const {event,fn:notify} of listeners.values())if(event==='modify')notify(file);
  }};
  plugin.app={vault,workspace,metadataCache,fileManager};
  const service=createCockpit(plugin);
  return {plugin,service,put,files,texts,leaves,fileManager,events,data:()=>data,close:()=>service.dispose()};
}
(async()=>{
  for(const [hour,expected] of [[0,0],[8,0],[9,0],[15,.5],[21,1],[23,1]])assert.equal(flightProgress(new Date(2026,10,24,hour)),expected);
  assert.equal(flightProgress(new Date(2026,10,24,12)),.25);
  let f=fixture({pendingPointers:[{taskPath:'records/Keep.md',casePaths:['records/C.md']}],unrelated:{keep:true}});
  try{
    for(let n=0;n<7;n++)f.put(`records/T${n}.md`);
    f.put('records/Other.md',{owner:'teacher'});f.put('records/Case.md',{record_type:'case'});f.put('records/Done.md',{status:'done'});
    await f.service.ready;
    assert.equal(f.service.getState().loaded,true);
    await f.service.select('records/T0.md');await f.service.focus('records/T0.md');
    assert.deepEqual(f.service.getState().selected,['records/T0.md']);assert.equal(f.service.getState().focus,'records/T0.md');
    await assert.rejects(f.service.select('records/Other.md'));
    await assert.rejects(f.service.select('records/Case.md'));
    await assert.rejects(f.service.select('records/Done.md'));
    await assert.rejects(f.service.select('../records/T0.md'));
    await assert.rejects(f.service.complete('records/T6.md'));
    for(let n=1;n<5;n++)await f.service.select(`records/T${n}.md`);
    await assert.rejects(f.service.select('records/T5.md'),/最多/);
    await f.service.select('records/T0.md');assert.equal(f.service.getState().selected.length,5);
    assert.equal(f.data().unrelated.keep,true);assert.equal(f.data().pendingPointers.length,1);
    await f.plugin.saveData({pendingPointers:[]});assert.equal(f.data().cockpitV2.selected.length,5);assert.equal(f.data().unrelated.keep,true);
    const original=f.texts.get('records/T0.md');
    await f.service.complete('records/T0.md');assert.equal(decode(f.texts.get('records/T0.md')).status,'done');assert.deepEqual(f.service.getState().history,['records/T0.md']);assert.equal(f.service.getState().focus,null);
    await f.service.undo();assert.equal(f.texts.get('records/T0.md'),original);assert.equal(f.service.getState().focus,'records/T0.md');assert.deepEqual(f.service.getState().history,[]);
    await f.service.complete('records/T0.md');f.texts.set('records/T0.md',f.texts.get('records/T0.md')+'Later edit');
    await assert.rejects(f.service.undo(),/已更改/);assert.equal(decode(f.texts.get('records/T0.md')).status,'done');
    await f.service.remove('records/T1.md');assert(!f.service.getState().selected.includes('records/T1.md'));
    const dirtyFile=f.files.get('records/T2.md');f.leaves.push({view:{file:dirtyFile,editor:{getValue:()=>f.texts.get(dirtyFile.path)+' unsaved'}}});
    await assert.rejects(f.service.complete(dirtyFile.path),/未保存/);assert.equal(decode(f.texts.get(dirtyFile.path)).status,'todo');f.leaves.length=0;
    f.fileManager.beforeWrite=file=>{file.stat.mtime++;f.plugin.revision++;};
    await assert.rejects(f.service.complete('records/T3.md'),/发生更改/);assert.equal(decode(f.texts.get('records/T3.md')).status,'todo');f.fileManager.beforeWrite=null;
    const replaced=f.files.get('records/T4.md');
    await f.service.complete(replaced.path);f.files.set(replaced.path,new TFile(replaced.path));
    await assert.rejects(f.service.undo(),/已更改/);
    assert(f.events.every(path=>path.startsWith('records/T'))); // No Case or evidence writes.
    const state=f.service.getState();
    assert.equal(JSON.stringify(f.data().cockpitV2).includes('Original body'),false);
    f.close();const reloaded=fixture(f.data());try{
      for(const [path]of f.files)reloaded.put(path,decode(f.texts.get(path)));
      await reloaded.service.ready;assert.deepEqual(reloaded.service.getState().selected,state.selected);assert.equal(reloaded.service.getState().undo,null);
    }finally{reloaded.close();}
  }finally{f.close();}
  f=fixture({cockpitV2:{day:'2000-01-01',selected:['records/Old.md'],focus:'records/Old.md',history:['records/Old.md']}});
  try{f.put('records/Old.md');await f.service.ready;assert.deepEqual(f.service.getState().selected,[]);assert.equal(f.service.getState().focus,null);}finally{f.close();}
  f=fixture();const now=Date.now;
  try{f.put('records/A.md');await f.service.ready;await f.service.select('records/A.md');await f.service.complete('records/A.md');Date.now=()=>now()+16000;await assert.rejects(f.service.undo(),/过期/);assert.equal(decode(f.texts.get('records/A.md')).status,'done');}finally{Date.now=now;f.close();}
  console.log('Cockpit service: selection/focus/history, persistence merge/reload, guarded status + Undo, dirty editor, replacement, date/expiry, 9–21 progress PASS.');
})().catch(error=>{console.error(error);process.exitCode=1;});
