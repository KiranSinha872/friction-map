import { themes, sample, rank, keywordLabels, maxNotes, validateReport } from './engine.js';

const $ = id => document.getElementById(id);
const storageKey = 'friction-map.workspace.v1';
const sharedId = new URL(location.href).searchParams.get('report');
let current = readDraft();
let activeNote;
let worker;
let busy = false;
let snapshotVersion = 0;

function readDraft() {
  const example = {title:'Service operations audit',notes:sample,mode:'keyword',labels:keywordLabels(sample)};
  try {
    const draft = JSON.parse(localStorage.getItem(storageKey));
    if (draft && typeof draft.title === 'string' && Array.isArray(draft.notes)) return draft;
  } catch { /* A fresh workspace remains usable without browser storage. */ }
  return example;
}

function persist() {
  if (sharedId) return;
  try { localStorage.setItem(storageKey,JSON.stringify(current)); }
  catch { message('This browser could not save your draft. Keep this tab open or export the report.'); }
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action) {
  const node = el('button',text);
  node.addEventListener('click',action);
  return node;
}

function message(text = '') {
  $('error').textContent = text;
  $('error').hidden = !text;
}

function invalidate() {
  snapshotVersion++;
  current.mode = null;
  current.labels = null;
  $('share-output').hidden = true;
}

function update() {
  persist();
  render();
}

function render() {
  $('title').value = current.title;
  $('workspace-actions').hidden = !!sharedId;
  $('editing').hidden = !!sharedId;
  $('analysis-actions').hidden = !!sharedId;
  $('share').hidden = !!sharedId;
  $('note-count').textContent = current.notes.length + (current.notes.length === 1 ? ' note' : ' notes');
  $('analyze').disabled = $('scan').disabled = busy || !current.notes.length;
  $('save-note').disabled = !activeNote && current.notes.length >= maxNotes;
  const oldTeam = $('team-filter').value;
  const teams = [...new Set(current.notes.map(note => note.team))].sort();
  $('team-filter').replaceChildren(new Option('All teams',''),...teams.map(team => new Option(team,team)));
  if (teams.includes(oldTeam)) $('team-filter').value = oldTeam;
  renderNotes();
  renderReport();
}

let removedNote;

function renderNotes() {
  const team = $('team-filter').value;
  const visible = current.notes.filter(note => !team || team === note.team);
  $('notes').replaceChildren(...visible.map(note => {
    const card = el('article',null,'note');
    const meta = el('div',null,'note-meta');
    const teamName = el('span',note.team,'team-name');
    teamName.title = note.team;
    meta.append(teamName,el('span',note.impact,'impact '+note.impact));
    if (!sharedId) {
      const controls = el('div',null,'note-controls');
      const edit = button('Edit',() => editNote(note));
      const remove = button('Remove',() => {
        removedNote = {note,index:current.notes.indexOf(note)};
        $('removed').hidden = false;
        if (activeNote === note.id) resetForm();
        current.notes = current.notes.filter(item => item.id !== note.id);
        invalidate();
        update();
        $('undo').focus();
      });
      edit.setAttribute('aria-label','Edit note from '+note.team+': '+note.text);
      remove.setAttribute('aria-label','Remove note from '+note.team+': '+note.text);
      controls.append(edit,remove);
      meta.append(controls);
    }
    card.append(meta,el('p',note.text));
    return card;
  }));
  if (!visible.length) $('notes').append(el('p','Start with one delay, repeated task, or missed handoff.','empty'));
}

