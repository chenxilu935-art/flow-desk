'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Module=require('module');
class TFile{constructor(path){this.path=path;this.extension='md';this.basename=path.split('/').pop().slice(0,-3);this.stat={mtime:1,size:0};}}
const originalLoad=Module._load;
Module._load=function(name,...args){return name==='obsidian'?{TFile,parseYaml:JSON.parse}:originalLoad.call(this,name,...args);};
const{createFlightPlanStore,weekStart,shiftDay}=require('./flight-plan-store');
Module._load=originalLoad;
const encode=(fm,body='Original body\n[[records/Case]]\n')=>'---\n'+JSON.stringify(fm)+'\n---\n'+body;
const decode=text=>JSON.parse(/^---\n([\s\S]*?)\n---/.exec(text)[1]);
const fields=()=>({record_type:'personal-task',owner:'self',status:'todo',next_action:'Prepare material',due:'2026-12-31',related_case:'[[records/Case]]',related_project:'[[records/Project]]',source:['user'],last_verified:'2026-12-01',custom:{retain:['all',2]}});
function fixture(){
  const files=new Map(),texts=new Map(),events=new Map(),leaves=[];
  let store,writes=0,nativeBefore=null,nativeFail=false;
  const plugin={revision:0,running:true,pending:Promise.resolve(),errors:[],assertRunning(){if(!this.running)throw Error('Stopped');},enqueue(action){const run=this.pending.then(()=>{this.assertRunning();return action();});this.pending=run.catch(()=>{});return run;},report(error){this.errors.push(error);}};
  const vault={adapter:{basePath:'D:\\CodexWork\\Program-Office-Workbench\\tests\\flight-plan-trial-vault'},getAbstractFileByPath:path=>files.get(path)||null,getMarkdownFiles:()=>[...files.values()],async read(file){if(files.get(file.path)!==file)throw Error('Missing');return texts.get(file.path);},on(event,fn){const ref={event,fn};if(!events.has(event))events.set(event,new Set());events.get(event).add(ref);return ref;},offref(ref){events.get(ref.event)?.delete(ref);}};
  function notify(event){for(const ref of events.get(event)||[])ref.fn();}
  function edit(path,fm,body){const file=files.get(path);texts.set(path,encode(fm,body));file.stat.mtime++;file.stat.size=Buffer.byteLength(texts.get(path));plugin.revision++;notify('modify');}
  plugin.app={vault,workspace:{iterateAllLeaves(fn){leaves.forEach(fn);}},fileManager:{async processFrontMatter(file,callback){if(nativeFail)throw Error('Disk unavailable');nativeBefore?.();nativeBefore=null;const text=texts.get(file.path),fm=decode(text),body=text.slice(text.indexOf('\n---\n')+5);callback(fm);writes++;edit(file.path,fm,body);}}};
  function put(path='records/T.md',fm=fields(),body){const file=new TFile(path);files.set(path,file);texts.set(path,encode(fm,body));file.stat.size=Buffer.byteLength(texts.get(path));return file;}
  const file=put();
  return{plugin,vault,files,texts,file,leaves,put,edit,notify,get writes(){return writes;},get fm(){return decode(texts.get(file.path));},start(){store=createFlightPlanStore(plugin);return store;},get store(){return store;},set beforeNative(fn){nativeBefore=fn;},set failNative(value){nativeFail=value;},close(){store?.dispose();}};
}

