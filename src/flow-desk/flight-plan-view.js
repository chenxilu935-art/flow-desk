'use strict';
const {ItemView,Modal,Notice,setIcon}=require('obsidian');
const {createFlightPlanStore,weekStart,shiftDay}=require('./flight-plan-store');
const TYPE='program-office-flight-plan',MIME='application/x-flow-desk-task';
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const planText=plan=>plan.date?plan.date+(plan.time?' '+plan.time:''):'未安排';
function installFlightPlan(plugin){
  const store=plugin.flightPlan||(plugin.flightPlan=createFlightPlanStore(plugin));
  plugin.register(()=>store.dispose());
  class FlightPlanView extends ItemView{
    getViewType(){return TYPE;}
    getDisplayText(){return 'Flow Desk · Flight Plan';}
    getIcon(){return 'calendar-range';}
    async onOpen(){
      this.closed=false;this.week=weekStart(new Date());this.rows=[];
      const root=this.contentEl;root.empty();root.addClass('flow-desk','fd-v2','fd-flight-plan');
      const shell=root.createDiv({cls:'fp-shell'}),header=shell.createEl('header',{cls:'fp-header'});
      const top=header.createDiv({cls:'fp-topline'});top.createEl('strong',{text:'Flow Desk',cls:'fp-brand'});
      this.button(top,'驾驶舱','compass',()=>this.app.commands.executeCommandById(plugin.manifest.id+':open-flow-desk'));
      const mark=root.ownerDocument.createElementNS('http://www.w3.org/2000/svg','svg');
      mark.setAttribute('viewBox','0 0 120 38');mark.setAttribute('class','fp-aviation-mark');mark.setAttribute('aria-hidden','true');
      const line=root.ownerDocument.createElementNS(mark.namespaceURI,'path');
      line.setAttribute('d','M4 32H116M17 32 21 16H27L31 32M18 16H30L33 9H15ZM24 9V4M21 4H27M44 25 61 17 82 20 109 6M57 17h8M61 13v8M105 6h8M109 2v8');
      mark.appendChild(line);top.appendChild(mark);
      const masthead=header.createDiv({cls:'fp-masthead'});masthead.createEl('h1',{text:'Flight Plan'});
      const nav=masthead.createDiv({cls:'fp-week-nav',attr:{'aria-label':'周导航'}});
      this.button(nav,'上一周','chevron-left',()=>this.changeWeek(-7),'fp-icon-only');
      this.weekLabel=nav.createEl('time',{cls:'fp-week-label'});
      this.button(nav,'下一周','chevron-right',()=>this.changeWeek(7),'fp-icon-only');
      this.button(nav,'本周',null,()=>{this.week=weekStart(new Date());return this.refresh();});
      const workspace=shell.createDiv({cls:'fp-workspace'}),pool=workspace.createEl('section',{cls:'fp-pool',attr:{'aria-label':'未安排任务'}});
      pool.createEl('h2',{text:'未安排'});this.poolList=pool.createDiv({cls:'fp-task-list'});this.dropTarget(pool,null);
      const scroll=workspace.createDiv({cls:'fp-week-scroll',attr:{tabindex:'0','aria-label':'周计划；窄屏可横向滚动'}});
      this.board=scroll.createDiv({cls:'fp-week'});this.feedback=shell.createEl('p',{cls:'fp-feedback',attr:{role:'status','aria-live':'polite'}});
      this.drawer=root.createEl('aside',{cls:'fd-detail',attr:{'aria-label':'记录详情',hidden:'',role:'region'}});
      root.addEventListener('keydown',e=>{if(e.key==='Escape')this.closePreview();});
      this.unsubscribe=store.subscribe(()=>{clearTimeout(this.timer);this.timer=setTimeout(()=>this.refresh(),100);});
      await this.refresh();
    }
    async onClose(){this.closed=true;++this.request;clearTimeout(this.timer);this.unsubscribe?.();this.planModal?.close();this.confirmModal?.close();this.issueModal?.close();this.closePreview();this.contentEl.empty();this.contentEl.removeClass('flow-desk','fd-v2','fd-flight-plan');}
    button(parent,label,icon,action,cls=''){
      const b=parent.createEl('button',{cls:'fd-button fp-btn '+cls,attr:{'aria-label':label,title:label}});
      if(icon)setIcon(b.createSpan({cls:'fd-icon'}),icon);b.createSpan({text:label});
      b.addEventListener('click',()=>Promise.resolve().then(action).catch(error=>this.report(error)));return b;
    }
    report(error){if(!this.closed)this.feedback.textContent=error.message||String(error);plugin.report(error);}
    changeWeek(offset){this.week=shiftDay(this.week,offset);return this.refresh();}
    async refresh(){
      if(this.closed)return;const request=this.request=(this.request||0)+1;
      try{
        const data=await store.readWeek(this.week);if(this.closed||request!==this.request)return;
        this.rows=[...data.pool,...data.planned];this.weekLabel.textContent=data.days[0]+' — '+data.days[6];
        this.weekLabel.dateTime=data.days[0];this.poolList.empty();this.board.empty();
        if(!data.pool.length)this.poolList.createEl('p',{text:'暂无未安排的行动',cls:'fp-empty'});
        for(const row of data.pool)this.renderTask(this.poolList,row);
        const weekdays=['周一','周二','周三','周四','周五','周六','周日'];
        data.days.forEach((date,index)=>{
          const day=this.board.createEl('section',{cls:'fp-day'+(date===today()?' is-today':''),attr:{'data-date':date,'aria-label':date+' '+weekdays[index]}});
          const h=day.createEl('header',{cls:'fp-day-heading'});h.createSpan({text:weekdays[index]});h.createEl('time',{text:date.slice(8),attr:{datetime:date}});
          const list=day.createDiv({cls:'fp-task-list'});this.dropTarget(day,date);
          const rows=data.planned.filter(row=>row.plan.date===date).sort((a,b)=>(a.plan.time||'99:99').localeCompare(b.plan.time||'99:99')||a.path.localeCompare(b.path));
          for(const row of rows)this.renderTask(list,row);
        });
        this.feedback.textContent='';
        if(data.issues.length){
          this.feedback.appendText('有 '+data.issues.length+' 条计划属性需要核对。');
          this.button(this.feedback,'查看问题',null,()=>this.showIssues(data.issues));
        }
      }catch(error){if(!this.closed&&request===this.request)this.report(error);}
    }
    renderTask(parent,row){
      const task=parent.createDiv({cls:'fp-task',attr:{'data-path':row.path,draggable:'true'}});
      const top=task.createDiv({cls:'fp-task-top'});
      if(row.plan.time)top.createEl('time',{text:row.plan.time,cls:'fp-task-time'});
      const title=this.button(top,row.fm.next_action||row.name,null,()=>this.preview(row),'fp-task-open');title.title=row.name+' · '+row.path;
      this.button(task,'安排日期','calendar-days',()=>this.editPlan(row),'fp-task-plan fp-icon-only');
      if(row.fm.due)task.createEl('span',{text:'截止 '+String(row.fm.due),cls:'fp-due'});
      task.addEventListener('dragstart',event=>{
        if(!event.dataTransfer)return;
        event.dataTransfer.setData(MIME,JSON.stringify({path:row.path,expectedPlan:{...row.plan}}));event.dataTransfer.effectAllowed='move';task.addClass('is-dragging');
      });
      task.addEventListener('dragend',()=>{task.removeClass('is-dragging');this.contentEl.querySelectorAll('.fp-drop-active').forEach(e=>e.removeClass('fp-drop-active'));});
    }
    dropTarget(target,date){
      const accepts=event=>event.dataTransfer&&Array.from(event.dataTransfer.types||[]).includes(MIME);
      target.addEventListener('dragover',event=>{if(accepts(event)){event.preventDefault();event.dataTransfer.dropEffect='move';target.addClass('fp-drop-active');}});
      target.addEventListener('dragleave',event=>{if(!target.contains(event.relatedTarget))target.removeClass('fp-drop-active');});
      target.addEventListener('drop',event=>{
        if(!accepts(event))return;event.preventDefault();target.removeClass('fp-drop-active');
        const raw=event.dataTransfer.getData(MIME);
        Promise.resolve().then(async()=>{
          const payload=JSON.parse(raw);
          if(typeof payload.path!=='string'||!payload.expectedPlan)throw Error('拖动信息已失效，请重新选择任务。');
          const proposal=await store.preview(payload.path,{date,time:date?undefined:null},payload.expectedPlan);
          if(!this.closed)this.confirmPlan(proposal);
        }).catch(error=>this.report(error));
      });
    }
    editPlan(row){
      this.planModal?.close();const modal=this.planModal=new Modal(this.app);
      modal.onOpen=()=>{
        modal.modalEl.addClass('fd-flight-plan','fp-editor-modal');modal.contentEl.createEl('h2',{text:'安排日期'});
        modal.contentEl.createEl('p',{text:row.fm.next_action||row.name,cls:'fp-modal-title'});
        const dateLabel=modal.contentEl.createEl('label',{cls:'fp-field'});dateLabel.createSpan({text:'执行日期'});
        const date=dateLabel.createEl('input',{type:'date',cls:'fp-date-input',value:row.plan.date||''});
        const timeLabel=modal.contentEl.createEl('label',{cls:'fp-field'});timeLabel.createSpan({text:'时间（可选）'});
        const time=timeLabel.createEl('input',{type:'time',cls:'fp-time-input',value:row.plan.time||'',attr:{step:'60'}});
        const actions=modal.contentEl.createDiv({cls:'fp-modal-actions'});this.button(actions,'取消',null,()=>modal.close());
        this.button(actions,'取消排程',null,async()=>{const proposal=await store.preview(row.path,{date:null,time:null},row.plan);modal.close();if(!this.closed)this.confirmPlan(proposal);});
        const confirm=this.button(actions,'预览安排','arrow-right',async()=>{
          confirm.disabled=true;try{const proposal=await store.preview(row.path,{date:date.value||null,time:time.value||null},row.plan);modal.close();if(!this.closed)this.confirmPlan(proposal);}finally{confirm.disabled=false;}
        },'fd-primary');
      };
      modal.onClose=()=>modal.contentEl.empty();modal.open();
    }
    confirmPlan(proposal){
      this.confirmModal?.close();const modal=this.confirmModal=new Modal(this.app);
      modal.onOpen=()=>{
        modal.modalEl.addClass('fd-flight-plan','fp-confirm-modal');modal.contentEl.createEl('h2',{text:proposal.after.date?'确认安排':'取消排程？'});
        modal.contentEl.createEl('p',{text:proposal.title,cls:'fp-modal-title'});
        for(const[label,plan]of [['原安排',proposal.before],['新安排',proposal.after]]){const line=modal.contentEl.createDiv({cls:'fp-change-row'});line.createSpan({text:label});line.createEl('strong',{text:planText(plan)});}
        if(proposal.due)modal.contentEl.createEl('p',{text:'截止日期：'+String(proposal.due),cls:'fp-due'});
        const actions=modal.contentEl.createDiv({cls:'fp-modal-actions'});this.button(actions,'取消',null,()=>modal.close());
        const confirm=this.button(actions,proposal.after.date?'确认安排':'确认取消排程','check',async()=>{
          confirm.disabled=true;try{await store.commit(proposal);modal.close();if(!this.closed){await this.refresh();new Notice('计划已更新。');}}catch(error){confirm.disabled=false;throw error;}
        },'fd-primary');
      };
      modal.onClose=()=>modal.contentEl.empty();modal.open();
    }
    showIssues(issues){
      this.issueModal?.close();const modal=this.issueModal=new Modal(this.app);modal.onOpen=()=>{
        modal.modalEl.addClass('fd-flight-plan','fp-editor-modal');modal.contentEl.createEl('h2',{text:'需要核对的计划属性'});
        for(const issue of issues){const item=modal.contentEl.createDiv({cls:'fp-issue'});this.button(item,issue.path,'file-text',()=>this.openRecord(issue.path));item.createEl('p',{text:issue.message});}
      };modal.onClose=()=>modal.contentEl.empty();modal.open();
    }
    preview(row){return plugin.flowDeskDetail.preview.call(this,row);}
    closePreview(){return plugin.flowDeskDetail.closePreview.call(this);}
    openRecord(path){return plugin.flowDeskDetail.openRecord.call(this,path);}
  }
  plugin.registerView(TYPE,leaf=>new FlightPlanView(leaf));
  const open=async()=>{let leaf=plugin.app.workspace.getLeavesOfType(TYPE)[0];if(!leaf){leaf=plugin.app.workspace.getLeaf('tab');await leaf.setViewState({type:TYPE,active:true});}await plugin.app.workspace.revealLeaf(leaf);};
  plugin.addCommand({id:'open-flight-plan',name:'打开 Flow Desk Flight Plan',callback:open});
  plugin.addRibbonIcon('calendar-range','Flow Desk · Flight Plan',()=>open().catch(error=>plugin.report(error)));
}
module.exports={installFlightPlan};
