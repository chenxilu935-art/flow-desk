'use strict';
// Dependency-free renderer contract checks. Native-browser visual QA remains separate.
const test=require('node:test');
const assert=require('node:assert/strict');
const {createScene}=require('./skyline-scene');

class Element {
  constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.attrs={};this.children=[];this.events={};this.textContent='';}
  setAttribute(k,v){this.attrs[k]=String(v);}
  getAttribute(k){return this.attrs[k];}
  appendChild(n){this.children.push(n);n.parent=this;return n;}
  replaceChildren(){this.children=[];}
  addEventListener(k,fn){this.events[k]=fn;}
  remove(){this.parent.children=this.parent.children.filter(n=>n!==this);}
  querySelectorAll(selector){return this.children.flatMap(n=>[
    ...((n.attrs.class||'').split(' ').includes(selector.slice(1))?[n]:[]),
    ...n.querySelectorAll(selector)
  ]);}
}
const doc={createElementNS(ns,tag){return new Element(tag,doc);}};
const row=path=>({path,name:path,fm:{}});
const pending=rows=>rows.map(row=>({row,time:null}));
const base=()=>({nowPercent:55,time:'15:40',pending:pending(['a','b','c'].map(row)),timed:[],history:[]});
const setup=(model=base(),handlers={})=>createScene(new Element('div',doc),model,handlers);
const nodes=(scene,cls)=>scene.svg.querySelectorAll('.'+cls);
const position=(scene,path)=>nodes(scene,'fd-pending-beacon').find(n=>n.getAttribute('data-path')===path).getAttribute('transform');
const noDuplicateSlots=scene=>assert.equal(new Set(nodes(scene,'fd-pending-beacon').map(n=>n.getAttribute('transform'))).size,nodes(scene,'fd-pending-beacon').length);
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function press(node,key='Enter'){
  let prevented=false,stopped=false;
  node.events.keydown({key,preventDefault(){prevented=true;},stopPropagation(){stopped=true;}});
  assert.ok(prevented&&stopped,'Keyboard activation is consumed');
}

test('active slots remain stable across 20 replacements and Undo',()=>{
  const scene=setup(),beforeB=position(scene,'b'),beforeC=position(scene,'c');
  for(let i=0;i<20;i++){
    const added=row('new'+i);
    scene.update({...base(),pending:pending([added,row('b'),row('c')])});
    const beforeAdded=position(scene,added.path);
    noDuplicateSlots(scene);
    scene.update({...base(),pending:pending([row('a'),row('b'),row('c'),added])});
    noDuplicateSlots(scene);
    assert.equal(position(scene,added.path),beforeAdded,'Undo does not displace a still-active replacement');
    assert.equal(position(scene,'b'),beforeB);
    assert.equal(position(scene,'c'),beforeC);
    scene.update(base());
    noDuplicateSlots(scene);
  }
});

test('clock ticks preserve plane, history, caption and pending node identity',()=>{
  const history=[{row:row('done'),percent:20,time:null,fresh:true}];
  const scene=setup({...base(),history}),plane=nodes(scene,'fd-now')[0],entry=nodes(scene,'fd-history-node')[0],caption=nodes(scene,'fd-history-caption')[0],pendingNode=nodes(scene,'fd-pending-beacon')[0];
  assert.match(entry.getAttribute('class'),/is-landing/);
  scene.updateNow(60,'16:12',[{...history[0],percent:21}]);
  assert.equal(nodes(scene,'fd-now')[0],plane);
  assert.equal(nodes(scene,'fd-history-node')[0],entry);
  assert.equal(nodes(scene,'fd-history-caption')[0],caption);
  assert.equal(nodes(scene,'fd-pending-beacon')[0],pendingNode);
  assert.equal(plane.getAttribute('aria-label'),'当前时间 16:12');
  assert.notEqual(entry.getAttribute('transform'),'translate(0 0)');
  scene.update({...base(),history});
  assert.doesNotMatch(nodes(scene,'fd-history-node')[0].getAttribute('class'),/is-landing/,'Refresh does not replay a fresh flag');
});

