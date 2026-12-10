'use strict';
const {TFile,parseYaml}=require('obsidian');
const {createHash}=require('crypto');
const {win32}=require('path');
const {isDeepStrictEqual}=require('util');
const policy=require('../manual-actions/policy');
const TRIAL='d:/codexwork/program-office-workbench/tests/flight-plan-trial-vault';
const PLAN_KEYS=new Set(['planned_date','planned_time']);
const hash=text=>createHash('sha256').update(text,'utf8').digest('hex');
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
function validDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const[y,m,d]=value.split('-').map(Number),date=new Date(y,m-1,d,12);
  return y>=1000&&date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d;
}
function dateText(date){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
function shiftDay(value,delta){
  if(!validDate(value)||!Number.isSafeInteger(delta)||Math.abs(delta)>36600)throw new Error('计划日期无效。');
  const[y,m,d]=value.split('-').map(Number),date=new Date(y,m-1,d,12);
  date.setDate(date.getDate()+delta);
  const result=dateText(date);if(!validDate(result))throw new Error('计划日期超出范围。');return result;
}
function weekStart(date=new Date()){
  if(!(date instanceof Date)||!Number.isFinite(date.getTime()))throw new Error('当前日期无效。');
  const noon=new Date(date.getFullYear(),date.getMonth(),date.getDate(),12);
  return shiftDay(dateText(noon),-(noon.getDay()+6)%7);
}
function readPlan(fm){
  const date=fm.planned_date==null?null:fm.planned_date,time=fm.planned_time==null||fm.planned_time===''?null:fm.planned_time;
  if(date!==null&&!validDate(date))throw new Error('planned_date 无效，请在原始 Markdown 中核对。');
  if(time!==null&&(typeof time!=='string'||! /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)))throw new Error('planned_time 无效，请在原始 Markdown 中核对。');
  if(date===null&&time!==null)throw new Error('计划时间缺少计划日期，请在原始 Markdown 中核对。');
  return{date,time};
}
function parse(text){
  const match=/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if(!match)throw new Error('记录缺少有效 Markdown 属性。');
  const fm=parseYaml(match[1]);if(!fm||typeof fm!=='object'||Array.isArray(fm))throw new Error('记录属性格式无效。');
  return{fm,body:text.slice(match[0].length)};
}
const rest=fm=>Object.fromEntries(Object.entries(fm).filter(([key])=>!PLAN_KEYS.has(key)));

