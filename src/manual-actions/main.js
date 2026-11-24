'use strict';

// Reviewable source only. Installation/enabling requires separate user authorization.
const Obsidian = require('obsidian');
const { Plugin, Modal, Notice, TFile, TFolder, parseYaml, stringifyYaml } = Obsidian;
const { createHash, randomBytes } = require('crypto');
const pathUtil = require('path').posix;
const policy = require('./policy');

const ALLOWED_VAULT = 'd:/codexwork/program-office-workbench/tests/phase3b11-remediation-vault';
const TYPES = {
  task: { kind: 'personal-task', template: 'Task', folder: 'records', label: 'Task' },
  case: { kind: 'case', template: 'Case', folder: 'records', label: 'Case' },
  project: { kind: 'project', template: 'Project', folder: 'records', label: 'Project' },
  person: { kind: 'person', template: 'Person', folder: 'records', label: 'Person' },
  organisation: { kind: 'organisation', template: 'Organisation', folder: 'records', label: 'Organisation' },
  capture: { kind: 'inbox', template: 'Capture', folder: 'Inbox', label: 'Capture' },
};
const BASE_TYPES = {
  'Views/AllTasks.base': 'task', 'Views/MyTasks.base': 'task', 'Views/Priorities.base': 'task',
  'Views/Cases.base': 'case', 'Views/Projects.base': 'project', 'Views/ActiveProjects.base': 'project',
  'Views/CreatePerson.base': 'person', 'Views/CreateOrganisation.base': 'organisation',
  'Views/Inbox.base': 'capture',
};
const hash = text => createHash('sha256').update(text, 'utf8').digest('hex');
const copy = value => JSON.parse(JSON.stringify(value || {}));

function frontmatter(text) {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) return {};
  const value = parseYaml(match[1]);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('YAML 属性无效，请先修复记录。');
  return value;
}

class NameModal extends Modal {
  constructor(plugin, type) { super(plugin.app); this.plugin = plugin; this.type = type; }
  onOpen() {
    this.modalEl.addClass('pow-create-modal');
    this.contentEl.createEl('h2', { text: `New ${TYPES[this.type].label}` });
    const input = this.contentEl.createEl('input', { type: 'text', placeholder: 'Name' });
    const button = this.contentEl.createEl('button', { text: 'Create', cls: 'pow-create-submit mod-cta' });
    const submit = async () => {
      if (this.busy) return;
      this.busy = true; button.disabled = true;
      try { await this.plugin.createRecord(this.type, input.value); this.close(); }
      catch (error) { this.plugin.report(error); this.busy = false; button.disabled = false; }
    };
    button.addEventListener('click', submit);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); submit(); }
    });
    setTimeout(() => input.focus(), 0);
  }
  onClose() { this.plugin.nameModal = null; this.contentEl.empty(); }
}