// Measure emitted rectangular hit areas through their actual SVG translation chain.
// This checks rendered geometry without copying the renderer's slot/lane algorithm.
function absoluteRect(node){
  let x=Number(node.getAttribute('x')||0),y=Number(node.getAttribute('y')||0);
  for(let parent=node.parent;parent;parent=parent.parent){
    const match=/translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(parent.getAttribute('transform')||'');
    if(match){x+=Number(match[1]);y+=Number(match[2]);}
  }
  return{x,y,right:x+Number(node.getAttribute('width')),bottom:y+Number(node.getAttribute('height'))};
}
function captionBox(beacon){
  const groups=[...beacon.querySelectorAll('.fd-beacon-title'),...beacon.querySelectorAll('.fd-beacon-tools')];
  const rects=groups.flatMap(g=>g.querySelectorAll('.fd-hit').map(absoluteRect));
  return{x:Math.min(...rects.map(r=>r.x)),y:Math.min(...rects.map(r=>r.y)),right:Math.max(...rects.map(r=>r.right)),bottom:Math.max(...rects.map(r=>r.bottom))};
}
test('five coincident timed captions and tools have nonoverlapping hit boxes',()=>{
  for(const percent of [0,30,55,100]){
    const timed=Array.from({length:5},(_,i)=>({row:row('timed'+i),percent,time:'15:40'}));
    const scene=setup({...base(),pending:[],timed}),boxes=nodes(scene,'fd-timed-beacon').map(captionBox);
    assert.equal(nodes(scene,'fd-route-axis').length,1);
    for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
      const a=boxes[i],b=boxes[j];
      assert.ok(!(a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y),`Colliding timed hit areas at ${percent}%: ${i}, ${j}`);
    }
  }
});

test('six simultaneous history nodes expand the same SVG, with the early plane fully inset',()=>{
  const history=Array.from({length:6},(_,i)=>({row:row('done'+i),percent:0,time:null}));
  const scene=setup({...base(),nowPercent:0,time:'02:04',history});
  assert.equal(scene.svg.getAttribute('viewBox'),'0 0 1200 291');
  assert.equal(scene.dimensions.height,291);
  const plane=nodes(scene,'fd-now')[0];
  assert.equal(plane.getAttribute('transform'),'translate(96 158)');
  scene.updateNow(100,'21:00',history.map((entry,i)=>({...entry,percent:i*18})));
  assert.equal(nodes(scene,'fd-now')[0],plane);
  assert.equal(scene.svg.getAttribute('viewBox'),'0 0 1200 291','Unknown history remains a sequence rather than acquiring a clock coordinate');
});

test('navigation marker and tools activate by keyboard, rejected promises reach error handler',async()=>{
  const calls=[],errors=[];
  const scene=setup(base(),{preview:r=>calls.push('preview:'+r.path),focus:r=>calls.push('focus:'+r.path),complete:()=>Promise.reject(Error('expected rejection')),remove:r=>calls.push('remove:'+r.path),error:e=>errors.push(e.message)});
  const marker=nodes(scene,'fd-beacon-marker')[0];
  assert.equal(marker.getAttribute('role'),'button');
  assert.equal(marker.getAttribute('tabindex'),'0');
  assert.equal(Number(marker.children[0].getAttribute('width')),28);
  press(marker);
  const tools=nodes(scene,'fd-pending-beacon')[0].querySelectorAll('.fd-icon-button');
  for(const action of ['focus','complete','remove']){
    const tool=tools.find(n=>n.getAttribute('data-action')===action);
    assert.ok(tool,action+' selector');
    press(tool,' ');
  }
  await settle();
  assert.deepEqual(calls,['preview:a','focus:a','remove:a']);
  assert.deepEqual(errors,['expected rejection']);
});

test('unknown history time stays auxiliary; animation uses nested caption and reduced-motion override',()=>{
  const scene=setup({...base(),history:[{row:row('unknown'),percent:10,time:null,fresh:true},{row:row('known'),percent:30,time:'11:40'}]});
  const entries=nodes(scene,'fd-history-node');
  assert.equal(entries[0].querySelectorAll('.fd-history-time')[0].textContent,'');
  assert.match(entries[0].getAttribute('aria-label'),/完成时刻未记录/);
  assert.equal(entries[1].querySelectorAll('.fd-history-time')[0].textContent,'11:40');
  const css=scene.svg.children.find(n=>n.tagName==='style').textContent;
  assert.match(css,/is-landing \.fd-history-caption\{animation:/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\).*fd-history-caption\{animation:none\}/);
  assert.match(css,/translate\(var\(--fd-land-x,0px\),var\(--fd-land-y,-20px\)\)/);
});

