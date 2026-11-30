(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.FlowDeskSkyline=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const NS='http://www.w3.org/2000/svg', W=1200,H=440,LEFT=96,RIGHT=1148,AXIS=310;
  const slots=[[235,83],[616,157],[969,78],[335,171],[916,175]];
  const css=`
  .fd-skyline-scene{display:block;width:100%;min-width:900px;height:auto;overflow:visible;color:#435b65;font-family:"Microsoft YaHei UI","PingFang SC",sans-serif}
  .fd-skyline-scene text{fill:currentColor;font-size:14px;pointer-events:none}.fd-skyline-scene .fd-axis-text{fill:#83908d;font:12px Consolas,monospace}.fd-skyline-scene .fd-airspace-label{fill:#78847f;font-size:12px;letter-spacing:2px}.fd-skyline-scene [role=button]{cursor:pointer;outline:none}.fd-skyline-scene .fd-hit{fill:transparent;stroke:none}.fd-skyline-scene [role=button]:focus-visible>.fd-hit{stroke:#a36b4b;stroke-width:1;stroke-dasharray:2 3}.fd-skyline-scene .fd-beacon-dot{fill:#f7f3eb;stroke:#8b725a;stroke-width:1.2}.fd-skyline-scene .fd-beacon-title text{font-size:14px}.fd-skyline-scene .fd-beacon-time{fill:#9d6949;font:13px Georgia,serif}.fd-skyline-scene .fd-beacon.is-focused .fd-beacon-dot{fill:#a36b4b;stroke:#a36b4b}.fd-skyline-scene .fd-beacon.is-focused .fd-beacon-title text{fill:#915d3e}.fd-skyline-scene .fd-beacon-tools{opacity:0;transition:opacity 140ms}.fd-skyline-scene .fd-beacon:hover .fd-beacon-tools,.fd-skyline-scene .fd-beacon:focus-within .fd-beacon-tools{opacity:1}.fd-skyline-scene .fd-icon-button:hover .fd-hit,.fd-skyline-scene .fd-icon-button:focus-visible .fd-hit{fill:#a36b4b12}.fd-skyline-scene .fd-icon-stroke{fill:none;stroke:#866c56;stroke-width:1.3;stroke-linecap:round;stroke-linejoin:round}.fd-skyline-scene .fd-history-node text{fill:#82908a;font-size:12px}.fd-skyline-scene .fd-history-time{font-size:10px!important;fill:#929b94!important}.fd-skyline-scene .fd-history-node.is-landing .fd-history-caption{animation:fd-sky-land 450ms ease-out}.fd-skyline-scene .fd-now-label{fill:#9d6949;font:15px Georgia,serif}.fd-skyline-scene .fd-route-empty text{font-size:12px;fill:#85918a}@media(hover:none){.fd-skyline-scene .fd-beacon-tools{opacity:1}}@media(prefers-reduced-motion:reduce){.fd-skyline-scene .fd-history-node.is-landing .fd-history-caption{animation:none}.fd-skyline-scene .fd-beacon-tools{transition:none}}@keyframes fd-sky-land{from{opacity:0;transform:translate(var(--fd-land-x,0px),var(--fd-land-y,-20px))}to{opacity:1;transform:translate(0,0)}}
  `;
  const pos=p=>LEFT+Math.max(0,Math.min(100,Number(p)||0))/100*(RIGHT-LEFT);
  const title=row=>String(row?.fm?.next_action||row?.name||'未命名行动');
  const key=row=>String(row.path||row.id||row.name);
  const short=s=>[...s].length>14?[...s].slice(0,13).join('')+'…':s;
  function createScene(parent,initialModel,handlers={}){
    const doc=parent.ownerDocument,slotByPath=new Map(),historyNodes=new Map();let activePositions=new Map(),previousActivePositions=new Map(),priorHistory=new Set(),priorPending=new Set(),timedPositions=new Map(),model=initialModel||{},sceneHeight=H,plane,flown,clock,historyGroup;
    function el(tag,attrs={},text,into){const n=doc.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))if(v!==undefined&&v!==null)n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;if(into)into.appendChild(n);return n;}
    const svg=el('svg',{viewBox:`0 0 ${W} ${H}`,class:'fd-skyline-scene',role:'group','aria-label':'今日航线：上方待安排空域，下方09点至21点的单一直线时间轴'});parent.appendChild(svg);
    const invoke=run=>Promise.resolve().then(run).catch(error=>handlers.error?.(error)).catch(error=>console.error(error));
    function action(into,attrs,label,run){const g=el('g',{role:'button',tabindex:'0','aria-label':label,...attrs},undefined,into);el('rect',{x:-14,y:-14,width:28,height:28,rx:3,class:'fd-hit'},undefined,g);g.addEventListener('click',e=>{e.stopPropagation();void invoke(run);});g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();void invoke(run);}});return g;}
    function tool(into,x,label,icon,run,pressed){const g=action(into,{class:'fd-icon-button','data-action':icon==='check'?'complete':icon,transform:`translate(${x} 0)`,...(pressed===undefined?{}:{'aria-pressed':String(pressed)})},label,run);if(icon==='focus'){el('circle',{cx:0,cy:0,r:5,class:'fd-icon-stroke'},undefined,g);el('path',{d:'M-9 0h5M4 0h5M0 -9v5M0 4v5',class:'fd-icon-stroke'},undefined,g);}else el('path',{d:icon==='check'?'M-6 0 -2 4 6 -5':'M-5 -5 5 5M-5 5 5 -5',class:'fd-icon-stroke'},undefined,g);return g;}
    function airliner(into){const g=el('g',{class:'fd-small-plane',transform:'translate(-85 -23) scale(.83)'},undefined,into);el('path',{d:'M5 24 2 18 9 18 20 23 72 23 87 20 Q96 20 104 25 Q110 29 101 30 L29 30 16 28Z',fill:'#f9f6ee',stroke:'#526b77','stroke-width':1.1},undefined,g);el('path',{d:'M15 25 8 6 18 7 33 25Z',fill:'#9b654b',stroke:'#775944','stroke-width':.7},undefined,g);el('path',{d:'M48 26 34 35 44 36 67 27Z',fill:'#d1d8d4',stroke:'#526b77','stroke-width':.7},undefined,g);el('path',{d:'M38 24 28 14 36 14 55 24',fill:'#e2e6e0',stroke:'#526b77','stroke-width':.6},undefined,g);el('path',{d:'M85 23 94 23 99 26 85 26Z',fill:'#526b77'},undefined,g);for(let x=31;x<80;x+=6)el('rect',{x,y:24,width:2.5,height:2,rx:.5,fill:'#526b77'},undefined,g);el('path',{d:'M9 27 88 28',fill:'none',stroke:'#a9795b','stroke-width':.7},undefined,g);}
    function historyPositions(items){const placed=[];return(items||[]).map(item=>{const x=pos(Math.min(item.percent,model.nowPercent));let lane=0;while(placed.some(p=>p.lane===lane&&Math.abs(p.x-x)<175))lane++;placed.push({x,lane});return{item,x,y:AXIS+44+lane*30};});}
    function fitHistoryHeight(positions){const height=Math.max(H,...positions.map(item=>item.y+45));if(sceneHeight!==height){sceneHeight=height;svg.setAttribute('viewBox',`0 0 ${W} ${height}`);}}
    function renderHistory(items){
      historyGroup.replaceChildren();historyNodes.clear();
      const positions=historyPositions(items);fitHistoryHeight(positions);
      for(const{item,x,y}of positions){
        const row=item.row,path=key(row),known=!!item.time,fresh=!priorHistory.has(path)&&(item.fresh||model.freshHistory?.has?.(path)||model.freshHistory===path);
        const description=`已完成：${title(row)}，${known?item.time:'完成时刻未记录，位置仅表示序列'}`;
        const g=action(historyGroup,{class:'fd-history-node'+(fresh?' is-landing':''),'data-path':path,'data-time-known':String(known),transform:`translate(${x} ${y})`},description,()=>handlers.history?.(row));el('title',{},description,g);
        const stem=el('path',{d:`M0 ${AXIS-y}V-12`,fill:'none',stroke:'#aab4aa','stroke-width':.8},undefined,g);
        const anchor=el('circle',{cx:0,cy:AXIS-y,r:3,fill:'#a6b3a8'},undefined,g);
        const origin=fresh&&previousActivePositions.get(path);
        const caption=el('g',{class:'fd-history-caption',...(origin?{style:`--fd-land-x:${origin.x-x}px;--fd-land-y:${origin.y-y}px;`}:{})},undefined,g);
        el('circle',{cx:0,cy:0,r:6,fill:'#f7f3eb',stroke:'#a1afa4','stroke-width':.8},undefined,caption);el('path',{d:'M-3 0 -1 2 3 -2',fill:'none',stroke:'#879b8c','stroke-width':1},undefined,caption);
        const end=x>RIGHT-160;el('rect',{x:end?-168:-14,y:-12,width:182,height:45,class:'fd-hit'},undefined,g);
        const name=el('text',{x:end?-12:12,y:4,'text-anchor':end?'end':'start'},short(title(row)),caption);
        const time=el('text',{x:end?-12:12,y:21,'text-anchor':end?'end':'start',class:'fd-history-time'},known?item.time:'',caption);
        historyNodes.set(path,{g,stem,anchor,name,time,end});
      }
      priorHistory=new Set((items||[]).map(item=>key(item.row)));
    }
    function allocateSlots(){
      const active=(model.pending||[]).map(item=>key(item.row)),used=new Set();
      // Reserve returning/active paths first. Removed paths remain remembered, but do not occupy a slot.
      for(const path of [...active].sort((a,b)=>Number(priorPending.has(b))-Number(priorPending.has(a)))){const slot=slotByPath.get(path);if(slot!==undefined&&slot<slots.length&&!used.has(slot))used.add(slot);else slotByPath.delete(path);}
      for(const path of active)if(!slotByPath.has(path)){const slot=slots.findIndex((_,i)=>!used.has(i));if(slot<0)throw new RangeError('Skyline supports at most five pending beacons');slotByPath.set(path,slot);used.add(slot);}
      priorPending=new Set(active);
    }
    function layoutTimed(){
      const boxes=(model.pending||[]).map(item=>{const[x,y]=slots[slotByPath.get(key(item.row))];return{x:x-8,y:y-18,w:235,h:64};});
      boxes.push({x:pos(model.nowPercent)-95,y:AXIS-58,w:135,h:65});
      const overlaps=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
      timedPositions=new Map();
      for(const item of model.timed||[]){const x=pos(item.percent),preferredEnd=x>RIGHT-215;let chosen=null;
        for(let lane=0;lane<6&&!chosen;lane++)for(const end of [preferredEnd,!preferredEnd]){
          const labelY=-28-lane*52,box={x:end?x-221:x+10,y:AXIS+labelY-18,w:220,h:51};
          if(box.x<8||box.x+box.w>W-8||boxes.some(other=>overlaps(box,other)))continue;
          chosen={labelY,end,box};break;
        }
        // Maximum five active actions have six available caption bands; retain a bounded fallback for dense legacy data.
        chosen??={labelY:-28-5*52,end:preferredEnd,box:{x:preferredEnd?x-221:x+10,y:4,w:220,h:51}};
        timedPositions.set(key(item.row),chosen);boxes.push(chosen.box);
      }
    }

    function beacon(item,timed){const row=item.row,path=key(row);let x,y;if(timed){x=pos(item.percent);y=AXIS;}else [x,y]=slots[slotByPath.get(path)];
      const placement=timed?timedPositions.get(path):null;
      const end=placement?.end||false,labelX=end?-16:17,labelY=timed?placement.labelY:4;
      const focused=model.focus===path,g=el('g',{class:'fd-beacon '+(timed?'fd-timed-beacon':'fd-pending-beacon')+(focused?' is-focused':''),'data-path':path,transform:`translate(${x} ${y})`},undefined,svg);
      // Only explicit timed tasks have an anchor stem; pending navigation marks have no projection onto the time axis.
      if(timed)el('path',{d:`M0 0V${labelY+4}`,stroke:'#a58a6b','stroke-width':1,fill:'none'},undefined,g);
      const dy=timed?labelY-3:0;
      activePositions.set(path,{x,y:y+dy});
      const marker=action(g,{class:'fd-beacon-marker','data-action':'preview',transform:`translate(0 ${dy})`},`查看行动：${title(row)}`,()=>handlers.preview?.(row));
      el('path',{d:'M0 -7 7 0 0 7 -7 0Z',class:'fd-beacon-dot'},undefined,marker);
      const label=action(g,{class:'fd-beacon-title',transform:`translate(${labelX} ${labelY})`},`${focused?'当前焦点，':''}${timed?item.time+'，':item.outside?'航线时段外，':'未设时刻，'}${title(row)}`,()=>handlers.preview?.(row));
      el('rect',{x:end?-205:-7,y:-18,width:212,height:35,class:'fd-hit'},undefined,label);el('text',{x:0,y:0,'text-anchor':end?'end':'start'},timed?short(title(row)).slice(0,9):short(title(row)),label);
      if(timed)el('text',{x:end?labelX-151:labelX+139,y:labelY,'text-anchor':end?'end':'start',class:'fd-beacon-time'},item.time,g);
      const tools=el('g',{class:'fd-beacon-tools',transform:`translate(${end?-98:30} ${timed?labelY+20:29})`},undefined,g);
      tool(tools,0,focused?'取消焦点':'设为焦点','focus',()=>handlers.focus?.(row),focused);tool(tools,32,'完成行动','check',()=>handlers.complete?.(row));tool(tools,64,'移除航标','remove',()=>handlers.remove?.(row));
    }
    function update(next){previousActivePositions=activePositions;activePositions=new Map();model=next||{};allocateSlots();layoutTimed();svg.replaceChildren();el('style',{},css,svg);if(model.imageURL)el('image',{href:model.imageURL,x:0,y:165,width:630,height:265,preserveAspectRatio:'xMinYMid meet',opacity:.42,'pointer-events':'none','aria-hidden':'true'},undefined,svg);
      // Open corners describe an untimed airspace, never a second horizontal axis or a closed panel.
      el('path',{d:'M68 76V48H91M1110 48h23v28M68 178v22h23M1110 200h23v-22',stroke:'#9fa99b','stroke-width':.8,fill:'none',opacity:.6,'aria-hidden':'true'},undefined,svg);el('text',{x:69,y:31,class:'fd-airspace-label'},'待安排',svg);
      el('line',{x1:LEFT,y1:AXIS,x2:RIGHT,y2:AXIS,stroke:'#a6b2af','stroke-width':1,class:'fd-route-axis'},undefined,svg);flown=el('line',{x1:LEFT,y1:AXIS,x2:pos(model.nowPercent),y2:AXIS,stroke:'#9d8065','stroke-width':1.15,class:'fd-route-flown'},undefined,svg);
      [9,12,15,18,21].forEach((hour,i)=>{const x=LEFT+i*(RIGHT-LEFT)/4;el('line',{x1:x,y1:AXIS,x2:x,y2:AXIS+5,stroke:'#96a6a4','stroke-width':.8},undefined,svg);el('text',{x,y:AXIS+22,'text-anchor':i===0?'start':i===4?'end':'middle',class:'fd-axis-text'},String(hour).padStart(2,'0')+':00',svg);});
      (model.pending||[]).forEach(item=>beacon(item,false));(model.timed||[]).forEach(item=>beacon(item,true));historyGroup=el('g',{class:'fd-history'},undefined,svg);renderHistory(model.history);plane=el('g',{class:'fd-now',role:'img','aria-label':'当前时间 '+(model.time||''),transform:`translate(${pos(model.nowPercent)} ${AXIS})`},undefined,svg);airliner(plane);clock=el('text',{x:-14,y:-36,'text-anchor':'middle',class:'fd-now-label'},model.time||'',plane);
    }
    function updateNow(percent,time,historyLayout){
      model.nowPercent=percent;model.time=time;
      const transform=`translate(${pos(percent)} ${AXIS})`;
      if(plane.getAttribute('transform')!==transform)plane.setAttribute('transform',transform);
      if(plane.getAttribute('aria-label')!=='当前时间 '+time)plane.setAttribute('aria-label','当前时间 '+time);
      if(clock.textContent!==time)clock.textContent=time;
      if(flown.getAttribute('x2')!==String(pos(percent)))flown.setAttribute('x2',pos(percent));
      if(historyLayout){model.history=historyLayout;const positions=historyPositions(historyLayout);fitHistoryHeight(positions);for(const{item,x,y}of positions){
        const node=historyNodes.get(key(item.row));if(!node)continue;
        const next=`translate(${x} ${y})`;if(node.g.getAttribute('transform')!==next){node.g.setAttribute('transform',next);node.stem.setAttribute('d',`M0 ${AXIS-y}V-12`);node.anchor.setAttribute('cy',AXIS-y);}
        const known=!!item.time,value=known?item.time:'';
        if(node.time.textContent!==value){node.time.textContent=value;node.g.setAttribute('data-time-known',String(known));node.g.setAttribute('aria-label',`已完成：${title(item.row)}，${known?item.time:'完成时刻未记录，位置仅表示序列'}`);}
      }}
    }
    update(model);return{svg,update,updateNow,destroy(){svg.remove();},dimensions:{width:W,get height(){return sceneHeight;},axis:AXIS}};
  }
  return{createScene};
});
