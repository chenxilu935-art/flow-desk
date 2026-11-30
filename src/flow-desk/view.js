'use strict';
const {ItemView, Notice, setIcon, Menu, Modal, FuzzySuggestModal, MarkdownRenderer, Component} = require('obsidian');
const records = require('./records');
const {createCockpit, flightProgress} = require('./cockpit');
const {skylineLayout,minuteOf} = require('./skyline-layout');
const TYPE = 'program-office-flow-desk';
const STATUS = {todo:'待办',waiting:'等待中',paused:'已暂停',done:'已完成',open:'处理中',resolved:'已解决',planned:'计划中',active:'进行中',completed:'已完成',draft:'草稿',sent:'已发送'};
const KINDS = {'personal-task':'任务',case:'个案',project:'项目',inbox:'收件',person:'联系人',organisation:'机构'};
function vector(parent,attrs){
  const svg=parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [key,value]of Object.entries(attrs))svg.setAttribute(key,value);
  parent.appendChild(svg);return svg;
}
function shape(svg,tag,attrs){
  const el=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value]of Object.entries(attrs))el.setAttribute(key,value);
  svg.appendChild(el);return el;
}
function airliner(parent){
  const svg=vector(parent,{viewBox:'0 0 112 38','aria-hidden':'true',class:'fd-airliner'});
  shape(svg,'path',{d:'M5 24 2 18 9 18 20 23 72 23 87 20 Q96 20 104 25 Q110 29 101 30 L29 30 16 28Z',fill:'#f9f6ee',stroke:'#526b77','stroke-width':'1.1'});
  shape(svg,'path',{d:'M15 25 8 6 18 7 33 25Z',fill:'#9b654b',stroke:'#775944','stroke-width':'.7'});
  shape(svg,'path',{d:'M48 26 34 35 44 36 67 27Z',fill:'#d1d8d4',stroke:'#526b77','stroke-width':'.7'});
  shape(svg,'path',{d:'M38 24 28 14 36 14 55 24',fill:'#e2e6e0',stroke:'#526b77','stroke-width':'.6'});
  shape(svg,'path',{d:'M85 23 94 23 99 26 85 26Z',fill:'#526b77'});
  for(let x=31;x<80;x+=6)shape(svg,'rect',{x:String(x),y:'24',width:'2.5',height:'2',rx:'.5',fill:'#526b77'});
  shape(svg,'path',{d:'M9 27 88 28',fill:'none',stroke:'#a9795b','stroke-width':'.7'});
}
function installFlowDesk(plugin) {
  const cockpit=plugin.cockpit || (plugin.cockpit=createCockpit(plugin));
  plugin.register(()=>cockpit.dispose());
  class FlowDeskView extends ItemView {
    getViewType(){return TYPE;}
    getDisplayText(){return 'Flow Desk · 驾驶舱';}
    getIcon(){return 'plane';}
    async onOpen(){
      this.closed=false;
      this.contentEl.empty();this.contentEl.addClass('flow-desk','fd-v2');
      this.renderShell();
      this.unsubscribe=cockpit.subscribe(()=>this.scheduleRefresh());
      this.registerEvent(this.app.metadataCache.on('changed',()=>this.scheduleRefresh()));
      for(const event of ['create','delete','rename'])this.registerEvent(this.app.vault.on(event,()=>this.scheduleRefresh()));
      this.refresh();this.tick();
      this.sceneResize=new this.contentEl.ownerDocument.defaultView.ResizeObserver(()=>this.updateSkylineScenery());
      this.sceneResize.observe(this.scenery.parentElement);
      this.registerInterval(this.contentEl.ownerDocument.defaultView.setInterval(()=>this.tick(),1000));
      cockpit.ready.catch(e=>plugin.report(e));
    }
    scheduleRefresh(){clearTimeout(this.refreshTimer);this.refreshTimer=setTimeout(()=>{if(!this.closed)this.refresh();},100);}
    async onClose(){this.closed=true;this.taskPicker?.close();this.sceneResize?.disconnect();clearTimeout(this.refreshTimer);this.unsubscribe?.();this.closePreview();this.contentEl.empty();this.contentEl.removeClass('flow-desk','fd-v2');}
    button(parent,label,icon,action,cls=''){
      const b=parent.createEl('button',{cls:'fd-button '+cls,attr:{'aria-label':label,title:label}});
      if(icon)setIcon(b.createSpan({cls:'fd-icon'}),icon);
      b.createSpan({text:label});b.addEventListener('click',()=>Promise.resolve().then(action).catch(e=>plugin.report(e)));return b;
    }
    async openRecord(path){
      const file=this.app.vault.getFileByPath(path);
      if(!file){new Notice('记录或视图不存在，请从原生文件侧栏核对。');return;}
      await this.app.workspace.getLeaf('tab').openFile(file);
    }
    renderShell(){
      const root=this.contentEl,nav=root.createEl('nav',{cls:'fd-nav',attr:{'aria-label':'Flow Desk 导航'}});
      nav.createEl('strong',{text:'Flow Desk',cls:'fd-brand'});
      this.button(nav,'驾驶舱','compass',()=>root.scrollTo({top:0}),'is-active').setAttribute('aria-current','page');
      this.button(nav,'工作','briefcase-business',()=>{
        const menu=new Menu();
        for(const [title,path]of [['任务','Pages/My Tasks.md'],['个案','Pages/Cases.md'],['项目','Pages/Projects.md']])menu.addItem(i=>i.setTitle(title).onClick(()=>this.openRecord(path)));
        const r=nav.getBoundingClientRect();menu.showAtPosition({x:r.x+100,y:r.bottom});
      });
      this.button(nav,'Inbox','inbox',()=>this.openRecord('Pages/Inbox.md'));
      this.button(nav,'联系人','users',()=>this.openRecord('Pages/People & Organisations.md'));
      this.button(nav,'星图','orbit',()=>{if(!this.app.commands.executeCommandById('graph:open'))new Notice('本测试库未启用原生图谱。');});
      this.button(nav,'工作回顾','history',()=>this.openRecord('Pages/Logs.md'));
      this.button(nav,'搜索','search',()=>this.openRecord('Pages/Search.md'),'fd-search');
      this.button(nav,'快速记录','plus',()=>plugin.openName('capture'),'fd-primary');
      const main=root.createDiv({cls:'fd-main'});
      const scenery=this.scenery=main.createDiv({cls:'fd-scenery',attr:{'aria-hidden':'true'}});
      const scenePath='Assets/Atlas/aviation-fieldnotes-v3.png';
      if(this.app.vault.getAbstractFileByPath(scenePath))scenery.style.backgroundImage='url('+JSON.stringify(this.app.vault.adapter.getResourcePath(scenePath))+')';
      const header=main.createEl('header',{cls:'fd-masthead'});
      const topline=header.createDiv({cls:'fd-topline'});
      topline.createSpan({text:'隔离测试库 · 虚构资料',cls:'fd-test-label'});
      this.dateEl=header.createEl('time',{cls:'fd-date'});
      this.clock=header.createEl('time',{cls:'fd-clock',attr:{'aria-label':'当前时间'}});
      this.brief=header.createEl('p',{cls:'fd-brief'});
      const focusDeck=main.createEl('section',{cls:'fd-focus-deck',attr:{'aria-label':'当前焦点与其他行动'}});
      this.focusEl=focusDeck.createDiv({cls:'fd-focus-editor'});
      this.otherEl=focusDeck.createDiv({cls:'fd-other-actions'});
      const skyline=this.skyline=main.createEl('section',{cls:'fd-skyline',attr:{'aria-label':'Skyline 今日航线'}});
      const title=skyline.createDiv({cls:'fd-section-heading'});
      const titleBox=title.createDiv();titleBox.createEl('h1',{text:'Skyline',cls:'fd-skyline-title'});
      this.markerCount=title.createSpan({cls:'fd-label'});
      this.selected=skyline.createDiv({cls:'fd-beacons'});
      const scroll=this.selected.createDiv({cls:'fd-sky-scroll',attr:{'aria-label':'09:00 至 21:00 今日航线；窄屏可横向滚动',tabindex:'0'}});
      const chart=this.skyChart=scroll.createDiv({cls:'fd-sky-chart'});
      const route=chart.createDiv({cls:'fd-time-route'});
      this.flown=route.createDiv({cls:'fd-flown'});
      this.plane=chart.createDiv({cls:'fd-now',attr:{'aria-label':'飞机代表当前时间'}});
      this.planeTime=this.plane.createSpan({cls:'fd-now-time'});
      airliner(this.plane.createSpan({cls:'fd-small-plane'}));
      const ticks=chart.createDiv({cls:'fd-ticks'});
      for(let hour=9;hour<=21;hour++){const t=ticks.createDiv({cls:'fd-tick'+(hour===9?' is-start':hour===21?' is-end':'')});t.style.left=((hour-9)/12*100)+'%';if(hour%3===0)t.createSpan({text:String(hour).padStart(2,'0')+':00'});}
      this.timedEl=chart.createDiv({cls:'fd-timed',attr:{'aria-label':'已有明确时刻的今日航标'}});
      this.historyEl=chart.createDiv({cls:'fd-history',attr:{'aria-label':'已完成航迹；未记录时刻的节点仅按序列展示'}});
      const pending=this.selected.createDiv({cls:'fd-pending'});
      pending.createSpan({text:'待安排',cls:'fd-untimed-label'});
      this.pendingEl=pending.createDiv({cls:'fd-pending-list',attr:{'aria-label':'未定时或航线时段外的行动'}});
      this.undoEl=skyline.createDiv({cls:'fd-undo'});
      const grid=main.createDiv({cls:'fd-grid'});
      this.incoming=this.section(grid,'新收件','Pages/Inbox.md','fd-incoming');
      this.priority=this.section(grid,'我的行动','Views/Priorities.base','fd-priorities');
      this.waiting=this.section(grid,'等待他人','Views/Waiting.base','fd-waiting');
      const lower=main.createDiv({cls:'fd-lower'});
      this.projects=this.section(lower,'推进中的项目','Views/ActiveProjects.base','fd-projects');
      this.recent=this.section(lower,'最近工作','Views/RecentActivity.base','fd-recent');
      const footer=main.createEl('footer',{cls:'fd-footer'});
      for(const [label,path]of [['工作回顾','Pages/Logs.md'],['知识 / SOP','Pages/Knowledge & SOP.md'],['原工作台','Workbench.md']])this.button(footer,label,null,()=>this.openRecord(path));
      this.button(footer,'切换至 v1','rotate-ccw',()=>{if(!this.app.commands.executeCommandById(plugin.manifest.id+':open-flow-desk-v1'))new Notice('v1 回退入口暂未加载。');});
      this.drawer=root.createEl('aside',{cls:'fd-detail',attr:{'aria-label':'记录详情',hidden:'',role:'region'}});
      root.addEventListener('keydown',e=>{if(e.key==='Escape')this.closePreview();});
    }
    section(parent,title,path,cls){
      const section=parent.createEl('section',{cls:'fd-section '+cls}),h=section.createDiv({cls:'fd-section-heading'});
      const group=h.createDiv();
      const icons={'fd-incoming':'mail','fd-priorities':'square-check-big','fd-waiting':'users','fd-projects':'briefcase-business','fd-recent':'files'};
      setIcon(group.createSpan({cls:'fd-section-icon',attr:{'aria-hidden':'true'}}),icons[cls]||'file');
      group.createEl('h2',{text:title});
      if(cls!=='fd-recent'){this.sectionCounts=this.sectionCounts||{};this.sectionCounts[cls]=group.createSpan({cls:'fd-count'});}
      this.button(h,'查看全部','arrow-up-right',()=>this.openRecord(path),'fd-see-all');
      return section.createDiv({cls:'fd-list'});
    }
    tick(){
      if(this.closed)return;
      const now=new Date(),time=now.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
      this.clock.textContent=time;this.clock.dateTime=now.toISOString();
      this.dateEl.textContent=now.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'});
      const progress=flightProgress(now)*100;
      this.plane.style.left=progress+'%';this.flown.style.width=progress+'%';this.planeTime.textContent=time;
      this.plane.setAttribute('aria-label','当前时间 '+time);
      for(const item of skylineLayout(this.rows||[],cockpit.getState(),now,this.observedMinutes||{}).history){
        const node=this.historyNodes?.get(item.row.path);if(!node)continue;
        node.style.left=item.percent+'%';
        node.style.opacity=String(Math.max(.42,.9-(progress-item.percent)/150));
        node.classList.toggle('is-edge-start',item.percent<8);node.classList.toggle('is-edge-end',item.percent>92);
        node.dataset.timeKnown=String(!!item.time);
        node.querySelector('.fd-history-time').textContent=item.time||'完成时刻未记录';
      }
      const day=now.toDateString();if(this.day&&this.day!==day)this.refresh();this.day=day;
      const undo=cockpit.getState().undo;
      if(this.undoCountdown&&undo)this.undoCountdown.textContent='可撤销 · '+Math.max(0,Math.ceil((undo.expiresAt-Date.now())/1000))+' 秒';
    }
    row(parent,row,summary,actionable=false){
      const line=parent.createDiv({cls:'fd-record'});
      line.dataset.path=row.path;
      const actionTitle=actionable&&row.fm.next_action;
      const b=this.button(line,actionTitle||row.name,null,()=>this.preview(row),'fd-record-open');
      b.setAttribute('title',row.name);
      const detail=actionTitle?(records.date(row.fm.due)?'截止 '+row.fm.due:''):summary;
      if(detail)b.createSpan({text:detail,cls:'fd-record-summary'});
      if(row.fm.status)line.createSpan({text:STATUS[row.fm.status]||row.fm.status,cls:'fd-record-state'});
      if(actionable){
        const selected=cockpit.getState().selected.includes(row.path);
        this.button(line,selected?'移除航标':'加入今日航标',selected?'minus':'plus',()=>selected?cockpit.remove(row.path):cockpit.select(row.path),'fd-icon-button').setAttribute('aria-pressed',String(selected));
      }
    }
    list(el,rows,summary,empty,limit,actionable=false){
      el.empty();if(!rows.length){el.createEl('p',{text:empty,cls:'fd-empty'});return;}
      rows.slice(0,limit).forEach(r=>this.row(el,r,summary(r),actionable));
    }
    refresh(){
      if(this.closed)return;
      const scenePath='Assets/Atlas/aviation-fieldnotes-v3.png';
      if(!this.scenery.style.backgroundImage&&this.app.vault.getAbstractFileByPath(scenePath))this.scenery.style.backgroundImage='url('+JSON.stringify(this.app.vault.adapter.getResourcePath(scenePath))+')';
      const rows=this.app.vault.getMarkdownFiles().filter(f=>records.inScope(f.path)).map(file=>({path:file.path,name:file.basename,fm:this.app.metadataCache.getFileCache(file)?.frontmatter||{},mtime:file.stat.mtime}));
      this.rows=rows;const data=records.project(rows),state=cockpit.getState();
      const incoming=rows.filter(r=>r.path.startsWith('Inbox/')&&r.fm.inbox_status!=='processed').sort((a,b)=>b.mtime-a.mtime);
      for(const [cls,count]of Object.entries({'fd-incoming':incoming.length,'fd-priorities':data.priorities.length,'fd-waiting':data.waiting.length,'fd-projects':data.projects.length}))if(this.sectionCounts?.[cls])this.sectionCounts[cls].textContent=String(count);
      this.brief.textContent=data.priorities.length||data.waiting.length||incoming.length?incoming.length+' 件新收件 / '+data.priorities.length+' 项我的行动 / '+data.waiting.length+' 件等待他人':'今天的工作，从一条记录开始。';
      this.list(this.incoming,incoming,r=>r.fm.summary||(r.fm.capture_source==='manual'?'手动收件':r.fm.capture_source)||'待整理','收件箱暂时为空。',3);
      this.list(this.priority,data.priorities,r=>[r.fm.next_action,records.date(r.fm.due)&&'截止 '+r.fm.due].filter(Boolean).join(' · '),'暂无明确交给我的待办。',this.showAllActions?data.priorities.length:3,true);
      if(data.priorities.length>3)this.button(this.priority,this.showAllActions?'收起行动':'显示全部 '+data.priorities.length+' 项行动','chevrons-up-down',()=>{this.showAllActions=!this.showAllActions;this.refresh();},'fd-show-more');
      this.list(this.waiting,data.waiting,r=>[r.fm.waiting_for&&'等待 '+r.fm.waiting_for,r.fm.next_action].filter(Boolean).join(' · '),'暂无等待他人处理的事项。',3);
      this.list(this.projects,data.projects,r=>r.fm.next_milestone||'下一里程碑尚未确认','暂无推进中的项目。',3);
      this.list(this.recent,data.recent,r=>'修改于 '+new Date(r.mtime).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}),'尚无最近工作记录。',3);
      this.markerCount.textContent=state.selected.length?state.selected.length+' / 5':'';
      const now=new Date();
      if(this.observedDay!==state.day){this.observedMinutes={};this.observedDay=state.day;this.previousHistory=null;}
      for(const path of state.history)if(this.previousHistory&&!this.previousHistory.has(path))this.observedMinutes[path]=minuteOf(now);
      const layout=skylineLayout(rows,state,now,this.observedMinutes);
      this.timedEl.empty();this.pendingEl.empty();
      if(!state.loaded)this.pendingEl.createSpan({text:'正在载入…',cls:'fd-empty'});
      else if(state.selected.length&&!layout.pending.length)this.pendingEl.createSpan({text:'暂无待安排事项',cls:'fd-empty'});
      let lastTimed=-100,timedLane=0,maxTimedLane=-1;
      for(const item of [...layout.timed,...layout.pending]){
        const {row,time}=item,path=row.path,timed=Number.isFinite(item.percent);
        const beacon=(timed?this.timedEl:this.pendingEl).createDiv({cls:'fd-beacon '+(timed?'fd-timed-beacon':'fd-pending-beacon')+(state.focus===path?' is-focused':'')});
        beacon.dataset.path=path;
        if(timed){
          timedLane=item.percent-lastTimed<16?timedLane+1:0;lastTimed=item.percent;maxTimedLane=Math.max(maxTimedLane,timedLane);
          beacon.style.left=item.percent+'%';beacon.style.setProperty('--fd-lane',String(timedLane));
          beacon.classList.toggle('is-edge-start',item.percent<8);beacon.classList.toggle('is-edge-end',item.percent>92);
        }
        const flag=beacon.createSpan({cls:'fd-beacon-dot',attr:{'aria-hidden':'true'}});setIcon(flag,'flag');
        const label=this.button(beacon,row.fm.next_action||row.name,null,()=>this.preview(row),'fd-beacon-title');
        if(time)label.createEl('time',{text:time,cls:'fd-beacon-time'});
        if(item.outside)label.createSpan({text:'航线时段外',cls:'fd-pending-note'});
        label.setAttribute('aria-label',(state.focus===path?'当前焦点，':'')+(time?time+'，':'未设时刻，')+(item.outside?'航线时段外，':'')+(row.fm.next_action||row.name));
        const tools=beacon.createDiv({cls:'fd-beacon-tools'});
        this.button(tools,state.focus===path?'取消焦点':'设为焦点','crosshair',()=>cockpit.focus(state.focus===path?null:path),'fd-icon-button').setAttribute('aria-pressed',String(state.focus===path));
        this.button(tools,'完成行动','check',()=>this.confirmComplete(row),'fd-icon-button');
        this.button(tools,'移除航标','x',()=>cockpit.remove(path),'fd-icon-button');
      }
      if(state.loaded)this.button(this.pendingEl,'选择今日行动','plus',()=>this.chooseTask('route'),'fd-route-empty');
      this.historyEl.empty();this.historyNodes=new Map();
      let lastHistory=-100,historyLane=0,maxHistoryLane=-1;
      for(const {row,percent,time}of layout.history){
        const path=row.path;
        const fresh=this.previousHistory&&!this.previousHistory.has(path);
        const node=this.button(this.historyEl,row.fm.next_action||row.name,'check-circle-2',()=>this.openRecord(row.path),'fd-history-node'+(fresh?' is-landing':''));
        historyLane=percent-lastHistory<16?historyLane+1:0;lastHistory=percent;maxHistoryLane=Math.max(maxHistoryLane,historyLane);
        node.style.left=percent+'%';node.style.setProperty('--fd-lane',String(historyLane));
        node.classList.toggle('is-edge-start',percent<8);node.classList.toggle('is-edge-end',percent>92);
        node.style.opacity=String(Math.max(.42,.9-(layout.nowPercent-percent)/150));
        node.createEl('time',{text:time||'完成时刻未记录',cls:'fd-history-time'});
        node.dataset.timeKnown=String(!!time);node.dataset.path=path;
        node.setAttribute('aria-label','已完成：'+(row.fm.next_action||row.name)+'，'+(time||'完成时刻未记录，节点位置仅表示序列'));
        this.historyNodes.set(path,node);
      }
      const axis=maxTimedLane<0?95:106+maxTimedLane*100;
      this.skyChart.style.setProperty('--fd-axis',axis+'px');
      this.skyChart.style.height=Math.max(180,axis+(maxHistoryLane<0?65:82+maxHistoryLane*44))+'px';
      this.previousHistory=state.loaded?new Set(state.history):null;
      this.renderFocus(rows,state);
      this.undoEl.empty();this.undoCountdown=null;
      if(state.undo){this.undoCountdown=this.undoEl.createSpan({cls:'fd-label'});this.button(this.undoEl,'撤销完成','undo-2',()=>cockpit.undo());if(this.caseCompletionPath===state.undo.path)this.undoEl.createSpan({text:'撤销不恢复个案当前行动指针。',cls:'fd-undo-note'});}
      this.updateSkylineScenery();
    }
    updateSkylineScenery(){
      if(this.closed||!this.skyline)return;
      const image='Assets/Atlas/aviation-skyline-alpha-v4.png',main=this.scenery.parentElement;
      main.style.setProperty('--fd-skyline-image',this.app.vault.getAbstractFileByPath(image)?'url('+JSON.stringify(this.app.vault.adapter.getResourcePath(image))+')':'none');
      // Mask the old right-hand scenery across the full width, including page gutters.
      const top=this.skyline.offsetTop-this.scenery.offsetTop;
      this.scenery.style.setProperty('--fd-skyline-top',top+'px');
      this.scenery.style.setProperty('--fd-skyline-bottom',(top+this.skyline.offsetHeight)+'px');
    }
    renderFocus(rows,state){
      this.focusEl.empty();this.otherEl.empty();
      const focus=rows.find(r=>r.path===state.focus);
      this.focusEl.createSpan({text:'当前焦点',cls:'fd-focus-caption'});
      if(focus){
        const content=this.focusEl.createDiv({cls:'fd-focus-content'});
        content.createEl('h2',{text:focus.fm.next_action||focus.name,cls:'fd-focus-title'});
        const actions=content.createDiv({cls:'fd-focus-actions'});
        this.button(actions,'打开处理','arrow-up-right',()=>this.openRecord(focus.path),'fd-focus-open');
        this.button(actions,'完成','check',()=>this.confirmComplete(focus),'fd-focus-complete');
      }else{
        this.button(this.focusEl,'选择当前焦点','crosshair',()=>this.chooseTask('focus'),'fd-choose-focus');
      }
      const others=state.selected.map(path=>rows.find(r=>r.path===path)).filter(r=>r&&r.path!==state.focus);
      this.otherEl.createEl('h2',{text:'其他行动'});
      if(!others.length)this.otherEl.createEl('p',{text:'尚未选择其他行动',cls:'fd-empty'});
      for(const row of others)this.button(this.otherEl,row.name,'circle',()=>this.preview(row),'fd-other-action');
    }
    async chooseTask(mode){
      await cockpit.ready;
      if(this.closed)return;
      this.taskPicker?.close();
      const view=this;
      class TaskPicker extends FuzzySuggestModal {
        getItems(){return(view.rows||[]).filter(r=>r.fm.record_type==='personal-task'&&r.fm.owner==='self'&&r.fm.status==='todo');}
        getItemText(row){return(row.fm.next_action||row.name)+' · '+row.name;}
        renderSuggestion(result,el){
          super.renderSuggestion(result,el);
          const state=cockpit.getState(),selected=state.selected.includes(result.item.path);
          el.dataset.path=result.item.path;el.dataset.selected=String(selected);
          el.title=result.item.path;
          if(selected)el.createDiv({cls:'suggestion-note',text:state.focus===result.item.path?'当前焦点 · 已加入今日行动':'已加入今日行动'});
        }
        async onChooseItem(row){
          try{
            const selected=cockpit.getState().selected.includes(row.path);
            if(mode==='route'&&selected){new Notice('这项任务已加入今日行动。');return;}
            if(!selected)await cockpit.select(row.path);
            if(mode==='focus')await cockpit.focus(row.path);
            view.refresh();
          }catch(error){plugin.report(error);}
        }
      }
      const picker=this.taskPicker=new TaskPicker(this.app);
      picker.modalEl.addClass('fd-task-picker');
      picker.setPlaceholder(mode==='focus'?'选择当前焦点':'选择今日行动');
      picker.emptyStateText='没有可选择的本人待办';
      picker.open();
    }
    linkedCase(row){
      return(this.rows||[]).some(r=>r.fm.record_type==='case'&&typeof r.fm.personal_task==='string'&&plugin.pointerTarget(r.fm.personal_task,r.path)===row.path);
    }
    confirmComplete(row){
      const modal=new Modal(this.app);
      modal.onOpen=()=>{
        modal.modalEl.addClass('fd-complete-modal');
        modal.contentEl.createEl('h2',{text:'完成这项行动？'});
        modal.contentEl.createEl('p',{text:row.name,cls:'fd-complete-title'});
        modal.contentEl.createEl('p',{text:'15 秒内可撤销。',cls:'fd-complete-note'});
        const hasCase=this.linkedCase(row);
        if(hasCase)modal.contentEl.createEl('p',{text:'完成后清理的个案当前行动指针，撤销不会恢复。',cls:'fd-complete-note'});
        const actions=modal.contentEl.createDiv({cls:'fd-complete-actions'});
        this.button(actions,'取消',null,()=>modal.close());
        const confirm=this.button(actions,'确认完成','check',async()=>{confirm.disabled=true;try{this.caseCompletionPath=hasCase?row.path:null;await cockpit.complete(row.path);modal.close();}catch(e){confirm.disabled=false;throw e;}},'fd-primary');
      };
      modal.onClose=()=>modal.contentEl.empty();modal.open();
    }
    closePreview(){
      if(this.previewComponent){this.removeChild(this.previewComponent);this.previewComponent=null;}
      if(this.drawer){this.drawer.hidden=true;this.drawer.empty();}
      if(this.previewOrigin?.isConnected)this.previewOrigin.focus();
      this.previewOrigin=null;this.previewPath=null;
    }
    async preview(row){
      this.closePreview();this.previewOrigin=this.contentEl.ownerDocument.activeElement;this.previewPath=row.path;
      this.drawer.hidden=false;this.drawer.style.top=this.contentEl.scrollTop+'px';this.drawer.style.height=this.contentEl.clientHeight+'px';this.drawer.empty();
      const top=this.drawer.createDiv({cls:'fd-detail-top'});
      top.createSpan({text:KINDS[row.fm.record_type]||'工作记录',cls:'fd-label'});
      const close=this.button(top,'关闭详情','x',()=>this.closePreview(),'fd-icon-button');close.focus();
      this.drawer.createEl('h2',{text:row.name});
      const fields=this.drawer.createEl('dl',{cls:'fd-detail-fields'});
      for(const [key,label]of [['status','状态'],['responsible_party','结果责任方'],['owner','行动归属'],['next_actor','下一步执行人'],['waiting_for','等待对象'],['due','截止日期'],['next_action','下一步']]){
        if(row.fm[key]==null||row.fm[key]==='')continue;
        fields.createEl('dt',{text:label});fields.createEl('dd',{text:key==='status'?STATUS[row.fm[key]]||String(row.fm[key]):String(row.fm[key])});
      }
      this.button(this.drawer,'打开 Markdown 主记录','file-text',()=>this.openRecord(row.path),'fd-primary');
      const body=this.drawer.createDiv({cls:'fd-detail-body'});
      const file=this.app.vault.getFileByPath(row.path);if(!file)return;
      const text=await this.app.vault.cachedRead(file);
      if(this.closed||this.previewPath!==row.path)return;
      this.previewComponent=this.addChild(new Component());
      await MarkdownRenderer.render(this.app,text.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/,''),body,row.path,this.previewComponent);
    }
  }
  plugin.registerView(TYPE,leaf=>new FlowDeskView(leaf));
  plugin.addCommand({id:'open-flow-desk',name:'打开 Flow Desk 驾驶舱',callback:async()=>{
    let leaf=plugin.app.workspace.getLeavesOfType(TYPE)[0];
    if(!leaf){leaf=plugin.app.workspace.getLeaf('tab');await leaf.setViewState({type:TYPE,active:true});}
    await plugin.app.workspace.revealLeaf(leaf);
  }});
}
module.exports={installFlowDesk};