module.exports = class ManualActions extends Plugin {
  async onload() {
    const adapter = this.app.vault.adapter;
    const vaultPath = typeof adapter.getBasePath === 'function' ? adapter.getBasePath() : adapter.basePath;
    if (String(vaultPath).replace(/\\/g, '/').replace(/\/$/, '').toLowerCase() !== ALLOWED_VAULT) {
      new Notice('Manual Actions 未启动：此 Vault 不在允许范围内。'); return;
    }
    const version = typeof Obsidian.getAppVersion === 'function' ? Obsidian.getAppVersion() : Obsidian.apiVersion;
    if (version !== '1.12.7') { new Notice('Manual Actions 仅支持已审阅的 Obsidian 1.12.7。'); return; }
    const fm = this.app.fileManager, vault = this.app.vault;
    if (typeof fm.createNewMarkdownFile !== 'function' || typeof vault.setConfig !== 'function') {
      throw new Error('此应用版本缺少已审阅的新建/配置接口。');
    }
    this.pending = Promise.resolve(); this.revision = 0; this.ready = false; this.running = true;
    this.tokens = new Map(); this.taskSnapshots = new Map(); this.caseTargets = new Map();
    this.modified = new Set(); this.deleting = new Set(); this.attachedDocuments = new WeakSet();
    const saved = await this.loadData();
    this.pendingPointers = new Map();
    for (const item of (saved && Array.isArray(saved.pendingPointers) ? saved.pendingPointers : [])) {
      if (this.managedPath(item.taskPath) && Array.isArray(item.casePaths)) {
        this.pendingPointers.set(item.taskPath, item.casePaths.filter(p => this.managedPath(p)));
      }
    }
    // These settings affect only the explicitly allowlisted new test Vault.
    vault.setConfig('trashOption', 'local');
    vault.setConfig('promptDelete', true);
    vault.setConfig('deleteUnlinkedAttachments', 'never');
    this.installDeletionGuards();
    for (const type of Object.keys(TYPES)) {
      this.addCommand({ id: `new-${type}`, name: `New ${TYPES[type].label}`, callback: () => this.openName(type) });
    }
    this.attachDocument(document);
    this.registerEvent(this.app.workspace.on('window-open', (_workspaceWindow, win) => this.attachDocument(win.document)));
    // Disk/cache events arrive after autosave; unsaved typing must invalidate Undo immediately.
    this.registerEvent(this.app.workspace.on('editor-change', () => this.invalidateUndo()));
    this.registerEvent(vault.on('modify', file => {
      if (!(file instanceof TFile) || file.extension !== 'md') return;
      this.invalidateUndo();
      if (this.ready) this.modified.add(file.path);
    }));
    this.registerEvent(vault.on('create', file => {
      if (file instanceof TFile && file.extension === 'md') this.invalidateUndo();
    }));
    this.registerEvent(vault.on('rename', (file, oldPath) => {
      if (!(file instanceof TFile) || file.extension !== 'md') return;
      this.invalidateUndo();
      if (this.taskSnapshots.has(oldPath)) {
        this.taskSnapshots.set(file.path, this.taskSnapshots.get(oldPath)); this.taskSnapshots.delete(oldPath);
      }
      this.caseTargets.delete(oldPath); this.modified.delete(oldPath);
      // Native FileManager.renameFile owns link updates; rename itself never clears a pointer.
    }));
    this.registerEvent(vault.on('delete', file => {
      if (!(file instanceof TFile) || file.extension !== 'md') return;
      this.invalidateUndo();
      const old = this.taskSnapshots.get(file.path);
      this.taskSnapshots.delete(file.path); this.caseTargets.delete(file.path); this.modified.delete(file.path);
      if (this.ready && old && !this.deleting.has(file.path)) {
        this.enqueue(async () => {
          const cases = await this.captureCases(file.path, old, false);
          await this.clearPointers(file.path, file, cases, true);
        }).catch(error => this.report(error));
      }
    }));
    this.registerEvent(this.app.metadataCache.on('changed', (file, _data, cache) => this.metadataChanged(file, cache)));
    this.app.workspace.onLayoutReady(() => {
      if (!this.running) return;
      // A read-only baseline, never a repair sweep of pre-existing completed tasks.
      for (const file of vault.getMarkdownFiles()) {
        if (this.managedPath(file.path)) this.observe(file, this.app.metadataCache.getFileCache(file));
      }
      this.ready = true;
      if (this.pendingPointers.size) new Notice('有待复核的指针维护记录；未自动修改历史个案。', 10000);
    });
    this.register(() => {
      this.running = false; this.ready = false; this.invalidateUndo();
      if (this.nameModal) this.nameModal.close();
    });
  }

  managedPath(path) { return !!policy.businessKind(path, { record_type: 'personal-task' }); }
  report(error) { console.error('[ManualActions]', error); new Notice(String(error.message || error), 10000); }
  enqueue(action) {
    const run = this.pending.then(() => { this.assertRunning(); return action(); });
    this.pending = run.catch(() => {}); return run;
  }
  whenIdle() { return this.pending; }
  assertRunning() { if (!this.running) throw new Error('动作层已停止；未继续执行。'); }
  async persistPending() {
    await this.saveData({ pendingPointers: Array.from(this.pendingPointers, ([taskPath, casePaths]) => ({ taskPath, casePaths })) });
  }
  invalidateUndo() {
    this.revision++;
    if (!this.tokens) return;
    for (const token of this.tokens.values()) {
      token.valid = false;
      if (token.notice) token.notice.setMessage('笔记已更改或关联，撤销已失效；如需删除请使用普通删除。');
    }
    this.tokens.clear();
  }

  attachDocument(doc) {
    if (this.attachedDocuments.has(doc)) return;
    this.attachedDocuments.add(doc);
    const handler = event => {
      if (event.type === 'keydown' && (event.isComposing || !['Enter', ' '].includes(event.key))) return;
      const target = event.target && (typeof event.target.closest === 'function' ? event.target : event.target.parentElement);
      const button = target && target.closest('.bases-toolbar-new-item-menu .text-icon-button');
      if (!button) return;
      let basePath = null;
      const embed = button.closest('.internal-embed[src], .bases-embed[src]');
      if (embed) basePath = embed.getAttribute('src').split('#')[0];
      else {
        const active = this.app.workspace.getActiveFile();
        if (active && active.extension === 'base') basePath = active.path;
      }
      const type = BASE_TYPES[basePath];
      if (!type) return; // Resource/template New controls are not ours.
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      if (!event.repeat) this.openName(type);
    };
    this.registerDomEvent(doc, 'click', handler, true);
    this.registerDomEvent(doc, 'keydown', handler, true);
    const editing = event => {
      const target = event.target;
      if (target && typeof target.closest === 'function' &&
          target.closest('.cm-editor, .metadata-container, .inline-title, .bases-view')) this.invalidateUndo();
    };
    this.registerDomEvent(doc, 'input', editing, true);
    this.registerDomEvent(doc, 'change', editing, true);
  }
  openName(type) {
    if (this.nameModal) return;
    this.nameModal = new NameModal(this, type); this.nameModal.open();
  }

  createRecord(type, enteredName) {
    return this.enqueue(async () => {
      const config = TYPES[type];
      const name = String(enteredName).trim().replace(/\.md$/i, '');
      if (!config || !name || name.length > 200 || /^[.]/.test(name) || /[. ]$/.test(name) ||
          /[\\/<>:"|?*\x00-\x1f]/.test(name) || /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name)) {
        throw new Error('请使用有效的单个笔记名称，不要填写路径。');
      }
      const template = this.app.vault.getAbstractFileByPath(`Templates/${config.template}.md`);
      if (!(template instanceof TFile)) throw new Error('找不到对应的新建模板。');
      const fm = frontmatter(await this.app.vault.read(template));
      if (policy.businessKind(`${config.folder}/${name}.md`, fm) !== config.kind) throw new Error('模板类型或目标名称不在允许范围内。');
      let folder = this.app.vault.getAbstractFileByPath(config.folder);
      if (!folder) { this.assertRunning(); folder = await this.app.vault.createFolder(config.folder); }
      if (!(folder instanceof TFolder)) throw new Error('目标记录目录无效。');
      const content = `---\n${stringifyYaml(fm)}---\n`;
      // 1.12.7 native helper supplies unique filenames; no existing record is overwritten.
      this.assertRunning();
      const file = await this.app.fileManager.createNewMarkdownFile(folder, name, content);
      if (!(file instanceof TFile)) throw new Error('新建操作未返回记录。');
      const creationRevision = this.revision, createdAt = Date.now(), creationHash = hash(content);
      this.observe(file, { frontmatter: fm });
      await this.app.workspace.getLeaf(false).openFile(file, { active: true });
      const current = await this.assertBusiness(file);
      if (config.kind === 'inbox') { new Notice('捕获已保存，可直接编辑。'); return file; }
      if (this.revision !== creationRevision || hash(current.text) !== creationHash || Date.now() >= createdAt + 15000) {
        new Notice('记录已创建并保留；已有编辑或关联，不提供撤销新建。'); return file;
      }
      const token = { nonce: randomBytes(16).toString('hex'), fileRef: file, path: file.path,
        kind: current.kind, hash: creationHash, revision: creationRevision, valid: true,
        createdAt, expiresAt: createdAt + 15000 };
      this.tokens.set(token.nonce, token);
      const fragment = document.createDocumentFragment();
      fragment.appendText(`已创建 ${file.basename}。 `);
      const button = fragment.createEl('button', { text: '撤销', cls: 'pow-undo-button', attr: { 'data-file-path': file.path } });
      button.addEventListener('click', () => this.undoCreation(token, button).catch(error => this.report(error)));
      token.notice = new Notice(fragment, 15000);
      this.registerInterval(window.setTimeout(() => { token.valid = false; this.tokens.delete(token.nonce); }, 15000));
      return file;
    });
  }
  async undoCreation(token, button) {
    if (token.running) return;
    token.running = true; button.disabled = true;
    return this.enqueue(async () => {
      if (!await this.checkUndo(token)) { this.expireUndo(token); return; }
      // Stay in this serial action; never enqueue a second trash behind this one.
      await this.performTrash(token.fileRef, async () => {
        if (!await this.checkUndo(token)) throw new Error('撤销已失效；已保留记录，请使用普通删除。');
      });
      if (this.app.vault.getAbstractFileByPath(token.path)) throw new Error('撤销后记录仍存在，请复核。');
      if (token.notice) token.notice.hide();
      new Notice('已撤销新建，记录已移入此 Vault 的回收站。');
    });
  }
  expireUndo(token) {
    token.valid = false; this.tokens.delete(token.nonce);
    if (token.notice) token.notice.setMessage('笔记已更改、关联或撤销已过期；已保留记录，请使用普通删除。');
  }
  async checkUndo(token) {
    if (!token.valid || this.tokens.get(token.nonce) !== token || token.path !== token.fileRef.path) return false;
    const current = await this.assertBusiness(token.fileRef);
    const hasReferences = await this.hasReferences(token.fileRef);
    const check = { nonce: token.nonce, fileRef: token.fileRef, path: token.fileRef.path,
      kind: current.kind, hash: hash(current.text), revision: this.revision,
      valid: token.valid && this.tokens.get(token.nonce) === token, now: Date.now(), hasReferences };
    if (!policy.canUndo(token, check)) return false;
    const finalHash = hash(await this.app.vault.read(token.fileRef));
    return finalHash === token.hash && policy.canUndo(token, { ...check, revision: this.revision,
      valid: token.valid && this.tokens.get(token.nonce) === token, now: Date.now() });
  }

  async assertBusiness(file) {
    if (!(file instanceof TFile) || file.extension !== 'md' || !this.managedPath(file.path) ||
        this.app.vault.getAbstractFileByPath(file.path) !== file) {
      throw new Error('已阻止操作：此目标不是允许操作的业务记录。');
    }
    // Guard the path before reading: protected pages/templates/configs are never read here.
    const text = await this.app.vault.read(file), fm = frontmatter(text);
    const kind = policy.businessKind(file.path, fm);
    if (!kind) throw new Error('已阻止操作：记录类型不在允许范围内。');
    return { text, fm, kind };
  }
  wrap(object, name, makeWrapper) {
    const original = object[name];
    if (typeof original !== 'function') throw new Error(`缺少已审阅接口：${name}`);
    const wrapped = makeWrapper(original);
    object[name] = wrapped;
    this.register(() => { if (object[name] === wrapped) object[name] = original; });
  }
  installDeletionGuards() {
    const fm = this.app.fileManager, vault = this.app.vault;
    this.nativeTrash = vault.trash;
    this.wrap(fm, 'promptForDeletion', original => async file => {
      try { await this.assertBusiness(file); }
      catch (error) { this.report(error); return false; }
      return original.call(fm, file); // Keep the existing single native confirmation and backlink warning.
    });
    const trash = file => this.enqueue(() => this.performTrash(file)).catch(error => { this.report(error); throw error; });
    this.wrap(fm, 'trashFile', () => file => trash(file));
    this.wrap(vault, 'trash', () => file => trash(file));
    this.wrap(vault, 'delete', () => async file => {
      try { await this.assertBusiness(file); throw new Error('已阻止永久删除；请使用移入回收站。'); }
      catch (error) { this.report(error); throw error; }
    });
  }
  async performTrash(file, beforeTrash) {
    const vault = this.app.vault, current = await this.assertBusiness(file), taskPath = file.path;
    const cases = current.kind === 'personal-task' ? await this.captureCases(taskPath, current.fm, true) : [];
    if (cases.length) { this.pendingPointers.set(taskPath, cases.map(item => item.path)); await this.persistPending(); }
    this.deleting.add(taskPath);
    try {
      this.assertRunning(); await this.assertBusiness(file);
      if (beforeTrash) await beforeTrash();
      this.assertRunning();
      await this.nativeTrash.call(vault, file, false);
    } catch (error) {
      this.pendingPointers.delete(taskPath); await this.persistPending();
      throw new Error(`删除未完成，未清理个案指针：${error.message || error}`);
    } finally { this.deleting.delete(taskPath); }
    if (vault.getAbstractFileByPath(taskPath)) throw new Error('删除未完成，个案指针尚未清理。');
    await this.clearPointers(taskPath, file, cases, true);
  }

  pointerTarget(link, source) {
    return policy.resolvePointer(link, source, (raw, from) => this.app.metadataCache.getFirstLinkpathDest(raw, from));
  }
  observe(file, cache) {
    if (!this.managedPath(file.path) || !cache) return;
    const fm = cache.frontmatter || {};
    if (fm.record_type === 'personal-task') this.taskSnapshots.set(file.path, copy(fm));
    if (fm.record_type === 'case' && typeof fm.personal_task === 'string') {
      const target = this.pointerTarget(fm.personal_task, file.path);
      if (target) this.caseTargets.set(file.path, { target, link: fm.personal_task, fileRef: file });
      else this.caseTargets.delete(file.path);
    } else this.caseTargets.delete(file.path);
  }
  metadataChanged(file, cache) {
    if (!(file instanceof TFile) || !this.managedPath(file.path) || !cache) return;
    const previous = this.taskSnapshots.get(file.path), fm = cache.frontmatter || {};
    this.observe(file, cache);
    const modified = this.modified.delete(file.path);
    if (!this.ready || !modified || !previous) return;
    if (previous.record_type === 'personal-task' &&
        (previous.record_type !== fm.record_type || previous.status !== fm.status) && policy.pointerShouldClear(fm)) {
      this.enqueue(async () => {
        if (this.app.vault.getAbstractFileByPath(file.path) !== file) return;
        const latest = frontmatter(await this.app.vault.read(file));
        if (!policy.pointerShouldClear(latest)) return;
        const cases = await this.captureCases(file.path, previous, true);
        await this.clearPointers(file.path, file, cases, false);
      }).catch(error => this.report(error));
    }
    if (fm.record_type !== 'personal-task') this.taskSnapshots.delete(file.path);
  }
  async captureCases(taskPath, taskFm, targetExists) {
    const candidates = new Set();
    for (const [casePath, item] of this.caseTargets) if (item.target === taskPath) candidates.add(casePath);
    for (const [source, targets] of Object.entries(this.app.metadataCache.resolvedLinks || {})) {
      if (targets[taskPath]) candidates.add(source);
    }
    const related = this.pointerTarget(taskFm.related_case, taskPath);
    if (related) candidates.add(related);
    const captures = [];
    for (const casePath of candidates) {
      if (!this.managedPath(casePath)) continue;
      const file = this.app.vault.getAbstractFileByPath(casePath);
      if (!(file instanceof TFile)) continue;
      const fm = frontmatter(await this.app.vault.read(file));
      if (fm.record_type !== 'case' || typeof fm.personal_task !== 'string') continue;
      const indexed = this.caseTargets.get(casePath);
      const matches = targetExists ? this.pointerTarget(fm.personal_task, casePath) === taskPath :
        !!indexed && indexed.fileRef === file && indexed.target === taskPath && indexed.link === fm.personal_task;
      if (matches) captures.push({ path: casePath, fileRef: file, link: fm.personal_task });
    }
    return captures;
  }
  async clearPointers(taskPath, taskFileRef, captures, deleted) {
    if (!captures.length) { this.pendingPointers.delete(taskPath); await this.persistPending(); return; }
    this.pendingPointers.set(taskPath, captures.map(item => item.path)); await this.persistPending();
    const failed = [];
    for (const capture of captures) {
      try {
        this.assertRunning();
        if (this.app.vault.getAbstractFileByPath(capture.path) !== capture.fileRef) throw new Error('个案对象已变化');
        const target = this.app.vault.getAbstractFileByPath(taskPath);
        if (target && target !== taskFileRef) throw new Error('同路径已出现另一份任务');
        if (!deleted) {
          const readRevision = this.revision;
          if (target !== taskFileRef || !policy.pointerShouldClear(frontmatter(await this.app.vault.read(target))) ||
              this.revision !== readRevision) throw new Error('任务状态已变化');
        } else if (target) throw new Error('任务已被恢复');
        const writeRevision = this.revision;
        await this.app.fileManager.processFrontMatter(capture.fileRef, fm => {
          this.assertRunning();
          if (this.revision !== writeRevision) throw new Error('核验后记录又被编辑，请复核指针');
          const currentTarget = this.app.vault.getAbstractFileByPath(taskPath);
          if ((deleted && currentTarget) || (!deleted && currentTarget !== taskFileRef)) throw new Error('任务对象在写入前已变化');
          const currentCache = !deleted && this.app.metadataCache.getFileCache(currentTarget);
          if (currentCache && !policy.pointerShouldClear(currentCache.frontmatter || {})) throw new Error('任务已恢复活动状态');
          if (fm.record_type !== 'case' || fm.personal_task !== capture.link) throw new Error('个案指针已由其他操作更改');
          if (!deleted && this.pointerTarget(fm.personal_task, capture.path) !== taskPath) throw new Error('指针解析目标已变化');
          delete fm.personal_task; // Only this key: no case status/actor/body/history changes.
        });
        const after = frontmatter(await this.app.vault.read(capture.fileRef));
        if (Object.prototype.hasOwnProperty.call(after, 'personal_task')) throw new Error('指针读回核验失败');
        this.caseTargets.delete(capture.path);
      } catch (error) { failed.push(capture.path); console.error('[ManualActions pointer]', capture.path, error); }
    }
    if (failed.length) this.pendingPointers.set(taskPath, failed); else this.pendingPointers.delete(taskPath);
    await this.persistPending();
    if (failed.length) throw new Error('部分个案指针未清理；已保留其他内容，请复核待处理记录。');
  }

  async hasReferences(target) {
    const match = (link, source) => {
      const wrapped = link.startsWith('[[') ? link : `[[${link}]]`;
      const resolved = this.pointerTarget(wrapped, source);
      if (resolved === target.path) return true;
      // For Undo only, ambiguous unresolved short links conservatively block deletion.
      const raw = link.replace(/^\[\[|\]\]$/g, '').split('|')[0].split('#')[0];
      if (!raw.includes('/') && raw.replace(/\.md$/i, '').toLowerCase() === target.basename.toLowerCase()) return true;
      return false;
    };
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (file === target) continue;
      const cache = this.app.metadataCache.getFileCache(file);
      for (const ref of [...(cache && cache.links || []), ...(cache && cache.frontmatterLinks || [])]) {
        if (match(ref.link, file.path)) return true;
      }
      if (!this.managedPath(file.path)) continue; // Do not read protected note bodies.
      const text = await this.app.vault.read(file);
      for (const found of text.matchAll(/\[\[([^\[\]\r\n]+)\]\]/g)) if (match(found[1], file.path)) return true;
      for (const found of text.matchAll(/\]\(([^)\r\n]+)\)/g)) {
        let link = found[1].trim().replace(/^<|>$/g, '').split('#')[0];
        if (/^[a-z][a-z0-9+.-]*:/i.test(link)) continue;
        try { link = decodeURIComponent(link); } catch (_) { return true; }
        const relative = policy.normalizePath(pathUtil.normalize(pathUtil.join(pathUtil.dirname(file.path), link)));
        if (relative === target.path || match(link, file.path)) return true;
      }
    }
    return false;
  }
};
