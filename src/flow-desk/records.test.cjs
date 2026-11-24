const assert=require('node:assert/strict');
const {project,date}=require('./records');
const row=(name,fm,mtime=1)=>({path:`records/${name}.md`,name,fm,mtime});
const rows=[
 row('mine',{record_type:'personal-task',owner:'self',status:'todo',due:'2026-11-30'}),
 row('no-date',{record_type:'personal-task',owner:'self',status:'todo'}),
 row('blocked',{record_type:'personal-task',owner:'self',status:'waiting',due:'2026-11-21'}),
 row('other',{record_type:'personal-task',owner:'other',status:'todo',due:'2026-11-20'}),
 row('case',{record_type:'case',status:'waiting',next_actor:'teacher',due:'2026-11-22'}),
 row('case-self',{record_type:'case',status:'waiting',next_actor:'self'}),
 row('case-missing-actor',{record_type:'case',status:'waiting'}),
 row('project',{record_type:'project',status:'active',next_milestone:'next'}),
 row('done',{record_type:'personal-task',status:'done',owner:'self',due:'2026-11-01'},10),
 row('completed-project',{record_type:'project',status:'completed'}),
 {...row('outside',{record_type:'personal-task',status:'todo',owner:'self'}),path:'Templates/outside.md'},
 row('email',{record_type:'email',status:'draft',due:'2026-11-20'}),
 row('missing',{})
];
const p=project(rows);
assert.deepEqual(p.priorities.map(r=>r.name),['mine','no-date']);
assert.deepEqual(p.waiting.map(r=>r.name),['case','case-missing-actor']); // Existing Bases includes missing next_actor; no repair here.
assert.deepEqual(p.deadlines.map(r=>r.name),['blocked','case','mine']);
assert.deepEqual(p.projects.map(r=>r.name),['project']);
assert.equal(p.recent[0].name,'done');
assert.equal(p.recent.length,12);
assert.deepEqual(project([]),{priorities:[],waiting:[],deadlines:[],projects:[],recent:[]});
assert.equal(date('tomorrow'),'');
assert.equal(date('2026-02-31'),'');
const snapshot=JSON.stringify(rows);project(rows);assert.equal(JSON.stringify(rows),snapshot);
console.log('PASS: scope, ownership, per-type status, waiting actor, dates, empty state and read-only projections');