test('fresh history caption starts at the previous untimed beacon position',()=>{
  const model=base(),scene=setup(model),origin=position(scene,'a');
  assert.equal(origin,'translate(190 50)');
  const history=[{row:model.pending[0].row,percent:20,time:'15:40',fresh:true}];
  scene.update({...model,pending:model.pending.slice(1),history});
  const entry=nodes(scene,'fd-history-node')[0],caption=nodes(scene,'fd-history-caption')[0];
  const destination=/translate\(([-\d.]+) ([-\d.]+)\)/.exec(entry.getAttribute('transform'));
  assert.ok(Number(destination[2])>scene.dimensions.axis,'Final history location is below the time axis');
  const style=caption.getAttribute('style');
  assert.ok(style.includes(`--fd-land-x:${190-Number(destination[1])}px`));
  assert.match(style,/--fd-land-y:-165px/,'Caption starts at original airspace y50 and lands at history y215');
  scene.updateNow(56,'15:41',history);
  assert.equal(nodes(scene,'fd-history-caption')[0],caption,'Clock tick does not restart the landing');
  scene.update({...model,pending:model.pending.slice(1),history});
  assert.doesNotMatch(nodes(scene,'fd-history-node')[0].getAttribute('class'),/is-landing/);
});


test('preflight and unknown records use non-time sequences without invented 09:00 anchors',()=>{
  const entries=[{row:row('early-a'),percent:0,time:'08:10'},{row:row('early-b'),percent:0,time:'08:45'},{row:row('unknown'),percent:0,time:null}];
  const scene=setup({...base(),history:entries});
  const history=nodes(scene,'fd-history-node');
  assert.deepEqual(history.map(n=>n.getAttribute('data-phase')),['preflight','preflight','untimed']);
  assert.ok(history.every(n=>n.getAttribute('data-coordinate')==='sequence'));
  assert.ok(history.every(n=>n.querySelectorAll('.fd-history-stem').length===0));
  assert.notEqual(history[0].getAttribute('transform'),history[1].getAttribute('transform'),'Early records are distributed across the sequence band');
  assert.equal(history[0].querySelectorAll('.fd-history-time')[0].textContent,'08:10');
  assert.equal(history[2].querySelectorAll('.fd-history-time')[0].textContent,'');
  const labels=nodes(scene,'fd-airspace-label').map(n=>n.textContent);
  assert.ok(labels.includes('航前')&&labels.includes('回看'));
});

test('ordinary mixed scene remains compact and focused navigation is visibly distinct',()=>{
  const scene=setup({...base(),focus:'a',timed:[{row:row('timed'),percent:70.8,time:'17:30'}],history:[{row:row('done-a'),percent:0,time:'08:10'},{row:row('done-b'),percent:0,time:'08:45'}]});
  assert.ok(scene.dimensions.height<=260);
  assert.equal(nodes(scene,'fd-focus-ring').length,1);
  assert.equal(nodes(scene,'fd-nav-core').length,4);
  assert.ok(nodes(scene,'fd-pending-beacon').every(n=>n.querySelectorAll('.fd-beacon-time').length===0));
});


test('ordinary evening mix stays compact when the plane occupies the timed caption side',()=>{
  const scene=setup({...base(),nowPercent:87.8,time:'19:32',focus:'a',timed:[{row:row('timed'),percent:70.83,time:'17:30'}],history:[{row:row('done-a'),percent:86,time:'19:20'},{row:row('done-b'),percent:86.2,time:'19:21'}]});
  assert.equal(scene.dimensions.axis,158);
  assert.ok(scene.dimensions.height<=260);
});