test('local-noon week arithmetic handles Sunday, leap days, year and DST boundaries',()=>{
  assert.equal(weekStart(new Date(2026,11,13,0,10)),'2026-12-07');
  assert.equal(weekStart(new Date(2027,0,1,23,59)),'2026-12-28');
  assert.equal(shiftDay('2024-02-28',1),'2024-02-29');
  assert.equal(shiftDay('2024-02-29',1),'2024-03-01');
  assert.equal(shiftDay('2026-03-07',2),'2026-03-09');
  assert.equal(shiftDay('2026-10-31',2),'2026-11-02');
  assert.throws(()=>shiftDay('2025-02-29',1));assert.throws(()=>shiftDay('2026-13-01',1));
  assert.throws(()=>shiftDay('2026-12-01',.5));assert.throws(()=>weekStart(new Date('invalid')));
});
test('preview writes nothing; commit preserves due, all other fields and exact body',async()=>{
  const f=fixture(),s=f.start(),body=f.texts.get(f.file.path).split('\n---\n')[1],before=f.fm;
  try{
    const p=await s.preview(f.file.path,{date:'2026-12-10',time:'09:30'});
    assert.equal(f.writes,0);assert.deepEqual(p.before,{date:null,time:null});assert.deepEqual(p.after,{date:'2026-12-10',time:'09:30'});assert.equal(p.due,before.due);
    const row=await s.commit(p);assert.deepEqual(row.plan,p.after);assert.equal(f.writes,1);
    assert.deepEqual((await s.readWeek('2026-12-07')).planned[0].plan,p.after,'Immediate reads use disk facts rather than lagging metadata');
    const{planned_date,planned_time,...other}=f.fm;assert.deepEqual(other,before);
    assert.equal(f.texts.get(f.file.path).split('\n---\n')[1],body);
    await assert.rejects(s.commit(p),/失效/);
  }finally{f.close();}
});
test('cross-day move preserves optional time; explicit clear and unschedule delete only plan keys',async()=>{
  const f=fixture();f.edit(f.file.path,{...f.fm,planned_date:'2026-12-10',planned_time:'17:30'});const s=f.start();
  try{
    let p=await s.preview(f.file.path,{date:'2026-12-11'});assert.equal(p.after.time,'17:30');await s.commit(p);
    p=await s.preview(f.file.path,{date:'2026-12-12',time:''});await s.commit(p);assert.equal(f.fm.planned_date,'2026-12-12');assert.ok(!('planned_time'in f.fm));
    p=await s.preview(f.file.path,{date:'2026-12-12',time:'08:15'});await s.commit(p);
    p=await s.preview(f.file.path,{date:null});assert.deepEqual(p.after,{date:null,time:null});await s.commit(p);assert.ok(!('planned_date'in f.fm));assert.ok(!('planned_time'in f.fm));assert.equal(f.fm.due,'2026-12-31');
  }finally{f.close();}
});
test('real dates and strict HH:mm reject invalid and orphan time values',async()=>{
  const f=fixture(),s=f.start();try{
    for(const change of [{date:'2025-02-29'},{date:'2026-12-10',time:'24:00'},{date:'2026-12-10',time:'9:30'},{date:'2026-12-10',time:'10:60'},{date:'2026-12-10',time:'09:30:00'},{date:null,time:'09:00'},{date:'2026-12-10',time:15},{date:'2026-12-10',due:'2027-01-01'}])await assert.rejects(s.preview(f.file.path,change));
    assert.equal(f.writes,0);
  }finally{f.close();}
});
test('week pool is globally unscheduled; malformed plans become issues and are never guessed',async()=>{
  const f=fixture();f.put('records/This.md',{...fields(),planned_date:'2026-12-10',planned_time:'17:30'});
  f.put('records/OtherWeek.md',{...fields(),planned_date:'2026-12-20'});
  f.put('records/Invalid.md',{...fields(),planned_date:'2026-02-30'});
  f.put('records/Orphan.md',{...fields(),planned_time:'10:00'});
  f.put('records/Done.md',{...fields(),status:'done',planned_date:'2026-12-10'});
  f.put('records/OtherOwner.md',{...fields(),owner:'department'});
  f.put('records/Case.md',{record_type:'case',owner:'self',status:'todo'});
  f.put('records/docs/Protected.md',fields());const s=f.start();
  try{
    const v=await s.readWeek('2026-12-07');assert.deepEqual(v.days,['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13']);
    assert.deepEqual(v.pool.map(r=>r.path),['records/T.md']);assert.deepEqual(v.planned.map(r=>r.path),['records/This.md']);assert.deepEqual(v.issues.map(r=>r.path),['records/Invalid.md','records/Orphan.md']);
    await assert.rejects(s.readWeek('2026-12-08'),/周一/);await assert.rejects(s.preview('records/Invalid.md',{date:null}));assert.equal(f.writes,0);
  }finally{f.close();}
});
test('ordinary source Markdown is skipped while typed task plan errors and strict previews remain enforced',async()=>{
  const f=fixture(),source='records/Source-Synthetic.md',plain='# Fictional source evidence\nNo task frontmatter.\n';
  f.put(source,{});f.texts.set(source,plain);f.files.get(source).stat.size=Buffer.byteLength(plain);
  f.put('records/InvalidTime.md',{...fields(),planned_date:'2026-12-10',planned_time:'27:30'});
  f.put('records/InvalidDate.md',{...fields(),planned_date:'2026-02-30'});
  const s=f.start();try{
    const result=await s.readWeek('2026-12-07');
    assert.deepEqual(result.pool.map(r=>r.path),['records/T.md']);assert.deepEqual(result.planned,[]);
    assert.deepEqual(result.issues.map(r=>r.path),['records/InvalidTime.md','records/InvalidDate.md']);
    await assert.rejects(s.preview(source,{date:'2026-12-10'}),/Markdown 属性/);
    await assert.rejects(s.preview('records/InvalidTime.md',{date:'2026-12-10'}),/planned_time/);
    assert.equal(f.texts.get(source),plain);assert.equal(f.writes,0);
  }finally{f.close();}
});
test('eligibility, protected paths and Trial canonical path are independently enforced',async()=>{
  const f=fixture();f.vault.adapter.basePath='D:\\Obsidian\\OB';assert.throws(()=>f.start(),/Trial/);
  f.vault.adapter.basePath='D:/CODEXWORK/Program-Office-Workbench/tests/flight-plan-trial-vault/';const s=f.start();
  try{
    for(const path of ['../records/T.md','records/../T.md','records/docs/T.md','/records/T.md','records\\T.md'])await assert.rejects(s.preview(path,{date:'2026-12-10'}));
    f.edit(f.file.path,{...f.fm,owner:'other'});await assert.rejects(s.preview(f.file.path,{date:'2026-12-10'}),/本人/);
    f.edit(f.file.path,{...f.fm,owner:'self',status:'waiting'});await assert.rejects(s.preview(f.file.path,{date:'2026-12-10'}),/本人/);
    f.vault.adapter.basePath='D:/Obsidian/OB';await assert.rejects(s.readWeek('2026-12-07'),/Trial/);
  }finally{f.close();}
});
test('stale expected plan, dirty editor and unsaved editor text prevent previews or commits',async()=>{
  const f=fixture(),s=f.start();try{
    await assert.rejects(s.preview(f.file.path,{date:'2026-12-10'},{date:'2026-12-11',time:null}),/已变化/);
    f.leaves.push({view:{file:f.file,dirty:true}});await assert.rejects(s.preview(f.file.path,{date:'2026-12-10'}),/未保存/);
    f.leaves.length=0;const p=await s.preview(f.file.path,{date:'2026-12-10'});
    f.leaves.push({view:{file:f.file,editor:{getValue:()=>f.texts.get(f.file.path)+'unsaved'}}});await assert.rejects(s.commit(p),/未保存/);assert.equal(f.writes,0);
  }finally{f.close();}
});
test('hash/revision/identity changes after preview reject without overwriting subsequent edits',async()=>{
  for(const race of ['body','due','identity','mtime']){
    const f=fixture(),s=f.start();try{
      const p=await s.preview(f.file.path,{date:'2026-12-10'});
      if(race==='body')f.edit(f.file.path,f.fm,'Newer body\n');
      if(race==='due')f.edit(f.file.path,{...f.fm,due:'2027-01-05'});
      if(race==='identity')f.put(f.file.path,f.fm);
      if(race==='mtime')f.file.stat.mtime++;
      await assert.rejects(s.commit(p),/变化/);assert.equal(f.writes,0);await assert.rejects(s.commit(p),/失效/);
      if(race==='due')assert.equal(f.fm.due,'2027-01-05');
    }finally{f.close();}
  }
});
test('native callback rechecks the snapshot and failed writes cannot reuse proposals',async()=>{
  const f=fixture(),s=f.start();try{
    const p=await s.preview(f.file.path,{date:'2026-12-10'});
    f.beforeNative=()=>f.edit(f.file.path,{...f.fm,due:'2027-03-01'});
    await assert.rejects(s.commit(p),/变化/);assert.equal(f.writes,0);assert.equal(f.fm.due,'2027-03-01');
    const q=await s.preview(f.file.path,{date:'2026-12-10'});f.failNative=true;await assert.rejects(s.commit(q),/Disk/);await assert.rejects(s.commit(q),/失效/);assert.equal(f.writes,0);
  }finally{f.close();}
});
test('two confirmed proposals serialize; second stale proposal cannot overwrite first',async()=>{
  const f=fixture(),s=f.start();try{
    const a=await s.preview(f.file.path,{date:'2026-12-10'}),b=await s.preview(f.file.path,{date:'2026-12-11'});
    const result=await Promise.allSettled([s.commit(a),s.commit(b)]);assert.equal(result[0].status,'fulfilled');assert.equal(result[1].status,'rejected');assert.equal(f.fm.planned_date,'2026-12-10');assert.equal(f.writes,1);
  }finally{f.close();}
});
test('subscriptions detach and disposal rejects pending proposals without writing',async()=>{
  const f=fixture(),s=f.start();let count=0;const off=s.subscribe(()=>count++);
  const p=await s.preview(f.file.path,{date:'2026-12-10'});f.notify('rename');assert.equal(count,1);off();f.notify('modify');assert.equal(count,1);
  s.dispose();f.notify('modify');assert.equal(count,1);await assert.rejects(s.commit(p),/关闭/);assert.equal(f.writes,0);
});