function createFlightPlanStore(plugin){
  const{vault,workspace,fileManager}=plugin.app;
  let disposed=false;
  const proposals=new WeakMap(),listeners=new Set(),refs=[];
  function assertTrial(){
    if(disposed)throw new Error('Flight Plan 已关闭。');
    const raw=typeof vault.adapter.getBasePath==='function'?vault.adapter.getBasePath():vault.adapter.basePath;
    if(typeof raw!=='string'||!win32.isAbsolute(raw)||win32.resolve(raw).replace(/\\/g,'/').replace(/\/$/,'').toLowerCase()!==TRIAL)throw new Error('Flight Plan 仅可在独立 Trial Vault 中使用。');
    plugin.assertRunning();
  }
  assertTrial();
  function managed(path){return typeof path==='string'&&policy.normalizePath(path)===path&&policy.businessKind(path,{record_type:'personal-task'})==='personal-task';}
  function eligible(path,fm){return managed(path)&&policy.businessKind(path,fm)==='personal-task'&&fm.owner==='self'&&fm.status==='todo';}
  function fileAt(path){
    assertTrial();if(!managed(path))throw new Error('此路径不属于允许安排的任务。');
    const file=vault.getAbstractFileByPath(path);
    if(!(file instanceof TFile)||file.path!==path||file.extension!=='md')throw new Error('任务已移动、删除或不在允许范围。');return file;
  }
  function clean(file,text){
    const leaves=[];
    if(typeof workspace.iterateAllLeaves==='function')workspace.iterateAllLeaves(leaf=>leaves.push(leaf));
    else if(typeof workspace.getLeavesOfType==='function')leaves.push(...workspace.getLeavesOfType('markdown'));
    else throw new Error('无法检查原生编辑器，未修改排程。');
    for(const leaf of leaves){const view=leaf.view;if(view?.file?.path!==file.path)continue;
      if(view.file!==file||view.dirty===true||(view.editor&&(typeof view.editor.getValue!=='function'||view.editor.getValue()!==text)))throw new Error('任务有未保存的编辑，请先保存后重试。');
    }
  }
  function row(file,fm){return{path:file.path,name:file.basename,fm,mtime:file.stat.mtime,plan:readPlan(fm)};}
  async function snapshot(path){
    const file=fileAt(path),revision=plugin.revision,mtime=file.stat.mtime,size=file.stat.size,text=await vault.read(file);
    assertTrial();
    if(vault.getAbstractFileByPath(path)!==file||file.path!==path||plugin.revision!==revision||file.stat.mtime!==mtime||file.stat.size!==size)throw new Error('读取时记录发生变化，请刷新。');
    const parsed=parse(text);if(!eligible(path,parsed.fm))throw new Error('只能安排当前明确属于本人的待办任务。');
    clean(file,text);
    return{path,file,text,hash:hash(text),revision,mtime,size,...parsed,plan:readPlan(parsed.fm)};
  }
  async function readWeek(start){
    assertTrial();if(!validDate(start))throw new Error('请选择有效的周一日期。');
    const[y,m,d]=start.split('-').map(Number);
    if(new Date(y,m-1,d,12).getDay()!==1)throw new Error('请选择有效的周一日期。');
    const days=Array.from({length:7},(_,i)=>shiftDay(start,i)),pool=[],planned=[],issues=[];
    for(const file of vault.getMarkdownFiles()){
      if(!managed(file.path))continue;
      const path=file.path;
      try{
        assertTrial();const text=await vault.read(file);assertTrial();
        if(vault.getAbstractFileByPath(path)!==file||file.path!==path)throw new Error('读取时记录已移动或删除。');
        // Plain source Markdown is not a typed task; mutation snapshots remain strict.
        if(!/^\uFEFF?---\r?\n/.test(text))continue;
        const{fm}=parse(text);if(!eligible(path,fm))continue;
        const item=row(file,fm);
        if(!item.plan.date)pool.push(item);else if(days.includes(item.plan.date))planned.push(item);
      }catch(error){issues.push({path,message:error.message});}
    }
    pool.sort((a,b)=>a.path.localeCompare(b.path));planned.sort((a,b)=>a.plan.date.localeCompare(b.plan.date)||(a.plan.time||'99:99').localeCompare(b.plan.time||'99:99')||a.path.localeCompare(b.path));
    assertTrial();return{weekStart:start,days,pool,planned,issues};
  }
  async function preview(path,change,expectedPlan){
    assertTrial();
    if(!change||typeof change!=='object'||Array.isArray(change)||!own(change,'date')||Object.keys(change).some(key=>key!=='date'&&key!=='time'))throw new Error('计划变更格式无效。');
    const before=await snapshot(path);
    if(expectedPlan!==undefined&&(!expectedPlan||!isDeepStrictEqual(before.plan,expectedPlan)))throw new Error('任务的计划已变化，请刷新后重新安排。');
    const date=change.date;
    if(date!==null&&!validDate(date))throw new Error('计划日期无效。');
    let time=change.time===undefined?before.plan.time:change.time===''?null:change.time;
    if(date===null){if(own(change,'time')&&time!==null&&change.time!==undefined)throw new Error('没有日期时不能设置计划时间。');time=null;}
    const after=readPlan({planned_date:date,planned_time:time});
    const proposal=Object.freeze({path,title:before.fm.next_action||before.file.basename,before:Object.freeze({...before.plan}),after:Object.freeze(after),due:before.fm.due??null});
    proposals.set(proposal,before);return proposal;
  }
  async function commit(proposal){
    assertTrial();
    const before=proposals.get(proposal);if(!before)throw new Error('变更预览已失效，请重新预览。');
    proposals.delete(proposal);
    return plugin.enqueue(async()=>{
      assertTrial();const current=await snapshot(before.path);
      if(current.file!==before.file||current.hash!==before.hash||current.revision!==before.revision||current.mtime!==before.mtime||current.size!==before.size)throw new Error('预览后记录发生变化，未覆盖新的编辑，请重新预览。');
      await fileManager.processFrontMatter(current.file,fm=>{
        assertTrial();
        if(vault.getAbstractFileByPath(current.path)!==current.file||current.file.path!==current.path||plugin.revision!==current.revision||current.file.stat.mtime!==current.mtime||current.file.stat.size!==current.size)throw new Error('写入前记录发生变化，未更新排程。');
        clean(current.file,current.text);
        if(!eligible(current.path,fm)||!isDeepStrictEqual(fm,current.fm))throw new Error('写入前任务属性发生变化，未更新排程。');
        if(proposal.after.date===null){delete fm.planned_date;delete fm.planned_time;}
        else{fm.planned_date=proposal.after.date;if(proposal.after.time===null)delete fm.planned_time;else fm.planned_time=proposal.after.time;}
      });
      assertTrial();const text=await vault.read(current.file),after=parse(text);
      if(vault.getAbstractFileByPath(current.path)!==current.file||current.file.path!==current.path||!isDeepStrictEqual(rest(after.fm),rest(before.fm))||after.body!==before.body||!isDeepStrictEqual(readPlan(after.fm),proposal.after))throw new Error('排程写入后核验未通过，请打开原始记录核对。');
      emit();return row(current.file,after.fm);
    });
  }
  function emit(){if(disposed)return;for(const fn of listeners)try{fn();}catch(error){plugin.report(error);}}
  for(const event of ['modify','create','delete','rename'])if(typeof vault.on==='function')refs.push([vault,vault.on(event,emit)]);
  function dispose(){if(disposed)return;disposed=true;listeners.clear();for(const[emitter,ref]of refs)emitter.offref?.(ref);}
  return{readWeek,preview,commit,subscribe(fn){assertTrial();listeners.add(fn);return()=>listeners.delete(fn);},dispose};
}
module.exports={createFlightPlanStore,weekStart,shiftDay};
