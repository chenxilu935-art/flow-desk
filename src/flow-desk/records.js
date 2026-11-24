'use strict';

// Read-only display projections of the existing Bases. No model or write API.
const active = fm => ({'personal-task':['todo','waiting','paused'],case:['open','waiting'],project:['planned','active','waiting']}[fm.record_type] || []).includes(fm.status);
const inScope = path => /^(records|Inbox)\/.+\.md$/i.test(path);
const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value ? value : '';
const compare = (a,b) => (date(a.fm.due) || '9999').localeCompare(date(b.fm.due) || '9999') || a.path.localeCompare(b.path);
function project(rows) {
  const all = rows.filter(row => inScope(row.path));
  return {
    priorities: all.filter(({fm}) => fm.record_type === 'personal-task' && fm.owner === 'self' && fm.status === 'todo').sort(compare),
    waiting: all.filter(({fm}) => fm.record_type === 'case' && fm.status === 'waiting' && fm.next_actor !== 'self'),
    deadlines: all.filter(({fm}) => active(fm) && (fm.record_type !== 'personal-task' || fm.owner === 'self') && date(fm.due)).sort(compare),
    projects: all.filter(({fm}) => fm.record_type === 'project' && active(fm)),
    recent: all.slice().sort((a,b) => b.mtime-a.mtime),
  };
}
module.exports = { project, date, inScope };
