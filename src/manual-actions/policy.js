'use strict';

const BUSINESS_TYPES = new Set(['personal-task', 'case', 'project', 'person', 'organisation']);
const ACTIVE_TASK_STATES = new Set(['todo', 'waiting', 'paused']);
const PROTECTED_SEGMENTS = new Set([
  'templates', 'views', 'pages', 'docs', 'rules', 'system', 'sys',
  '模板', '系统', '规则', '文档',
]);
const PROTECTED_NAMES = /^(?:current|handoff|workbench|agents|readme|rules|system|sys|templates|views|pages|docs|规则|系统|模板)(?:$|[\s._-])|(?:^|[\s._-])(?:current|handoff)(?:$|[\s._-])|工作规则|规则文档|设计说明|系统说明|使用说明|操作说明|开发产物保留|清理清单|数据模型|ui-design-baseline|development-artifact-(?:retention|cleanup-inventory)/i;

function normalizePath(path) {
  if (typeof path !== 'string' || !path || path !== path.trim() || /[\x00-\x1f\x7f:]/.test(path)) return null;
  const normalized = path.replace(/\\/g, '/');
  if (normalized.startsWith('/')) return null;
  const parts = normalized.split('/').filter(Boolean);
  if (!parts.length || parts.some(part => part === '.' || part === '..' || part !== part.trim() || /[. ]$/.test(part))) return null;
  return parts.join('/');
}

function businessKind(path, frontmatter) {
  const normalized = normalizePath(path);
  if (!normalized || !frontmatter || typeof frontmatter !== 'object' || Array.isArray(frontmatter)) return null;
  const parts = normalized.split('/');
  const root = parts[0].toLowerCase();
  if (parts.length < 2 || !['records', 'inbox'].includes(root) || !/\.md$/i.test(normalized)) return null;
  if (parts.some(part => part.startsWith('.') || PROTECTED_SEGMENTS.has(part.toLowerCase()))) return null;
  const basename = parts[parts.length - 1].slice(0, -3);
  if (PROTECTED_NAMES.test(basename)) return null;
  if (BUSINESS_TYPES.has(frontmatter.record_type)) return frontmatter.record_type;
  if (root === 'inbox' && frontmatter.record_type == null && ['unprocessed', 'processed'].includes(frontmatter.inbox_status)) return 'inbox';
  return null;
}

function resolvePointer(link, casePath, resolver) {
  if (typeof link !== 'string') return null;
  const match = /^\[\[([^\[\]\r\n]+)\]\]$/.exec(link.trim());
  if (!match) return null;
  let target = match[1].split('|', 1)[0].split('#', 1)[0].trim();
  const explicitlyRelative = target.startsWith('./') || target.startsWith('.\\');
  if (explicitlyRelative) target = target.slice(2);
  const normalized = normalizePath(target);
  if (!normalized) return null;
  const linkPath = normalized.replace(/\.md$/i, '');
  if (typeof resolver === 'function') {
    let resolved;
    try {
      resolved = resolver(linkPath, casePath);
    } catch (_) {
      return null;
    }
    if (resolved != null) {
      const path = normalizePath(typeof resolved === 'string' ? resolved : resolved.path);
      return path && /\.md$/i.test(path) ? path : null;
    }
  }
  const withExtension = /\.md$/i.test(normalized) ? normalized : normalized + '.md';
  // A missing cache never authorizes a vault-wide search for a matching basename.
  if (!explicitlyRelative && normalized.includes('/')) return withExtension;
  const source = normalizePath(casePath);
  if (!source || !/\.md$/i.test(source)) return null;
  const parent = source.includes('/') ? source.slice(0, source.lastIndexOf('/') + 1) : '';
  return normalizePath(parent + withExtension);
}

function canUndo(token, current) {
  if (!token || !current || token.valid !== true || current.valid !== true) return false;
  if (!token.fileRef || typeof token.fileRef !== 'object' || token.fileRef !== current.fileRef) return false;
  if (typeof token.nonce !== 'string' || !token.nonce || token.nonce !== current.nonce) return false;
  const path = normalizePath(token.path);
  if (!path || path !== token.path || current.path !== path) return false;
  if (!BUSINESS_TYPES.has(token.kind) || token.kind !== current.kind) return false;
  if (businessKind(path, { record_type: token.kind }) !== token.kind) return false;
  if (typeof token.hash !== 'string' || !token.hash || token.hash !== current.hash) return false;
  if (!Number.isSafeInteger(token.revision) || token.revision < 0 || token.revision !== current.revision) return false;
  if (![token.createdAt, token.expiresAt, current.now].every(Number.isFinite)) return false;
  if (token.createdAt > current.now || current.now >= token.expiresAt) return false;
  // Unknown reference state is unsafe: the caller must positively establish none.
  return current.hasReferences === false;
}

function pointerShouldClear(taskFrontmatter) {
  return !taskFrontmatter || taskFrontmatter.record_type !== 'personal-task' || !ACTIVE_TASK_STATES.has(taskFrontmatter.status);
}

module.exports = { normalizePath, businessKind, resolvePointer, canUndo, pointerShouldClear };
