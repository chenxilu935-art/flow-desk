(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.FlowDeskSkyline=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const NS='http://www.w3.org/2000/svg', W=1200,H=250,LEFT=96,RIGHT=1148,AXIS=158;
  const slots=[[190,50],[580,64],[950,50],[360,90],[780,92]];
  const css=`
  .fd-skyline-scene{display:block;width:100%;min-width:900px;height:auto;overflow:visible;color:#435b65;font-family:"Microsoft YaHei UI","PingFang SC",sans-serif}
  .fd-skyline-scene text{fill:currentColor;font-size:14px;pointer-events:none}.fd-skyline-scene .fd-axis-text{fill:#83908d;font:12px Consolas,monospace}.fd-skyline-scene .fd-airspace-label{fill:#78847f;font-size:12px;letter-spacing:2px}.fd-skyline-scene [role=button]{cursor:pointer;outline:none}.fd-skyline-scene .fd-hit{fill:transparent;stroke:none}.fd-skyline-scene [role=button]:focus-visible>.fd-hit{stroke:#a36b4b;stroke-width:1;stroke-dasharray:2 3}.fd-skyline-scene .fd-beacon-dot{fill:#f8f4ec;stroke:#6e8590;stroke-width:1.2}.fd-skyline-scene .fd-nav-core{fill:#6e8590}.fd-skyline-scene .fd-nav-ticks{fill:none;stroke:#81949b;stroke-width:1}.fd-skyline-scene .fd-focus-ring{fill:none;stroke:#a36b4b;stroke-width:1;opacity:.65}.fd-skyline-scene .is-focused .fd-nav-core{fill:#a36b4b}.fd-skyline-scene .fd-beacon-title text{font-size:14px}.fd-skyline-scene .fd-beacon-time{fill:#9d6949;font:13px Georgia,serif}.fd-skyline-scene .fd-beacon.is-focused .fd-beacon-dot{fill:#f5e8d9;stroke:#a36b4b}.fd-skyline-scene .fd-beacon.is-focused .fd-beacon-title text{fill:#814a2d;font-weight:600}.fd-skyline-scene .fd-beacon-tools{opacity:0;transition:opacity 140ms}.fd-skyline-scene .fd-beacon:hover .fd-beacon-tools,.fd-skyline-scene .fd-beacon:focus-within .fd-beacon-tools{opacity:1}.fd-skyline-scene .fd-icon-button:hover .fd-hit,.fd-skyline-scene .fd-icon-button:focus-visible .fd-hit{fill:#a36b4b12}.fd-skyline-scene .fd-icon-stroke{fill:none;stroke:#866c56;stroke-width:1.3;stroke-linecap:round;stroke-linejoin:round}.fd-skyline-scene .fd-history-node text{fill:#82908a;font-size:12px}.fd-skyline-scene .fd-history-time{font-size:10px!important;fill:#929b94!important}.fd-skyline-scene .fd-history-node.is-landing .fd-history-caption{animation:fd-sky-land 680ms cubic-bezier(.22,.55,.3,1)}.fd-skyline-scene .fd-now-label{fill:#9d6949;font:15px Georgia,serif}.fd-skyline-scene .fd-route-empty text{font-size:12px;fill:#85918a}@media(hover:none){.fd-skyline-scene .fd-beacon-tools{opacity:1}}@media(prefers-reduced-motion:reduce){.fd-skyline-scene .fd-history-node.is-landing .fd-history-caption{animation:none}.fd-skyline-scene .fd-beacon-tools{transition:none}}@keyframes fd-sky-land{from{opacity:.85;transform:translate(var(--fd-land-x,0px),var(--fd-land-y,-20px))}to{opacity:1;transform:translate(0,0)}}
  `;
  const pos=p=>LEFT+Math.max(0,Math.min(100,Number(p)||0))/100*(RIGHT-LEFT);
  const title=row=>String(row?.fm?.next_action||row?.name||'未命名行动');
  const key=row=>String(row.path||row.id||row.name);
  const short=s=>[...s].length>14?[...s].slice(0,13).join('')+'…':s;
  function createScene(parent,initialModel,handlers={}){
    const doc=parent.ownerDocument,slotByPath=new Map(),historyNodes=new Map(),timedNodes=new Map();let activePositions=new Map(),previousActivePositions=new Map(),priorHistory=new Set(),priorPending=new Set(),timedPositions=new Map(),model=initialModel||{},sceneHeight=H,axis=AXIS,plane,flown,clock,historyGroup;
    function el(tag,attrs={},text,into){const n=doc.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))if(v!==undefined&&v!==null)n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;if(into)into.appendChild(n);return n;}
    const svg=el('svg',{viewBox:`0 0 ${W} ${H}`,class:'fd-skyline-scene',role:'group','aria-label':'今日航线：上方待安排空域，下方09点至21点的单一直线时间轴'});parent.appendChild(svg);
    const invoke=run=>Promise.resolve().then(run).catch(error=>handlers.error?.(error)).catch(error=>console.error(error));
    function action(into,attrs,label,run){const g=el('g',{role:'button',tabindex:'0','aria-label':label,...attrs},undefined,into);el('rect',{x:-14,y:-14,width:28,height:28,rx:3,class:'fd-hit'},undefined,g);g.addEventListener('click',e=>{e.stopPropagation();void invoke(run);});g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();void invoke(run);}});return g;}
    function tool(into,x,label,icon,run,pressed){const g=action(into,{class:'fd-icon-button','data-action':icon==='check'?'complete':icon,transform:`translate(${x} 0)`,...(pressed===undefined?{}:{'aria-pressed':String(pressed)})},label,run);if(icon==='focus'){el('circle',{cx:0,cy:0,r:5,class:'fd-icon-stroke'},undefined,g);el('path',{d:'M-9 0h5M4 0h5M0 -9v5M0 4v5',class:'fd-icon-stroke'},undefined,g);}else el('path',{d:icon==='check'?'M-6 0 -2 4 6 -5':'M-5 -5 5 5M-5 5 5 -5',class:'fd-icon-stroke'},undefined,g);return g;}
    function airliner(into){const g=el('g',{class:'fd-small-plane',transform:'translate(-85 -23) scale(.83)'},undefined,into);el('path',{d:'M5 24 2 18 9 18 20 23 72 23 87 20 Q96 20 104 25 Q110 29 101 30 L29 30 16 28Z',fill:'#f9f6ee',stroke:'#526b77','stroke-width':1.1},undefined,g);el('path',{d:'M15 25 8 6 18 7 33 25Z',fill:'#9b654b',stroke:'#775944','stroke-width':.7},undefined,g);el('path',{d:'M48 26 34 35 44 36 67 27Z',fill:'#d1d8d4',stroke:'#526b77','stroke-width':.7},undefined,g);el('path',{d:'M38 24 28 14 36 14 55 24',fill:'#e2e6e0',stroke:'#526b77','stroke-width':.6},undefined,g);el('path',{d:'M85 23 94 23 99 26 85 26Z',fill:'#526b77'},undefined,g);for(let x=31;x<80;x+=6)el('rect',{x,y:24,width:2.5,height:2,rx:.5,fill:'#526b77'},undefined,g);el('path',{d:'M9 27 88 28',fill:'none',stroke:'#a9795b','stroke-width':.7},undefined,g);}
    function historyPositions(items){
      const rows=items||[],groups=new Map(),result=[];
      for(const item of rows){const parts=typeof item.time==='string'?/^(\d{2}):(\d{2})$/.exec(item.time):null,minute=parts?Number(parts[1])*60+Number(parts[2]):null;
        const phase=minute===null?'untimed':minute<540?'preflight':minute>1260?'postflight':'flight';
        if(!groups.has(phase))groups.set(phase,[]);groups.get(phase).push(item);
      }
      let band=axis+57;
      for(const [phase,entries]of groups){
        entries.forEach((item,index)=>{const column=index%3,row=Math.floor(index/3),x=185+column*345;
          result.push({item,x,y:band+row*38,phase,anchor:phase==='flight'?pos(Math.min(item.percent,model.nowPercent)):null});
        });
        band+=Math.ceil(entries.length/3)*38;
      }
      return result;
    }
    function fitHistoryHeight(positions){const height=Math.max(H+axis-AXIS,...positions.map(item=>item.y+38));if(sceneHeight!==height){sceneHeight=height;svg.setAttribute('viewBox',`0 0 ${W} ${height}`);}}
    function historyDescription(item,phase){return`已完成：${title(item.row)}，${phase==='preflight'?'航前，':phase==='postflight'?'收航，':''}${item.time||'完成时刻未记录，位置仅表示序列'}`;}
    function renderHistory(items){
      historyGroup.replaceChildren();historyNodes.clear();
      const positions=historyPositions(items);fitHistoryHeight(positions);const labelled=new Set();
      for(const{item,x,y,phase,anchor:anchorX}of positions){
        const row=item.row,path=key(row),known=!!item.time,fresh=!priorHistory.has(path)&&(item.fresh||model.freshHistory?.has?.(path)||model.freshHistory===path);
        if(phase!=='flight'&&!labelled.has(phase)){el('text',{x:42,y:y+4,class:'fd-airspace-label'},phase==='preflight'?'航前':phase==='postflight'?'收航':'回看',historyGroup);labelled.add(phase);}
        const description=historyDescription(item,phase);
        const g=action(historyGroup,{class:'fd-history-node'+(fresh?' is-landing':''),'data-path':path,'data-time-known':String(known),'data-coordinate':phase==='flight'?'time':'sequence','data-phase':phase,transform:`translate(${x} ${y})`},description,()=>handlers.history?.(row));el('title',{},description,g);
        const stem=anchorX===null?null:el('path',{d:`M${anchorX-x} ${axis-y}v12L0 -12`,fill:'none',stroke:'#bac4bc','stroke-width':.7,class:'fd-history-stem'},undefined,g);
        const anchor=anchorX===null?null:el('circle',{cx:anchorX-x,cy:axis-y,r:2.5,fill:'#a6b3a8'},undefined,g);
        const origin=fresh&&previousActivePositions.get(path);
        const caption=el('g',{class:'fd-history-caption',...(origin?{style:`--fd-land-x:${origin.x-x}px;--fd-land-y:${origin.y-y}px;`}:{})},undefined,g);
        el('circle',{cx:0,cy:0,r:6,fill:'#f7f3eb',stroke:'#91a296','stroke-width':.8},undefined,caption);el('path',{d:'M-3 0 -1 2 3 -2',fill:'none',stroke:'#708979','stroke-width':1},undefined,caption);
        el('rect',{x:-14,y:-12,width:220,height:35,class:'fd-hit'},undefined,g);
        const name=el('text',{x:13,y:4},short(title(row)),caption);
        const time=el('text',{x:13,y:20,class:'fd-history-time'},known?item.time:'',caption);
        historyNodes.set(path,{g,stem,anchor,name,time,phase,title:g.children[1]});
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
    function measureCaption(value,size=14,weight=400){
      const node=el('text',{style:`font-size:${size}px;font-family:${size===14?'Microsoft YaHei UI, PingFang SC, sans-serif':'Georgia, serif'};font-weight:${weight}`,visibility:'hidden'},value,svg);
      const measured=typeof node.getComputedTextLength==='function'?node.getComputedTextLength():0;node.remove();
      return measured>0?measured:[...value].reduce((sum,c)=>sum+(/[^\x00-\xff]/.test(c)?size:size*.52),0);
    }
    function fitCaption(value,budget,weight){
      if(measureCaption(value,14,weight)<=budget)return value;
      const chars=[...value];while(chars.length&&measureCaption(chars.join('')+'…',14,weight)>budget)chars.pop();return chars.join('')+'…';
    }
    function layoutTimed(fixedAxis=false){
      const overlaps=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
      const previous=timedPositions;if(!fixedAxis)axis=AXIS;
      for(let attempt=0;attempt<(fixedAxis?1:8);attempt++){
        const boxes=(model.pending||[]).map(item=>{const[x,y]=slots[slotByPath.get(key(item.row))];return{x:x-14,y:y-18,w:240,h:64};});
        boxes.push({x:pos(model.nowPercent)-95,y:axis-58,w:135,h:65});timedPositions=new Map();let fitted=true;
        for(const item of model.timed||[]){const x=pos(item.percent),preferredEnd=x>RIGHT-215,timeWidth=measureCaption(item.time||'',13),weight=model.focus===key(item.row)?600:400,fullWidth=measureCaption(title(item.row),14,weight)+10+timeWidth;let chosen=null;
          // Try a complete title before reducing its pixel budget; hover/preview always retain the source name.
          for(const width of [...new Set([Math.min(fullWidth,340),Math.min(fullWidth,196)])]){
            if(chosen)break;
            const text=fitCaption(title(item.row),width-timeWidth-10,weight),nameWidth=measureCaption(text,14,weight),captionWidth=nameWidth+10+timeWidth;
            for(let lane=0;lane<8&&!chosen;lane++)for(const end of [preferredEnd,!preferredEnd]){
              const labelY=-28-lane*52,labelX=end?-16:17,hitX=end?-captionWidth-7:-7,toolX=end?-98:30;
              const minX=Math.min(labelX+Math.min(-14,hitX),toolX-14),maxX=Math.max(labelX+Math.max(14,hitX+captionWidth+14),toolX+78);
              const box={x:x+minX,y:axis+labelY-18,w:maxX-minX,h:52};
              if(box.x<8||box.x+box.w>W-8||box.y<8||boxes.some(other=>overlaps(box,other)))continue;
              chosen={labelY,end,box,text,nameWidth,timeWidth,captionWidth};break;
            }
          }
          if(!chosen){fitted=false;break;}timedPositions.set(key(item.row),chosen);boxes.push(chosen.box);
        }
        if(fitted)return true;if(fixedAxis){timedPositions=previous;return false;}axis+=52;
      }
    }

    function beacon(item,timed){const row=item.row,path=key(row);let x,y;if(timed){x=pos(item.percent);y=axis;}else [x,y]=slots[slotByPath.get(path)];
      const placement=timed?timedPositions.get(path):null;
      const end=placement?.end||false,labelX=end?-16:17,labelY=timed?placement.labelY:4;
      const focused=model.focus===path,g=el('g',{class:'fd-beacon '+(timed?'fd-timed-beacon':'fd-pending-beacon')+(focused?' is-focused':''),'data-path':path,transform:`translate(${x} ${y})`},undefined,svg);
      // Only explicit timed tasks have an anchor stem; pending navigation marks have no projection onto the time axis.
      const stem=timed?el('path',{d:`M0 0V${labelY+4}`,stroke:'#a58a6b','stroke-width':1,fill:'none'},undefined,g):null;
      const dy=timed?labelY-3:0;
      activePositions.set(path,{x,y:y+dy});
      const marker=action(g,{class:'fd-beacon-marker','data-action':'preview',transform:`translate(0 ${dy})`},`查看行动：${title(row)}`,()=>handlers.preview?.(row));
      el('path',{d:'M-9 -5 0 -10 9 -5 9 5 0 10 -9 5Z',class:'fd-beacon-dot'},undefined,marker);
      el('circle',{cx:0,cy:0,r:focused?3.5:2.3,class:'fd-nav-core'},undefined,marker);
      el('path',{d:'M-14 0h3M11 0h3M0 -15v3M0 12v3',class:'fd-nav-ticks'},undefined,marker);
      if(focused)el('circle',{cx:0,cy:0,r:17,class:'fd-focus-ring'},undefined,marker);
      const label=action(g,{class:'fd-beacon-title',transform:`translate(${labelX} ${labelY})`},`${focused?'当前焦点，':''}${timed?item.time+'，':item.outside?'航线时段外，':'未设时刻，'}${title(row)}`,()=>handlers.preview?.(row));
      const hit=el('rect',{x:timed?(end?-placement.captionWidth-7:-7):(end?-205:-7),y:-18,width:timed?placement.captionWidth+14:212,height:35,class:'fd-hit'},undefined,label);
      const name=el('text',{x:0,y:0,'text-anchor':end?'end':'start'},timed?placement.text:short(title(row)),label);let time;
      if(timed){
        el('title',{},title(row),label);el('title',{},`${item.time} · ${title(row)}`,g);
        time=el('text',{x:end?labelX-placement.nameWidth-10:labelX+placement.nameWidth+10,y:labelY,'text-anchor':end?'end':'start',class:'fd-beacon-time','data-name-gap':'10'},item.time,g);
      }
      const tools=el('g',{class:'fd-beacon-tools',transform:`translate(${end?-98:30} ${timed?labelY+20:29})`},undefined,g);
      tool(tools,0,focused?'取消焦点':'设为焦点','focus',()=>handlers.focus?.(row),focused);tool(tools,32,'完成行动','check',()=>handlers.complete?.(row));tool(tools,64,'移除航标','remove',()=>handlers.remove?.(row));
      if(timed)timedNodes.set(path,{item,g,stem,marker,label,hit,name,time,tools});
    }
    function applyTimedPlacement(path,placement){
      const node=timedNodes.get(path);if(!node)return;
      const {end,labelY}=placement,labelX=end?-16:17;
      node.stem.setAttribute('d',`M0 0V${labelY+4}`);
      node.marker.setAttribute('transform',`translate(0 ${labelY-3})`);
      node.label.setAttribute('transform',`translate(${labelX} ${labelY})`);
      node.hit.setAttribute('x',end?-placement.captionWidth-7:-7);node.hit.setAttribute('width',placement.captionWidth+14);
      node.name.textContent=placement.text;node.name.setAttribute('text-anchor',end?'end':'start');
      node.time.setAttribute('x',end?labelX-placement.nameWidth-10:labelX+placement.nameWidth+10);node.time.setAttribute('y',labelY);node.time.setAttribute('text-anchor',end?'end':'start');
      node.tools.setAttribute('transform',`translate(${end?-98:30} ${labelY+20})`);
      activePositions.set(path,{x:pos(node.item.percent),y:axis+labelY-3});
    }
    function update(next){previousActivePositions=activePositions;activePositions=new Map();model=next||{};allocateSlots();layoutTimed();timedNodes.clear();svg.replaceChildren();el('style',{},css,svg);if(model.imageURL)el('image',{href:model.imageURL,x:0,y:10,width:660,height:180,preserveAspectRatio:'xMinYMid meet',opacity:.19,'pointer-events':'none','aria-hidden':'true'},undefined,svg);
      el('text',{x:42,y:27,class:'fd-airspace-label'},'待安排',svg);
      el('line',{x1:LEFT,y1:axis,x2:RIGHT,y2:axis,stroke:'#a6b2af','stroke-width':1,class:'fd-route-axis'},undefined,svg);flown=el('line',{x1:LEFT,y1:axis,x2:pos(model.nowPercent),y2:axis,stroke:'#9d8065','stroke-width':1.15,class:'fd-route-flown'},undefined,svg);
      [9,12,15,18,21].forEach((hour,i)=>{const x=LEFT+i*(RIGHT-LEFT)/4;el('line',{x1:x,y1:axis,x2:x,y2:axis+5,stroke:'#96a6a4','stroke-width':.8},undefined,svg);el('text',{x,y:axis+22,'text-anchor':i===0?'start':i===4?'end':'middle',class:'fd-axis-text'},String(hour).padStart(2,'0')+':00',svg);});
      (model.pending||[]).forEach(item=>beacon(item,false));(model.timed||[]).forEach(item=>beacon(item,true));historyGroup=el('g',{class:'fd-history'},undefined,svg);renderHistory(model.history);plane=el('g',{class:'fd-now',role:'img','aria-label':'当前时间 '+(model.time||''),transform:`translate(${pos(model.nowPercent)} ${axis})`},undefined,svg);airliner(plane);clock=el('text',{x:-14,y:-36,'text-anchor':'middle',class:'fd-now-label'},model.time||'',plane);
    }
    function updateNow(percent,time,historyLayout){
      model.nowPercent=percent;model.time=time;
      const transform=`translate(${pos(percent)} ${axis})`;
      if(plane.getAttribute('transform')!==transform)plane.setAttribute('transform',transform);
      if(plane.getAttribute('aria-label')!=='当前时间 '+time)plane.setAttribute('aria-label','当前时间 '+time);
      if(clock.textContent!==time)clock.textContent=time;
      if(flown.getAttribute('x2')!==String(pos(percent)))flown.setAttribute('x2',pos(percent));
      const planeBox={x:pos(percent)-95,y:axis-58,w:135,h:65};
      if([...timedPositions.values()].some(({box})=>box.x<planeBox.x+planeBox.w&&box.x+box.w>planeBox.x&&box.y<planeBox.y+planeBox.h&&box.y+box.h>planeBox.y)){
        if(layoutTimed(true))for(const[path,placement]of timedPositions)applyTimedPlacement(path,placement);
      }

      if(historyLayout){model.history=historyLayout;const positions=historyPositions(historyLayout);fitHistoryHeight(positions);for(const{item,x,y}of positions){
        const node=historyNodes.get(key(item.row));if(!node)continue;
        const next=`translate(${x} ${y})`;if(node.g.getAttribute('transform')!==next)node.g.setAttribute('transform',next);
        const anchorX=item.time&&Number(item.time.slice(0,2))*60+Number(item.time.slice(3))>=540&&Number(item.time.slice(0,2))*60+Number(item.time.slice(3))<=1260?pos(Math.min(item.percent,model.nowPercent)):null;
        if(node.stem&&anchorX!==null){node.stem.setAttribute('d',`M${anchorX-x} ${axis-y}v12L0 -12`);node.anchor.setAttribute('cx',anchorX-x);node.anchor.setAttribute('cy',axis-y);}
        const known=!!item.time,value=known?item.time:'';
        if(node.time.textContent!==value){node.time.textContent=value;node.g.setAttribute('data-time-known',String(known));node.g.setAttribute('aria-label',historyDescription(item,node.phase));}

      }}
    }
    update(model);return{svg,update,updateNow,destroy(){svg.remove();},dimensions:{width:W,get height(){return sceneHeight;},get axis(){return axis;}}};
  }
  return{createScene};
});
