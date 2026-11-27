'use strict';
// Display-only mapping: no fields are created and no dates are inferred from prose.
const minuteOf = date => date.getHours()*60+date.getMinutes()+date.getSeconds()/60;
const percent = minute => Math.max(0,Math.min(100,(minute-540)/720*100));
const sameDay = (a,b) => a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate();
const clock = minute => `${String(Math.floor(minute/60)).padStart(2,'0')}:${String(Math.floor(minute%60)).padStart(2,'0')}`;
function explicitMinute(value,now) {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value))return null;
  const date=new Date(value);
  if(!Number.isFinite(date.getTime())||!sameDay(date,now))return null;
  return minuteOf(date);
}
function skylineLayout(rows,state,now=new Date(),observed={}) {
  const byPath=new Map(rows.map(row=>[row.path,row]));
  const result={nowPercent:percent(minuteOf(now)),timed:[],pending:[],history:[]};
  for(const path of state.selected||[]) {
    const row=byPath.get(path);
    if(!row||row.fm.record_type!=='personal-task'||row.fm.owner!=='self'||row.fm.status!=='todo')continue;
    const minute=explicitMinute(row.fm.due,now);
    if(minute!==null&&minute>=540&&minute<=1260)result.timed.push({row,percent:percent(minute),time:clock(minute)});
    else result.pending.push({row,time:minute===null?null:clock(minute),outside:minute!==null});
  }
  const done=(state.history||[]).map(path=>byPath.get(path)).filter(row=>row&&row.fm.record_type==='personal-task'&&row.fm.owner==='self'&&row.fm.status==='done');
  done.forEach((row,index)=>{
    const exact=observed[row.path],known=Number.isFinite(exact)&&exact>=0&&exact<1440&&exact<=minuteOf(now);
    // Unknown timestamps are an explicitly marked sequence behind now, not event times.
    const position=known?percent(exact):result.nowPercent*(index+1)/(done.length+1);
    result.history.push({row,percent:Math.min(position,result.nowPercent),time:known?clock(exact):null});
  });
  result.timed.sort((a,b)=>a.percent-b.percent);
  return result;
}
module.exports={skylineLayout,explicitMinute,percent,minuteOf};
