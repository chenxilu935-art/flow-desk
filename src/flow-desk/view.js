'use strict';
const {ItemView, Notice, setIcon, Menu} = require('obsidian');
const records = require('./records');
const TYPE = 'program-office-flow-desk';
const THEMES = [['暮色','暮色群山映照星湖.png'],['银河','星空下的山水流光.png'],['极光','FlowDesk_Aurora_Cinematic_v1.png']];
const STATUS = {todo:'待办',waiting:'等待中',paused:'已暂停',done:'已完成',open:'处理中',resolved:'已解决',planned:'计划中',active:'进行中',completed:'已完成',draft:'草稿',sent:'已发送'};
function installFlowDesk(plugin) {
  class FlowDeskView extends ItemView {
    getViewType() { return TYPE; }
    getDisplayText() { return 'Flow Desk · 驾驶舱'; }
    getIcon() { return 'plane'; }
    async onOpen() {
      this.closed = false;
      this.contentEl.empty(); this.contentEl.addClass('flow-desk');
      this.renderShell(); this.refresh();
      this.registerEvent(this.app.metadataCache.on('changed', () => this.scheduleRefresh()));
      for (const event of ['create','delete','rename']) this.registerEvent(this.app.vault.on(event, () => this.scheduleRefresh()));
      this.tick(); this.registerInterval(this.contentEl.ownerDocument.defaultView.setInterval(() => this.tick(), 1000));
    }
    scheduleRefresh() {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = setTimeout(() => { if (!this.closed) this.refresh(); }, 150);
    }
    async onClose() { this.closed = true; clearTimeout(this.refreshTimer); this.contentEl.empty(); this.contentEl.removeClass('flow-desk'); }
    button(parent,label,icon,action,cls='') {
      const b=parent.createEl('button',{cls:'fd-button '+cls,attr:{'aria-label':label,title:label}});
      if (icon) setIcon(b.createSpan({cls:'fd-icon'}),icon);
      b.createSpan({text:label}); b.addEventListener('click',()=>Promise.resolve().then(action).catch(e=>plugin.report(e)));
      return b;
    }
    async openRecord(path) {
      const file = this.app.vault.getFileByPath(path);
      if (!file) { new Notice('记录或视图不存在，请从原生文件侧栏核对。'); return; }
      // Native leaves own all editing, links, Properties and deletion confirmations.
      await this.app.workspace.getLeaf('tab').openFile(file);
    }
    asset(name) { return this.app.vault.adapter.getResourcePath('Assets/Atlas/'+name); }
    setScene(index) {
      this.scene=index;
      this.hero.style.backgroundImage=`linear-gradient(90deg,rgba(246,240,231,.96),rgba(246,240,231,.70) 48%,rgba(246,240,231,.15)),url("${this.asset(THEMES[index][1])}")`;
      this.sceneButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    }
    renderShell() {
      const root=this.contentEl;
      const nav=root.createEl('nav',{cls:'fd-nav',attr:{'aria-label':'Flow Desk 导航'}});
      nav.createEl('strong',{text:'Flow Desk',cls:'fd-brand'});
      this.button(nav,'驾驶舱','compass',()=>root.scrollTo({top:0}),'is-active').setAttribute('aria-current','page');
      this.button(nav,'工作','briefcase-business',()=>{
        const menu=new Menu();
        for (const [title,path] of [['任务','Pages/My Tasks.md'],['个案','Pages/Cases.md'],['项目','Pages/Projects.md']]) menu.addItem(i=>i.setTitle(title).onClick(()=>this.openRecord(path)));
        menu.showAtMouseEvent({clientX:nav.getBoundingClientRect().x+180,clientY:nav.getBoundingClientRect().bottom});
      });
      this.button(nav,'Inbox','inbox',()=>this.openRecord('Pages/Inbox.md'));
      this.button(nav,'联系人','users',()=>this.openRecord('Pages/People & Organisations.md'));
      this.button(nav,'星图','orbit',()=>{
        if (!this.app.commands.executeCommandById('graph:open')) new Notice('本测试库未启用原生图谱；本轮未增加关系数据库。');
      });
      this.button(nav,'工作回顾','history',()=>this.openRecord('Pages/Logs.md'));
      this.button(nav,'搜索','search',()=>this.openRecord('Pages/Search.md'),'fd-search');
      this.button(nav,'快速记录','plus',()=>plugin.openName('capture'),'fd-primary');
      const main=root.createDiv({cls:'fd-main'});
      this.hero=main.createEl('header',{cls:'fd-hero'});
      const head=this.hero.createDiv({cls:'fd-topline'});
      head.createSpan({text:'PROGRAM OFFICE  /  PERSONAL OPERATIONS',cls:'fd-kicker'});
      head.createSpan({text:'隔离体验版 · 虚构测试资料',cls:'fd-test-label'});
      const dateLine=this.hero.createDiv({cls:'fd-date-line'});
      this.dateEl=dateLine.createEl('time');
      this.clock=this.hero.createEl('time',{cls:'fd-clock',attr:{'aria-label':'当前时间'}});
      this.hero.createEl('h1',{text:'今天，从容启航。'});
      this.hero.createEl('p',{text:'该推进的事，和正在等待的事，各有位置。',cls:'fd-intro'});
      this.hero.createEl('img',{cls:'fd-plane',attr:{src:this.asset('暖金光下的Flow Desk客机.png'),alt:'', 'aria-hidden':'true'}});
      const scenes=this.hero.createDiv({cls:'fd-scenes',attr:{'aria-label':'背景'}});
      this.sceneButtons=THEMES.map(([label],i)=>this.button(scenes,label,null,()=>this.setScene(i)));
      this.setScene(0);
      const skyline=main.createEl('section',{cls:'fd-skyline',attr:{'aria-label':'Skyline 截止航线'}});
      this.sectionHeading(skyline,'Skyline','明确截止的事项','Views/Deadlines.base');
      this.route=skyline.createDiv({cls:'fd-route'});
      const grid=main.createDiv({cls:'fd-grid'});
      this.priority=this.section(grid,'我的行动','只展示明确交给我的待办','Views/Priorities.base','fd-priorities');
      this.waiting=this.section(grid,'等待他人','保持跟进，不混入个人待办','Views/Waiting.base','fd-waiting');
      this.projects=this.section(grid,'推进中的项目','阶段与下一里程碑','Views/ActiveProjects.base','fd-projects');
      this.recent=this.section(grid,'最近工作','最近文件改动，不代表业务完成','Views/RecentActivity.base','fd-recent');
      const footer=main.createEl('footer',{cls:'fd-footer'});
      for (const [label,path] of [['待发送草稿','Views/Drafts.base'],['需要核实','Views/NeedsVerification.base'],['常用模板','Pages/Templates.md'],['知识 / SOP','Pages/Knowledge & SOP.md'],['旧工作台','Workbench.md']]) this.button(footer,label,null,()=>this.openRecord(path));
    }
    sectionHeading(parent,title,subtitle,path) {
      const h=parent.createDiv({cls:'fd-section-heading'});
      const titleBox=h.createDiv(); titleBox.createEl('h2',{text:title}); titleBox.createEl('p',{text:subtitle});
      this.button(h,'查看全部','arrow-up-right',()=>this.openRecord(path));
    }
    section(parent,title,subtitle,path,cls) { const el=parent.createEl('section',{cls:'fd-section '+cls});this.sectionHeading(el,title,subtitle,path);return el.createDiv({cls:'fd-list'}); }
    tick() {
      const now=new Date();
      this.clock.textContent=now.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
      this.clock.dateTime=now.toISOString();
      this.dateEl.textContent=now.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'});
      const key=now.toDateString(); if (this.day && this.day!==key) this.refresh(); this.day=key;
    }
    row(parent,row,summary) {
      const b=parent.createEl('button',{cls:'fd-record',attr:{title:'打开 Markdown 主记录：'+row.path}});
      const text=b.createSpan({cls:'fd-record-text'});
      text.createSpan({text:row.name,cls:'fd-record-title'});
      if (summary) text.createSpan({text:summary,cls:'fd-record-summary'});
      if (row.fm.status) b.createSpan({text:STATUS[row.fm.status]||'状态待核实',cls:'fd-record-state'});
      b.addEventListener('click',()=>this.openRecord(row.path).catch(e=>plugin.report(e)));
    }
    list(el,rows,summary,empty,limit) {
      el.empty();
      if (!rows.length) {el.createEl('p',{text:empty,cls:'fd-empty'});return;}
      rows.slice(0,limit).forEach(row=>this.row(el,row,summary(row)));
    }
    refresh() {
      const rows=this.app.vault.getMarkdownFiles().filter(f=>records.inScope(f.path)).map(file=>({path:file.path,name:file.basename,fm:this.app.metadataCache.getFileCache(file)?.frontmatter||{},mtime:file.stat.mtime}));
      const data=records.project(rows);
      this.list(this.priority,data.priorities,r=>[r.fm.next_action,records.date(r.fm.due)&&'截止 '+r.fm.due].filter(Boolean).join(' · '),'目前没有明确交给我的待办。',4);
      this.list(this.waiting,data.waiting,r=>[r.fm.waiting_for&&'等待 '+r.fm.waiting_for,r.fm.next_action].filter(Boolean).join(' · '),'目前没有等待他人处理的个案。',4);
      this.list(this.projects,data.projects,r=>r.fm.next_milestone||'尚未确认下一里程碑','目前没有进行中的项目。',3);
      this.list(this.recent,data.recent,r=>'修改于 '+new Date(r.mtime).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}),'还没有工作记录。',3);
      this.route.empty();
      if (!data.deadlines.length) {this.route.createEl('p',{text:'尚无已确认的截止日期。',cls:'fd-empty'});return;}
      const today=new Date();const todayKey=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
      data.deadlines.slice(0,5).forEach(row=>{
        const b=this.route.createEl('button',{cls:'fd-waypoint'});
        b.createSpan({cls:'fd-node',attr:{'aria-hidden':'true'}});
        b.createSpan({text:row.fm.due+(row.fm.due<todayKey?' · 逾期':''),cls:'fd-waypoint-date'});
        b.createSpan({text:row.name}); b.addEventListener('click',()=>this.openRecord(row.path).catch(e=>plugin.report(e)));
      });
    }
  }
  plugin.registerView(TYPE,leaf=>new FlowDeskView(leaf));
  plugin.addCommand({id:'open-flow-desk',name:'打开 Flow Desk 驾驶舱',callback:async()=>{
    let leaf=plugin.app.workspace.getLeavesOfType(TYPE)[0];
    if (!leaf) {leaf=plugin.app.workspace.getLeaf('tab');await leaf.setViewState({type:TYPE,active:true});}
    await plugin.app.workspace.revealLeaf(leaf);
  }});
}
module.exports={installFlowDesk};
