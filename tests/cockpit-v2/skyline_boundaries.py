"""Transient UI projections only; no schedule is saved to Markdown or preferences."""
from driver import *
E=ROOT/'skyline-straight'
assert Path(js('app.vault.adapter.basePath')).resolve()==ROOT.parent/'atlas-v1-vault'
rpc('Emulation.setDeviceMetricsOverride',{'width':1600,'height':1250,'deviceScaleFactor':1,'mobile':False})
result=js('''(()=>{
 const p=app.plugins.plugins['program-office-manual-actions'],v=app.workspace.getLeavesOfType('program-office-flow-desk')[0].view;
 const meta=app.metadataCache,originalCache=meta.getFileCache,originalState=p.cockpit.getState;
 const paths=v.rows.filter(r=>r.fm.record_type==='personal-task'&&r.fm.owner==='self'&&r.fm.status==='todo').slice(0,5).map(r=>r.path);
 if(paths.length!==5)throw Error('Expected five existing fictional tasks');
 const at=new Date();at.setHours(21,0,0,0);
 const box=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom};};
 try{
  meta.getFileCache=function(f){const c=originalCache.call(this,f);return paths.includes(f.path)?{...c,frontmatter:{...c.frontmatter,due:at.toISOString()}}:c;};
  p.cockpit.getState=()=>({...originalState(),selected:paths,history:[],focus:null});
  v.refresh();
  const beacons=[...document.querySelectorAll('.fd-timed-beacon')];
  const labels=beacons.map(b=>box(b.querySelector('.fd-beacon-title')));
  const tools=beacons.map(b=>box(b.querySelector('.fd-beacon-tools')));
  const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
  const collisionFree=labels.every((a,i)=>labels.every((b,j)=>i===j||!overlap(a,b)))&&tools.every((a,i)=>tools.every((b,j)=>i===j||!overlap(a,b)));
  const sc=document.querySelector('.fd-sky-scroll'),bounds=box(sc),chart=box(v.skyChart);
  v.plane.style.left='0%';const start=box(v.plane.querySelector('svg'));
  v.plane.style.left='100%';const end=box(v.plane.querySelector('svg'));
  return {count:beacons.length,allAtEnd:beacons.every(b=>parseFloat(b.style.left)===100),collisionFree,
   allLabelsVisible:labels.every(b=>b.top>=chart.top&&b.bottom<=chart.bottom),
   toolsInside:tools.every(b=>b.left>=bounds.left&&b.right<=bounds.right),
   planeStartVisible:start.left>=bounds.left&&start.right<=bounds.right,
   planeEndVisible:end.left>=bounds.left&&end.right<=bounds.right};
 }finally{meta.getFileCache=originalCache;p.cockpit.getState=originalState;v.refresh();v.tick();}
})()''')
assert result['count']==5,result
assert all(value is True for key,value in result.items() if key!='count'),result
rpc('Emulation.clearDeviceMetricsOverride')
(E/'boundaries.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
print('PASS: transient five coincident 21:00 beacons, labels/tools separated, aircraft visible at both endpoints; no data written.')