function renderReport() {
  $('mode').hidden = !current.mode;
  $('mode').textContent = current.mode === 'semantic' ? 'Grouped by meaning' : 'Grouped by keyword';
  $('report-actions').hidden = !current.mode;
  $('status').textContent = busy ? 'Analyzing notes in this browser. The first run downloads the model.' :
    current.mode ? 'Impact points: high 3, medium 2, low 1.' : '';
  if (!current.labels) {
    const empty = el('div',null,'empty');
    empty.append(el('strong','Ready for review'),el('p','Run an analysis once you have a note to review.'));
    $('overview').hidden = true;
    $('report').replaceChildren(empty);
    return;
  }
  const notes = new Map(current.notes.map(note => [note.id,note]));
  const groups = rank(current.notes,current.labels);
  $('overview').hidden = false;
  $('overview-list').replaceChildren(...groups.slice(0,4).map(group => {
    const name = themes.find(item => item.id === group.theme).name;
    const row = el('li');
    const meter = el('meter');
    meter.max = groups[0].score;
    meter.value = group.score;
    meter.setAttribute('aria-label',name+' impact');
    row.append(el('span',name),meter,el('span',String(group.score),'chart-score'));
    return row;
  }));
  $('report').replaceChildren(...groups.map(group => {
    const theme = themes.find(item => item.id === group.theme);
    const card = el('article',null,'finding '+theme.color);
    const head = el('div',null,'finding-head');
    const count = group.ids.length;
    head.append(el('h4',theme.name),el('span',count+(count===1?' note':' notes')+' · '+group.score+(group.score===1?' impact point':' impact points'),'finding-meta'));
    const details = el('details',null,'evidence');
    const list = el('ul');
    list.append(...group.ids.map(id => {
      const note = notes.get(id);
      return el('li',note.team+' · '+note.impact+' — '+note.text);
    }));
    details.append(el('summary','View evidence'),list);
    card.append(head,el('p',theme.action),details);
    return card;
  }));
}

function editNote(note) {
  activeNote = note.id;
  const fields = $('note-form').elements;
  fields.team.value = note.team;
  fields.impact.value = note.impact;
  fields.text.value = note.text;
  $('save-note').textContent = 'Update note';
  $('save-note').disabled = false;
  $('cancel-note').hidden = false;
  $('add').open = true;
  fields.text.focus();
}

function resetForm() {
  activeNote = null;
  $('note-form').reset();
  $('cancel-note').hidden = true;
  $('save-note').textContent = 'Save note';
  $('add').open = false;
}

function analyze() {
  const version = snapshotVersion;
  message();
  busy = true;
  render();
  const finish = result => {
    clearTimeout(timer);
    busy = false;
    if (version === snapshotVersion) {
      if (result.error) message(result.error);
      else {
        current.mode = 'semantic';
        current.labels = result.labels;
        $('share-output').hidden = true;
      }
    }
    update();
  };
  const abort = error => {
    worker?.terminate();
    worker = null;
    finish({error});
  };
  const timer = setTimeout(() => abort('The AI download or analysis timed out. Retry or use Quick scan.'),120000);
  try {
    worker ??= new Worker('./model.js',{type:'module'});
    worker.onmessage = event => finish(event.data);
    worker.onerror = () => abort('The browser could not start the model. Retry or use Quick scan.');
    worker.postMessage(current.notes);
  } catch {
    abort('The browser could not start the model. Use Quick scan.');
  }
}

function markdownReport() {
  const lines = ['# '+(current.title.trim() || 'Workflow report'),'','Analysis: '+(current.mode === 'semantic' ? 'MiniLM semantic classifier' : 'Keyword scan'),''];
  const notes = new Map(current.notes.map(note => [note.id,note]));
  for (const group of rank(current.notes,current.labels)) {
    const theme = themes.find(item => item.id === group.theme);
    lines.push('## '+theme.name,'',group.ids.length+' notes · '+group.score+' impact points','',theme.action,'');
    for (const id of group.ids) {
      const note = notes.get(id);
      lines.push('- **'+note.team+' ('+note.impact+')** — '+note.text.replaceAll('\n',' '));
    }
    lines.push('');
  }
  return lines.join('\n');
}

$('title').addEventListener('input',event => {
  current.title = event.target.value;
  $('share-output').hidden = true;
  persist();
});
$('team-filter').addEventListener('change',renderNotes);
$('cancel-note').addEventListener('click',resetForm);
$('note-form').addEventListener('submit',event => {
  event.preventDefault();
  const fields = new FormData(event.target);
  const team = fields.get('team').trim();
  const text = fields.get('text').trim();
  if (!team || text.length < 8) return message('Enter a team and an observation of at least 8 characters.');
  if (!activeNote && current.notes.length >= maxNotes) return message('This workspace supports up to '+maxNotes+' notes.');
  const note = {id:activeNote ?? crypto.randomUUID(),team,text,impact:fields.get('impact')};
  current.notes = activeNote ? current.notes.map(item => item.id === activeNote ? note : item) : [...current.notes,note];
  $('team-filter').value = '';
  resetForm();
  message();
  invalidate();
  update();
});