test('timed demonstration name is complete with a compact ten-pixel adjacent clock gap',()=>{
  const name='下午沟通确认（演示）';
  const timed={row:{path:'timed-title',name,fm:{next_action:name}},percent:70.83,time:'17:30'};
  const scene=setup({...base(),nowPercent:87.8,time:'19:32',timed:[timed],history:[{row:row('h-a'),percent:85,time:'19:20'},{row:row('h-b'),percent:86,time:'19:21'}]});
  const beacon=nodes(scene,'fd-timed-beacon')[0],label=beacon.querySelectorAll('.fd-beacon-title')[0],time=beacon.querySelectorAll('.fd-beacon-time')[0];
  const nameNode=label.children.find(n=>n.tagName==='text');
  assert.equal(nameNode.textContent,name);
  assert.equal(label.children.find(n=>n.tagName==='title').textContent,name);
  const labelX=Number(/translate\(([-\d.]+)/.exec(label.getAttribute('transform'))[1]),timeX=Number(time.getAttribute('x'));
  const width=[...name].reduce((sum,c)=>sum+(/[^\x00-\xff]/.test(c)?14:14*.52),0);
  assert.equal(Math.abs(timeX-labelX)-width,10,'Clock is ten logical pixels from the title, not a fixed far-away column');
  assert.equal(scene.dimensions.axis,158);assert.ok(scene.dimensions.height<=260);
});

test('long timed titles use measured ellipsis and retain their complete hover and preview name',async()=>{
  const name='需要核对的非常长的沟通材料以及后续安排'.repeat(5),calls=[];
  const timed={row:{path:'long-title',name,fm:{next_action:name}},percent:70.83,time:'17:30'};
  const scene=setup({...base(),nowPercent:87.8,timed:[timed]},{preview:r=>calls.push(r.fm.next_action)});
  const beacon=nodes(scene,'fd-timed-beacon')[0],label=beacon.querySelectorAll('.fd-beacon-title')[0];
  assert.match(label.children.find(n=>n.tagName==='text').textContent,/…$/);
  assert.equal(label.children.find(n=>n.tagName==='title').textContent,name);
  assert.ok(label.getAttribute('aria-label').includes(name));
  press(label);await settle();assert.deepEqual(calls,[name]);
  assert.equal(scene.dimensions.axis,158);assert.ok(scene.dimensions.height<=260);
});


test('moving plane causes only timed caption relayout without replacing scene nodes or changing its height',()=>{
  const name='下午沟通确认（演示）';
  const timed={row:{path:'timed-moving',name,fm:{next_action:name}},percent:70.83,time:'17:30'};
  const history=[{row:row('h'),percent:0,time:null}];
  const scene=setup({...base(),nowPercent:0,time:'08:30',timed:[timed],history});
  const plane=nodes(scene,'fd-now')[0],pending=nodes(scene,'fd-pending-beacon')[0],entry=nodes(scene,'fd-history-node')[0],caption=nodes(scene,'fd-history-caption')[0],beacon=nodes(scene,'fd-timed-beacon')[0],label=beacon.querySelectorAll('.fd-beacon-title')[0],before=label.getAttribute('transform'),viewBox=scene.svg.getAttribute('viewBox'),axis=scene.dimensions.axis;
  scene.updateNow(84,'19:04',history);
  assert.equal(nodes(scene,'fd-now')[0],plane);assert.equal(nodes(scene,'fd-pending-beacon')[0],pending);assert.equal(nodes(scene,'fd-history-node')[0],entry);assert.equal(nodes(scene,'fd-history-caption')[0],caption);assert.equal(nodes(scene,'fd-timed-beacon')[0],beacon);
  assert.notEqual(label.getAttribute('transform'),before);
  assert.equal(scene.dimensions.axis,axis);assert.equal(scene.svg.getAttribute('viewBox'),viewBox);
  const box=captionBox(beacon),x=96+84/100*(1148-96),planeBox={x:x-95,y:axis-58,right:x+40,bottom:axis+7};
  assert.ok(!(box.x<planeBox.right&&box.right>planeBox.x&&box.y<planeBox.bottom&&box.bottom>planeBox.y),'Updated caption no longer intersects the moving aircraft');
  assert.equal(label.children.find(n=>n.tagName==='text').textContent,name);
});
