'use strict';

// Native CLI transport only. No credential-file access, shell, installation or Vault APIs.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const MAX_STDOUT = 2 * 1024 * 1024;
const MAX_STDERR = 64 * 1024;
const DISABLED_FEATURES = Object.freeze([
  'shell_tool', 'unified_exec', 'apps', 'plugins', 'remote_plugin', 'hooks', 'browser_use',
  'browser_use_external', 'in_app_browser', 'computer_use', 'image_generation', 'view_image',
  'skill_search', 'memories', 'tool_suggest', 'code_mode_host', 'multi_agent', 'multi_agent_v2',
  'workspace_dependencies', 'skill_mcp_dependency_install', 'shell_snapshot', 'unbounded_connection_retries',
]);
const ENV_NAMES = new Set([
  'systemroot', 'windir', 'comspec', 'path', 'pathext', 'temp', 'tmp', 'userprofile', 'home',
  'homedrive', 'homepath', 'appdata', 'localappdata', 'programdata', 'programfiles', 'programfiles(x86)',
  'username', 'userdomain', 'os', 'processor_architecture', 'number_of_processors', 'codex_home',
  'lang', 'lc_all', 'lc_ctype', 'tz',
]);
const MESSAGES = Object.freeze({
  unavailable: '找不到已安装的原生 Codex CLI；没有安装或更新任何组件。',
  cwd: 'Codex 独立工作目录不可用。', input: 'Codex 输入无效或过大。',
  auth: 'Codex 登录不可用；请在原生 Codex 中检查登录。', quota: 'Codex 额度或频率受限，已停止且未重试。',
  cancelled: 'Codex 会话已取消，未应用结果。', timeout: 'Codex 会话超时，已停止且未重试。',
  tools: 'Codex 会话出现工具活动，已中止且不接受结果。',
  protocol: 'Codex 返回的事件不完整或格式不符合预期。',
  oversized: 'Codex 输出超过允许大小，已停止接收。',
  failed: 'Codex 独立会话未成功完成，没有应用结果。',
});
class CodexError extends Error {
  constructor(code) { super(MESSAGES[code] || MESSAGES.failed); this.name = 'CodexError'; this.code = code; }
}
function environment(source = process.env) {
  const result = {};
  // Test names before reading values: external keys/tokens/context are never copied.
  for (const name of Object.keys(source)) if (ENV_NAMES.has(name.toLowerCase())) result[name] = source[name];
  return result;
}
function envPath(name) {
  const key = Object.keys(process.env).find(value => value.toLowerCase() === name.toLowerCase());
  return key ? process.env[key] : '';
}
function findExecutable() {
  const appData = envPath('APPDATA');
  if (!appData) throw new CodexError('unavailable');
  const root = path.join(appData, 'npm', 'node_modules', '@openai', 'codex');
  const candidates = [
    path.join(root, 'node_modules', '@openai', 'codex-win32-x64', 'vendor', 'x86_64-pc-windows-msvc', 'bin', 'codex.exe'),
    path.join(root, 'node_modules', '@openai', 'codex-win32-x64', 'vendor', 'x86_64-pc-windows-msvc', 'codex', 'codex.exe'),
    path.join(root, 'vendor', 'x86_64-pc-windows-msvc', 'bin', 'codex.exe'),
  ];
  for (const candidate of candidates) {
    try { if (fs.statSync(candidate).isFile()) return candidate; } catch (_) {}
  }
  throw new CodexError('unavailable');
}
function runtimePaths(cwd) {
  const parent = path.dirname(cwd);
  return { logs: path.resolve(parent, 'codex-logs'), temp: path.resolve(parent, 'codex-temp') };
}
function argumentsForRun(cwd) {
  return ['-a', 'never', 'exec', '--strict-config', '--ignore-user-config', '--ignore-rules',
    '--ephemeral', '--json', '--color', 'never', '--sandbox', 'read-only', '--skip-git-repo-check',
    '-c', 'approval_policy="never"', '-c', 'web_search="disabled"', '-c', 'project_doc_max_bytes=0',
    '-c', 'model_provider="workbench-http"',
    '-c', 'model_providers.workbench-http={name="OpenAI",wire_api="responses",requires_openai_auth=true,supports_websockets=false}',
    ...(cwd ? ['-c', `log_dir=${JSON.stringify(runtimePaths(cwd).logs)}`] : []),
    ...DISABLED_FEATURES.flatMap(feature => ['--disable', feature]), '-'];
}
function failureCode(value) {
  const text = String(value || '');
  if (/quota|rate.?limit|usage.?limit|insufficient_quota|too many requests|limit exceeded|额度|配额/i.test(text)) return 'quota';
  if (/unauthorized|unauthenticated|not logged in|sign.?in|authentication|token.{0,30}expired|登录/i.test(text)) return 'auth';
  return 'failed';
}
function safeModel(stderr) {
  const clean = stderr.replace(/\x1b\[[0-9;]*m/g, '');
  const match = /^model:\s*([A-Za-z0-9_.:/-]{1,100})\s*$/im.exec(clean);
  return match && !/^(sk[-_]|bearer|eyJ)/i.test(match[1]) ? match[1] : 'unknown';
}
function safeUsage(value) {
  if (!value || typeof value !== 'object') return null;
  const usage = {};
  for (const key of ['input_tokens', 'cached_input_tokens', 'output_tokens', 'reasoning_output_tokens']) {
    if (Number.isSafeInteger(value[key]) && value[key] >= 0) usage[key] = value[key];
  }
  return Object.keys(usage).length ? usage : null;
}

function createRunner(dependencies = {}) {
  const start = dependencies.spawn || spawn;
  const executable = dependencies.findExecutable || findExecutable;
  const isDirectory = dependencies.isDirectory || (p => fs.statSync(p).isDirectory());
  const childEnv = dependencies.environment || environment;
  const prepareRuntime = dependencies.prepareRuntime || (dirs => {
    fs.mkdirSync(dirs.logs, { recursive: true }); fs.mkdirSync(dirs.temp, { recursive: true });
  });
  return function runCodex(prompt, options = {}) {
    const { signal, timeoutMs = 180000, cwd } = options;
    return new Promise((resolve, reject) => {
      if (typeof prompt !== 'string' || !prompt.trim() || Buffer.byteLength(prompt, 'utf8') > MAX_STDOUT ||
          !Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2147483647) { reject(new CodexError('input')); return; }
      if (signal && signal.aborted) { reject(new CodexError('cancelled')); return; }
      let workdir, exe;
      try {
        if (typeof cwd !== 'string' || !cwd || !path.isAbsolute(cwd)) throw new Error();
        workdir = path.resolve(cwd);
        if (!isDirectory(workdir)) throw new Error();
      } catch (_) { reject(new CodexError('cwd')); return; }
      try { exe = executable(); } catch (_) { reject(new CodexError('unavailable')); return; }
      const dirs = runtimePaths(workdir);
      let env;
      try {
        prepareRuntime(dirs); env = childEnv();
        for (const key of Object.keys(env)) if (/^(temp|tmp)$/i.test(key)) delete env[key];
        env.TEMP = dirs.temp; env.TMP = dirs.temp;
      } catch (_) { reject(new CodexError('cwd')); return; }
      const startedAt = new Date().toISOString();
      let child, timer, settled = false, stdoutBytes = 0, stderrBytes = 0;
      let pendingLine = '', stderr = '', content = null, threadId = null, completed = false, usage = null;
      const warningCounts = new Map();
      const cleanup = () => { clearTimeout(timer); if (signal) signal.removeEventListener('abort', abort); };
      const stop = () => { if (child && child.exitCode == null && !child.killed) { try { child.kill(); } catch (_) {} } };
      const fail = code => { if (!settled) { settled = true; cleanup(); stop(); reject(new CodexError(code)); } };
      const abort = () => fail('cancelled');
      const warning = item => {
        const text = JSON.stringify(item);
        if (failureCode(text) === 'quota') { fail('quota'); return; }
        const category = /code.mode.{0,80}(unavailable|disabled)|code.mode host is disabled/i.test(text) ? 'code-mode-disabled' :
          /reconnecting|retrying sampling/i.test(text) ? 'transport-reconnect' :
          /falling back.{0,80}(https|http)|websockets.{0,80}https/i.test(text) ? 'transport-fallback' : 'cli-warning';
        warningCounts.set(category, (warningCounts.get(category) || 0) + 1);
      };
      const event = line => {
        if (settled || !line.trim()) return;
        let item;
        try { item = JSON.parse(line); } catch (_) { fail('protocol'); return; }
        if (!item || typeof item !== 'object') { fail('protocol'); return; }
        if (item.type === 'turn.failed') {
          fail(failureCode(JSON.stringify(item))); return;
        }
        // The CLI emits recoverable transport/startup warnings as `error` events.
        // They never establish success: final JSON, completed turn and exit 0 are still required.
        if (item.type === 'error') { warning(item); return; }
        if (item.type === 'thread.started') {
          if (threadId || typeof item.thread_id !== 'string' || !/^[A-Za-z0-9_-]{1,120}$/.test(item.thread_id)) { fail('protocol'); return; }
          threadId = item.thread_id; return;
        }
        if (item.type === 'turn.started') { if (completed) fail('protocol'); return; }
        if (item.type === 'turn.completed') {
          if (completed) { fail('protocol'); return; }
          completed = true; usage = safeUsage(item.usage); return;
        }
        if (['item.started', 'item.updated', 'item.completed'].includes(item.type)) {
          if (item.item && item.item.type === 'error') { warning(item.item); return; }
          // Unexpected item types are rejected, including future/unknown tool variants.
          if (!item.item || !['reasoning', 'agent_message'].includes(item.item.type)) { fail('tools'); return; }
          if (item.type === 'item.completed' && item.item.type === 'agent_message') {
            if (completed || typeof item.item.text !== 'string') { fail('protocol'); return; }
            content = item.item.text;
          }
          return;
        }
        fail('protocol');
      };
      try {
        child = start(exe, argumentsForRun(workdir), { cwd: workdir, env, shell: false,
          windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
        child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
        child.stdout.on('data', chunk => {
          if (settled) return;
          stdoutBytes += Buffer.byteLength(chunk, 'utf8');
          if (stdoutBytes > MAX_STDOUT) { fail('oversized'); return; }
          pendingLine += chunk;
          let index;
          while (!settled && (index = pendingLine.indexOf('\n')) >= 0) {
            const line = pendingLine.slice(0, index); pendingLine = pendingLine.slice(index + 1); event(line);
          }
        });
        child.stderr.on('data', chunk => {
          if (settled) return;
          stderrBytes += Buffer.byteLength(chunk, 'utf8');
          if (stderrBytes > MAX_STDERR) { fail('oversized'); return; }
          stderr += chunk;
          if (failureCode(stderr) === 'quota') fail('quota');
        });
        child.stdout.on('error', () => fail('failed'));
        child.stderr.on('error', () => fail('failed'));
        child.on('error', () => fail('unavailable'));
        child.stdin.on('error', () => fail('failed'));
        child.on('close', (code, closeSignal) => {
          if (settled) return;
          if (pendingLine.trim()) event(pendingLine);
          if (settled) return;
          if (code !== 0 || closeSignal) { fail(failureCode(stderr)); return; }
          if (!threadId || !completed || typeof content !== 'string' || !content.trim()) { fail('protocol'); return; }
          try { const parsed = JSON.parse(content); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(); }
          catch (_) { fail('protocol'); return; }
          settled = true; cleanup();
          resolve({ content, receipt: { provider: 'Codex', transport: 'codex-cli', threadId,
            model: safeModel(stderr), usage, startedAt, completedAt: new Date().toISOString(), ephemeral: true, exitCode: 0,
            warnings: Array.from(warningCounts, ([code, count]) => ({ code, count })) } });
        });
        if (signal) {
          signal.addEventListener('abort', abort, { once: true });
          if (signal.aborted) { abort(); return; }
        }
        timer = setTimeout(() => fail('timeout'), timeoutMs);
        child.stdin.end(prompt, 'utf8');
      } catch (_) { fail('unavailable'); }
    });
  };
}

const runCodex = createRunner();
module.exports = { runCodex, findExecutable, CodexError,
  _createRunnerForTests: createRunner, _environmentForTests: environment,
  _argumentsForTests: argumentsForRun, DISABLED_FEATURES };