let replacement;
function requestReplacement(notes) {
  const mode = notes.length ? 'keyword' : null;
  replacement = {title:notes.length ? 'Service operations audit' : '',notes,mode,labels:mode ? keywordLabels(notes) : null};
  if (current.notes.length && JSON.stringify(current.notes) !== JSON.stringify(sample)) $('replace-confirm').showModal();
  else replaceWorkspace();
}

function replaceWorkspace() {
  removedNote = null;
  $('removed').hidden = true;
  invalidate();
  current = replacement;
  $('team-filter').value = '';
  resetForm();
  message();
  update();
}

$('replace-confirm').addEventListener('close',() => {
  if ($('replace-confirm').returnValue === 'replace') replaceWorkspace();
  $('replace-confirm').returnValue = '';
});
$('load-sample').addEventListener('click',() => requestReplacement(sample));
$('new-workspace').addEventListener('click',() => requestReplacement([]));
$('analyze').addEventListener('click',analyze);
$('scan').addEventListener('click',() => {
  message();
  current.mode = 'keyword';
  current.labels = keywordLabels(current.notes);
  $('share-output').hidden = true;
  update();
});
$('download').addEventListener('click',() => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([markdownReport()],{type:'text/markdown;charset=utf-8'}));
  link.download = 'friction-report.md';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),1000);
});
$('share').addEventListener('click',() => $('share-confirm').showModal());
$('share-confirm').addEventListener('close',async () => {
  if ($('share-confirm').returnValue !== 'share') return;
  $('share-confirm').returnValue = '';
  const submitted = JSON.stringify({...current,title:current.title.trim() || 'Workflow report'});
  $('share').disabled = true;
  message();
  try {
    const response = await fetch('./api/reports',{method:'POST',headers:{'Content-Type':'application/json'},body:submitted});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not create a share link.');
    const link = new URL('./',location.href);
    link.searchParams.set('report',result.id);
    $('share-link').value = link.href;
    $('share-output').hidden = false;
    $('share-link').focus();
    $('share-link').select();
  } catch (error) { message(error.message); }
  finally { $('share').disabled = false; }
});
$('copy').addEventListener('click',async () => {
  try {
    await navigator.clipboard.writeText($('share-link').value);
    $('status').textContent = 'Share link copied.';
  } catch { $('share-link').select(); message('Copy the selected share URL from the field.'); }
});

async function openSharedReport() {
  current = {title:'',notes:[],mode:null,labels:null};
  $('workspace-heading').textContent = 'Shared workflow report';
  $('workspace-description').textContent = 'Loading snapshot…';
  render();
  try {
    const response = await fetch('./api/reports/'+encodeURIComponent(sharedId));
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error);
    const report = validateReport(payload);
    if (!report) throw new Error('This report could not be opened.');
    current = report;
    $('workspace-heading').textContent = current.title;
    $('workspace-description').textContent = 'Read-only snapshot';
  } catch (error) {
    $('workspace-description').textContent = 'Snapshot unavailable';
    message(error.message || 'The report could not be opened.');
  }
  render();
}

$('undo').addEventListener('click',() => {
  if (!removedNote || sharedId) return;
  if (current.notes.length >= maxNotes) return message('The workspace is full.');
  const notes = [...current.notes];
  notes.splice(removedNote.index,0,removedNote.note);
  current.notes = notes;
  removedNote = null;
  $('removed').hidden = true;
  invalidate();
  update();
  $('add').querySelector('summary').focus();
});

document.addEventListener('keydown',event => {
  if (sharedId || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      event.repeat || event.isComposing || document.querySelector('dialog[open]')) return;
  if (event.code === 'KeyN') {
    event.preventDefault();
    $('add').open = true;
    $('note-form').elements.text.focus();
  } else if (event.key === 'Enter' && !$('analyze').disabled) {
    event.preventDefault();
    $('analyze').click();
  }
});

if (sharedId) openSharedReport();
else render();
