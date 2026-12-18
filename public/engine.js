export const themes = [
  { id:'handoffs', name:'Handoffs & ownership', color:'violet', prompt:'Nobody owns the next step, tickets bounce between teams, unclear responsibility and missed handoffs.', words:/handoff|owner|bounce|responsib|team to|between teams/i, action:'Assign one accountable owner and define what a complete handoff includes.' },
  { id:'approvals', name:'Approval delays', color:'amber', prompt:'Waiting for a manager to sign off, delayed review or authorization, approval queues and escalation.', words:/approv|sign.off|review|escalat|authoriz/i, action:'Set a review deadline and name a backup approver.' },
  { id:'manual', name:'Manual rework', color:'rose', prompt:'People repeatedly copy and paste, retype the same details, or reconcile spreadsheets manually.', words:/copy|paste|retyp|duplicate|manual|spreadsheet|re.enter/i, action:'Capture the information once in a shared template and remove duplicate entry.' },
  { id:'access', name:'Tools & access', color:'blue', prompt:'Missing account permissions, system access blocked, credentials and incompatible or broken tools.', words:/access|permission|account|credential|tool|login|system/i, action:'Add access provisioning to the start of the workflow and track unresolved requests.' },
  { id:'visibility', name:'Status visibility', color:'green', prompt:'No one can see progress, people repeatedly ask for status, missing updates and scattered information.', words:/status|visibility|progress|track|update|scattered/i, action:'Make status and next steps visible in a single shared tracker.' },
  { id:'other', name:'Needs review', color:'slate', prompt:'A general observation without a clear recurring workflow obstacle.', action:'Read these notes and decide whether a new theme is needed.' }
];

export const sample = [
  ['Onboarding','high','New hires wait two days for a manager to approve equipment requests.'],
  ['Onboarding','medium','A laptop order sits in a review queue when the department lead is away.'],
  ['Onboarding','high','People cannot open the ticketing system on day one because the account was never provisioned.'],
  ['Operations','medium','We copy the same customer details from the intake form into two spreadsheets.'],
  ['Operations','high','Staff retype every invoice amount into a second tracker before reconciling the totals.'],
  ['Operations','low','The team manually pastes completed orders from one spreadsheet into another each Friday.'],
  ['Support','high','Urgent requests bounce between Support and Operations because neither team owns the handoff.'],
  ['Support','medium','When a case changes teams, there is no named owner for the next step.'],
  ['Support','low','People ask in chat for progress updates because nobody can see the current status.']
].map(([team,impact,text], index) => ({id:'demo-' + (index+1), team, impact, text}));

export const maxNotes = 60;
export const impacts = { high:3, medium:2, low:1 };

export function rank(notes, classifications) {
  const groups = new Map();
  for (const note of notes) {
    const theme = themes.find(item => item.id === classifications[note.id]) ?? themes.at(-1);
    const group = groups.get(theme.id) ?? {theme:theme.id, score:0, ids:[]};
    group.ids.push(note.id);
    group.score += impacts[note.impact];
    groups.set(theme.id, group);
  }
  return [...groups.values()].sort((a,b) => b.score-a.score || b.ids.length-a.ids.length || a.theme.localeCompare(b.theme));
}

export function keywordLabels(notes) {
  return Object.fromEntries(notes.map(note => [note.id, themes.find(theme => theme.words?.test(note.text))?.id ?? 'other']));
}

export function embeddingLabels(notes, vectors) {
  const candidates = themes.slice(0,-1);
  return Object.fromEntries(notes.map((note,index) => {
    const vector = vectors[candidates.length + index];
    const scores = candidates.map((theme, position) => ({
      id:theme.id, score:vector.reduce((sum,value,i) => sum + value * vectors[position][i], 0)
    })).sort((a,b) => b.score-a.score);
    return [note.id, scores[0].score >= 0.25 && scores[0].score-scores[1].score >= 0.025 ? scores[0].id : 'other'];
  }));
}

export function validateReport(value) {
  if (!value || typeof value.title !== 'string' || !value.title.trim() || value.title.length > 80 ||
      !['semantic','keyword'].includes(value.mode) || !Array.isArray(value.notes) ||
      value.notes.length < 1 || value.notes.length > maxNotes || !value.labels || typeof value.labels !== 'object') return null;
  const notes = [];
  const labels = Object.create(null);
  const seen = new Set();
  for (const note of value.notes) {
    if (!note || typeof note.id !== 'string' || !/^[\w-]{1,70}$/.test(note.id) || seen.has(note.id) ||
        typeof note.team !== 'string' || !note.team.trim() || note.team.length > 40 ||
        typeof note.text !== 'string' || note.text.trim().length < 8 || note.text.length > 500 ||
        !Object.hasOwn(impacts,note.impact) || !themes.some(theme => theme.id === value.labels[note.id])) return null;
    seen.add(note.id);
    notes.push({id:note.id, team:note.team.trim(), text:note.text.trim(), impact:note.impact});
    labels[note.id] = value.labels[note.id];
  }
  return {title:value.title.trim(), mode:value.mode, notes, labels};
}
