/* Ammar Pipes CRM: runs in the browser, data lives in Supabase.
   Access rules are enforced in the database (supabase/migrations); hiding a button here is only for tidiness. */
(function () {
'use strict';
if (window.top !== window.self) { document.body.textContent = 'Open the CRM in its own tab.'; return; } // no embedding in other sites

const STATUSES = ['New', 'Contacted', 'Site visit', 'Quotation sent', 'Negotiation', 'Won', 'Lost'];
const OPEN = STATUSES.slice(0, 5);
const PSTATUSES = ['Not started', 'In progress', 'On hold', 'Completed', 'Cancelled'];
const SOURCES = ['Website', 'Phone', 'WhatsApp', 'Email', 'Referral', 'Exhibition', 'Walk-in', 'Other'];
const SERVICES = ['Compressed Air Aluminium Piping', 'High Pressure Weld Free Piping', 'Argon, CO2 & Gas Pipeline', 'SS Pipeline for Pharma', 'PPR Pipeline', 'MS & GI Pipeline', 'Copper Pipeline', 'Fire Hydrant Piping', 'PEB Structure', 'Other'];
const PLACES = ['Office', 'Site', 'Work from home'];
const LEAVE_TYPES = ['Casual leave', 'Sick leave', 'Earned leave', 'Unpaid leave', 'Comp off', 'Other'];
const TZ = 'Asia/Kolkata', IDLE = 10 * 3600e3;
const main = document.getElementById('main'), topBar = document.getElementById('top');

/* ---------- small helpers ---------- */
class Raw { constructor(s) { this.s = s; } }
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const show = v => v == null || v === false ? '' : v instanceof Raw ? v.s : Array.isArray(v) ? v.map(show).join('') : esc(v);
// html`...` escapes everything put into it, so names and notes can never run as code
const html = (parts, ...vals) => new Raw(parts.reduce((o, p, i) => o + show(vals[i - 1]) + p));
const lines = s => new Raw(esc(s || '').replace(/\n/g, '<br>'));

const part = (v, o, tz = TZ) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...o }).format(new Date(v));
const iso = v => new Date(v).toLocaleDateString('sv-SE', { timeZone: TZ });         // timestamp -> YYYY-MM-DD in India
const today = () => iso(Date.now());
const dayFmt = (v, o) => part(v + 'T00:00:00Z', o, 'UTC');                            // plain dates have no time zone
const DMY = { day: '2-digit', month: 'short', year: 'numeric' };
const d = v => !v ? '—' : v.length === 10 ? dayFmt(v, DMY) : part(v, DMY);
const tm = v => v ? part(v, { hour: 'numeric', minute: '2-digit', hour12: true }) : '—';
const dt = v => v ? d(v) + ', ' + tm(v) : '—';
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const addMonths = (m, n) => { const x = new Date(m + '-01T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 7); };
const sunday = day => new Date(day + 'T00:00:00Z').getUTCDay() === 0;
const range = (a, b) => { const o = []; for (let x = a; x <= b; x = addDays(x, 1)) o.push(x); return o; };
const hrs = (a, b) => { if (!a || !b) return '—'; const m = Math.max(0, Math.round((new Date(b) - new Date(a)) / 6e4)); return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm'; };
const inr = n => '₹' + Number(n).toLocaleString('en-IN');
const num = n => String(Math.round(n * 10) / 10);
const daysLabel = n => num(+n) + (+n === 1 ? ' day' : ' days');
const pill = s => html`<span class="pill s-${s.toLowerCase().replace(/ /g, '-')}">${s}</span>`;
const options = (items, sel) => items.map(x => { const [v, l] = Array.isArray(x) ? x : [x, x]; return html`<option value="${v}"${String(v) === String(sel ?? '') ? new Raw(' selected') : ''}>${l}</option>`; });
const url = (page, o = {}) => { const q = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)).toString(); return '#/' + page + (q ? '?' + q : ''); };
const csv = (name, rows) => { // a leading = + - @ would run as a formula in Excel, so it gets an apostrophe
  const cell = v => '"' + String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
};

/* ---------- data ---------- */
let sb, me = null, people = [], flash = '', notice = '';
const admin = () => me.role === 'admin';
const team = () => people.filter(p => p.active).map(p => [p.id, p.name]);
const nameOf = (id, none) => people.find(p => p.id === id)?.name ?? none;
const run = async q => { const { data, error, count } = await q; if (error) throw error; return count ?? data; };
const rpc = (f, a) => run(sb.rpc(f, a));
const all = async make => { const o = []; for (;;) { const r = await run(make().range(o.length, o.length + 999)); o.push(...r); if (r.length < 1000) return o; } }; // the API returns 1000 rows at a time
const count = f => run(f(sb.from('leads').select('id', { count: 'exact', head: true })));
const friendly = e => {
  if (e.code === 'P0001') return e.message;                             // our own messages from the database
  if (e.code === '42501') return 'You are not allowed to do that.';
  if (/"(projects|campaigns)_check"/.test(e.message)) return 'The finish date is before the start date.';
  if (e.code === '23514' || e.code === '22P02' || e.code === '22001') return 'One of the values is not valid. Please check and try again.';
  if (/fetch|network/i.test(e.message || '')) return 'No connection to the server. Check your internet and try again.';
  return 'Something went wrong. Please try again.';
};

async function adminCall(body) {
  const { data, error } = await sb.functions.invoke('crm-admin', { body });
  if (error) { const m = await error.context?.json?.().catch(() => null); throw { code: 'P0001', message: m?.error || 'The team service did not answer. Please try again.' }; }
  return data.message;
}

/* ---------- pages ---------- */
const NAV = [['dashboard', 'Dashboard'], ['leads', 'Leads'], ['contacts', 'Contacts'], ['accounts', 'Accounts'], ['projects', 'Projects'], ['tasks', 'Tasks'], ['meetings', 'Meetings'], ['calls', 'Calls'], ['visits', 'Visits'], ['campaigns', 'Campaigns'], ['documents', 'Documents'], ['reports', 'Reports'], ['updates', 'Updates'], ['attendance', 'Attendance'], ['leave', 'Leave'], ['team', 'Team'], ['website', 'Website changes'], ['account', 'My account']];
const pages = {};

function attCard(a, lv) {
  const day = dayFmt(today(), { weekday: 'long', ...DMY });
  if (!a) return html`<div class="card att"><div><b>${lv ? 'You are on ' + lv.type.toLowerCase() + ' today.' : 'You have not checked in today.'}</b><span class="muted">${day}</span></div>
    <form data-act="checkIn" class="att-form"><select name="place" aria-label="Where are you working today">${options(PLACES, 'Office')}</select>
    <input name="note" maxlength="200" placeholder="Site name / note (optional)" aria-label="Note"><button class="btn">Check in</button></form></div>`;
  if (!a.out_at) return html`<div class="card att in"><div><b>Checked in at ${tm(a.in_at)} · ${a.place}</b><span class="muted">${a.note || day}</span></div>
    <form data-act="checkOut" class="att-form"><input name="note" maxlength="200" placeholder="Work done today (optional)" aria-label="Note"><button class="btn">Check out</button></form></div>`;
  return html`<div class="card att done"><div><b>Day complete: ${tm(a.in_at)} – ${tm(a.out_at)} (${hrs(a.in_at, a.out_at)})</b><span class="muted">${a.place}${a.note ? ' · ' + a.note : ''}</span></div></div>`;
}
const myDay = async () => attCard(...await Promise.all([
  run(sb.from('attendance').select('*').eq('user_id', me.id).eq('day', today()).maybeSingle()),
  run(sb.from('leaves').select('type').eq('user_id', me.id).eq('status', 'approved').lte('start_day', today()).gte('end_day', today()).limit(1)).then(r => r[0])]));

pages.dashboard = async () => {
  const t = today(), mine = q => admin() ? q : q.eq('assigned_to', me.id);
  const tasksQ = () => sb.from('tasks').select('id,title,due', { count: 'exact' }).eq('status', 'open').eq('assigned_to', me.id);
  const [card, counts, fuDue, won, tasks, due, news, pend, inToday] = await Promise.all([
    myDay(), rpc('lead_counts'),
    count(q => mine(q.in('status', OPEN).lte('follow_up', t))),
    count(q => q.eq('status', 'Won').gte('updated_at', t.slice(0, 7) + '-01T00:00:00+05:30')),
    tasksQ().order('due', { nullsFirst: false }).limit(8).then(r => { if (r.error) throw r.error; return r; }),
    run(mine(sb.from('leads').select('id,name,company,follow_up').in('status', OPEN).lte('follow_up', addDays(t, 2))).order('follow_up').limit(8)),
    run(sb.from('updates').select('*').order('kind').order('id', { ascending: false }).limit(6)),
    admin() ? run(sb.from('leaves').select('id', { count: 'exact', head: true }).eq('status', 'pending')) : 0,
    admin() ? run(sb.from('attendance').select('user_id').eq('day', t)) : []]);
  const pipe = Object.fromEntries(counts.map(c => [c.status, c.n])), max = Math.max(1, ...Object.values(pipe));
  const worth = Object.fromEntries(counts.map(c => [c.status, c.total]));
  const money = [['Quotation sent', 'Quoted'], ['Negotiation', 'In negotiation'], ['Won', 'Won'], ['Lost', 'Lost']];
  const stats = [['New leads', pipe.New || 0, url('leads', { status: 'New' })], ['Follow-ups due', fuDue, url('leads', { due: 1 })], ['My open tasks', tasks.count, url('tasks', { who: 'me' })], ['Won this month', won, url('leads', { status: 'Won' })]];
  if (admin()) stats.push(['Leave requests', pend, '#/leave'], ['Checked in today', inToday.filter(a => team().some(p => p[0] === a.user_id)).length + ' / ' + team().length, '#/attendance']);
  return ['Dashboard', html`<h1>Hello, ${me.name.split(' ')[0]}</h1>${card}
  <div class="stats">${stats.map(([l, n, h]) => html`<a class="stat" href="${h}"><b>${n}</b><span>${l}</span></a>`)}</div>
  <h2>Order value</h2><div class="stats money">${money.map(([s, l]) => html`<a class="stat" href="${url('leads', { status: s })}"><b>${inr(worth[s] || 0)}</b><span>${l} · ${pipe[s] || 0} lead${pipe[s] === 1 ? '' : 's'}</span></a>`)}</div>
  <div class="cols"><section class="card"><h2>Follow-ups (next 2 days)</h2>${!due.length && html`<p class="muted">Nothing due.</p>`}
    <ul class="list">${due.map(l => html`<li><a href="${url('lead', { id: l.id })}">${l.name}</a> <span class="muted">${l.company}</span><span class="right ${l.follow_up < t ? 'late' : ''}">${d(l.follow_up)}</span></li>`)}</ul>
    <h2>My tasks</h2>${!tasks.data.length && html`<p class="muted">No open tasks.</p>`}
    <ul class="list">${tasks.data.map(x => html`<li><a href="${url('tasks', { who: 'me' })}">${x.title}</a><span class="right ${x.due && x.due < t ? 'late' : ''}">${d(x.due)}</span></li>`)}</ul></section>
  <section class="card"><h2>Lead pipeline</h2><div class="bars">${STATUSES.map(s => html`<a class="bar" href="${url('leads', { status: s })}"><span>${s}</span><i class="w${Math.round((pipe[s] || 0) / max * 20)}"></i><b>${pipe[s] || 0}</b></a>`)}</div>
    <h2>Latest updates</h2>${!news.length && html`<p class="muted">No updates yet.</p>`}
    <ul class="list">${news.map(n => html`<li class="post ${n.kind === 'announcement' ? 'ann' : ''}"><b>${nameOf(n.user_id, 'Former employee')}</b> <span class="muted">${dt(n.created_at)}</span><br>${lines(n.body.slice(0, 220))}</li>`)}</ul>
    <p><a href="#/updates">All updates ›</a></p></section></div>`];
};

function leadQuery(p) {
  let q = sb.from('leads').select('*').order('id', { ascending: false });
  const s = (p.q || '').replace(/["\\%*]/g, ' ').trim();
  if (s) q = q.or(['name', 'company', 'phone', 'email', 'city'].map(c => `${c}.ilike."%${s}%"`).join(','));
  if (p.status === 'open') q = q.in('status', OPEN); else if (STATUSES.includes(p.status)) q = q.eq('status', p.status);
  if (p.owner === 'none') q = q.is('assigned_to', null); else if (p.owner) q = q.eq('assigned_to', p.owner === 'me' ? me.id : p.owner);
  if (SOURCES.includes(p.source)) q = q.eq('source', p.source);
  if (p.due) q = q.lte('follow_up', today()).in('status', OPEN);
  return q;
}
const ownerOptions = sel => admin() ? options([['', 'Unassigned'], ...team()], sel) : options([['', 'Unassigned'], [me.id, 'Me']], sel);

pages.leads = async p => {
  // shortcut: shows the newest 300 matches, no paging; add paging if the list ever gets longer than that
  const rows = await run(leadQuery(p).limit(300)), t = today();
  return ['Leads', html`<div class="head"><h1>Leads</h1><div class="actions">${admin() && html`<button class="btn ghost" data-click="exportLeads">Export CSV</button>`}</div></div>
  <details class="card add"${!rows.length && new Raw(' open')}><summary>+ Add a lead</summary><form data-act="addLead" class="grid">
    <label>Name *<input name="name" required maxlength="100"></label><label>Company<input name="company" maxlength="120"></label>
    <label>Phone<input name="phone" maxlength="20" inputmode="tel"></label><label>Email<input type="email" name="email" maxlength="120"></label>
    <label>City<input name="city" maxlength="60"></label><label>Requirement<select name="service">${options(SERVICES)}</select></label>
    <label>Source<select name="source">${options(SOURCES, 'Phone')}</select></label><label>Approx. value (₹)<input name="value" inputmode="numeric" maxlength="12"></label>
    <label>Follow-up date<input type="date" name="follow_up"></label><label>Assign to<select name="assigned_to">${ownerOptions('')}</select></label>
    <label class="full">Details<textarea name="message" maxlength="3000" rows="3"></textarea></label><div class="full"><button class="btn">Add lead</button></div></form></details>
  <form class="filters" data-go="leads"><input type="search" name="q" placeholder="Search name, company, phone, city" aria-label="Search leads" value="${p.q}">
    <select name="status" aria-label="Status">${options([['', 'All statuses'], ['open', 'All open'], ...STATUSES], p.status)}</select>
    <select name="owner" aria-label="Owner">${options([['', 'Anyone'], ['me', 'Mine'], ['none', 'Unassigned'], ...(admin() ? team() : [])], p.owner)}</select>
    <select name="source" aria-label="Source">${options([['', 'Any source'], ...SOURCES], p.source)}</select><button class="btn ghost">Filter</button> <a href="#/leads">Clear</a></form>
  <div class="table"><table><thead><tr><th>Lead</th><th>Phone</th><th>Requirement</th><th>Value</th><th>Status</th><th>Owner</th><th>Follow-up</th><th>Added</th></tr></thead><tbody>
    ${rows.map(l => html`<tr><td><a href="${url('lead', { id: l.id })}"><b>${l.name}</b></a><br><span class="muted">${[l.company, l.city].filter(Boolean).join(' · ')}</span></td>
      <td>${l.phone ? html`<a href="tel:${l.phone.replace(/[^0-9+]/g, '')}">${l.phone}</a>` : '—'}</td><td>${l.service || '—'}<br><span class="muted">${l.source}</span></td><td>${l.value ? inr(l.value) : '—'}</td><td>${pill(l.status)}${l.status === 'Lost' && l.lost_reason && html`<br><span class="muted">${l.lost_reason}</span>`}</td>
      <td>${nameOf(l.assigned_to, 'Unassigned')}</td><td class="${l.follow_up && l.follow_up < t && OPEN.includes(l.status) ? 'late' : ''}">${d(l.follow_up)}</td><td>${d(l.created_at)}</td></tr>`)}
    ${!rows.length && html`<tr><td colspan="8" class="muted">No leads match.</td></tr>`}</tbody></table></div>
  <p><b>Total value: ${inr(rows.reduce((a, l) => a + l.value, 0))}</b></p>
  <p class="muted small">${rows.length} lead${rows.length === 1 ? '' : 's'} shown${rows.length === 300 ? ' (newest 300 — narrow the filters to see older ones)' : ''}.</p>`];
};

pages.lead = async p => {
  const id = +p.id || 0;
  const [l, notes] = await Promise.all([run(sb.from('leads').select('*').eq('id', id).maybeSingle()), run(sb.from('lead_notes').select('*').eq('lead_id', id).order('id', { ascending: false }))]);
  if (!l) return ['Lead not found', html`<div class="card"><h1>Lead not found</h1><p>It may have been deleted or assigned to someone else. <a href="#/leads">Back to leads</a></p></div>`];
  let wa = l.phone.replace(/\D/g, ''); if (wa.length === 10) wa = '91' + wa;
  const f = (label, name, max, extra = '') => html`<label>${label}<input name="${name}" maxlength="${max}" value="${l[name] || ''}"${new Raw(extra)}></label>`;
  return [l.name, html`<p><a href="#/leads">‹ All leads</a></p><div class="head"><h1>${l.name} ${pill(l.status)}</h1><div class="actions">
    ${l.phone && html`<a class="btn ghost" href="tel:${l.phone.replace(/[^0-9+]/g, '')}">Call</a> <a class="btn ghost" href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>`}
    ${l.email && html`<a class="btn ghost" href="mailto:${l.email}">Email</a>`} <a class="btn ghost" href="${url('projects', { lead: l.id })}">Make a project</a></div></div>
  <p class="muted">Added ${dt(l.created_at)} · Source: ${l.source} · Last change ${dt(l.updated_at)}</p>
  <div class="cols"><section class="card"><h2>Details</h2><form data-act="saveLead" data-id="${l.id}" class="grid">
    ${f('Name *', 'name', 100, ' required')}${f('Company', 'company', 120)}${f('Phone', 'phone', 20)}${f('Email', 'email', 120, ' type="email"')}${f('City', 'city', 60)}${f('Requirement', 'service', 120, ' list="svc"')}
    <label>Status<select name="status">${options(STATUSES, l.status)}</select></label><label>Source<select name="source">${options(SOURCES, l.source)}</select></label>
    <label class="full lost">Remark: why was the order lost?<textarea name="lost_reason" rows="2" maxlength="500" placeholder="Example: price too high, went with another supplier">${l.lost_reason}</textarea></label>
    ${f('Approx. value (₹)', 'value', 12, ' inputmode="numeric"')}${f('Follow-up date', 'follow_up', 10, ' type="date"')}
    <label class="full">Assigned to<select name="assigned_to">${ownerOptions(l.assigned_to)}</select></label>
    <label class="full">Enquiry / details<textarea name="message" rows="5" maxlength="3000">${l.message}</textarea></label><div class="full"><button class="btn">Save changes</button></div></form>
    <datalist id="svc">${options(SERVICES)}</datalist>
    ${admin() && html`<details class="danger"><summary>Delete this lead</summary><form data-act="deleteLead" data-id="${l.id}"><label class="check"><input type="checkbox" required> Yes, delete this lead and its notes for good</label><button class="btn red">Delete lead</button></form></details>`}</section>
  <section class="card"><h2>Activity</h2><form data-act="addNote" data-id="${l.id}" class="stack"><textarea name="body" rows="3" maxlength="3000" required aria-label="Note" placeholder="Call notes, site visit, quote sent…"></textarea><button class="btn">Add note</button></form>
    <ul class="timeline">${notes.map(n => html`<li><b>${n.user_id ? nameOf(n.user_id, 'Former employee') : 'Website'}</b> <span class="muted">${dt(n.created_at)}</span><br>${lines(n.body)}</li>`)}</ul></section></div>`];
};

const projectFields = (x, owner) => { const f = (label, name, max, extra = '') => html`<label>${label}<input name="${name}" maxlength="${max}" value="${x[name] || ''}"${new Raw(extra)}></label>`;
  return html`${f('Project name *', 'name', 160, ' required')}${f('Client / company', 'client', 120)}${f('Contact person', 'contact', 100)}${f('Phone', 'phone', 20, ' inputmode="tel"')}
    ${f('Site / city', 'site', 160)}${f('Type of work', 'service', 120, ' list="svc"')}${f('Project value (₹)', 'value', 12, ' inputmode="numeric"')}${f('Order / PO number', 'order_no', 60)}
    <label>Status<select name="status">${options(PSTATUSES, x.status)}</select></label><label>Handled by<select name="assigned_to">${ownerOptions(owner)}</select></label>
    ${f('Start date', 'start_date', 10, ' type="date"')}${f('Finish date', 'end_date', 10, ' type="date"')}
    <label class="full">Project details<textarea name="details" maxlength="5000" rows="5" placeholder="Scope, pipe sizes, materials, progress, payments…">${x.details}</textarea></label><datalist id="svc">${options(SERVICES)}</datalist>`; };
function projectQuery(p) {
  let q = sb.from('projects').select('*').order('id', { ascending: false });
  const s = (p.q || '').replace(/["\\%*]/g, ' ').trim();
  if (s) q = q.or(['name', 'client', 'contact', 'site', 'order_no'].map(c => `${c}.ilike."%${s}%"`).join(','));
  return PSTATUSES.includes(p.status) ? q.eq('status', p.status) : q;
}
pages.projects = async p => {
  // shortcut: shows the newest 300 matches, no paging, like the leads list
  const [rows, l] = await Promise.all([run(projectQuery(p).limit(300)), p.lead ? run(sb.from('leads').select('*').eq('id', +p.lead || 0).maybeSingle()) : null]), t = today();
  const fill = l ? { name: [l.company || l.name, l.service].filter(Boolean).join(' - '), client: l.company || l.name, contact: l.name, phone: l.phone, site: l.city, service: l.service, value: l.value, details: l.message } : {};
  return ['Projects', html`<div class="head"><h1>Projects</h1><div class="actions">${admin() && html`<button class="btn ghost" data-click="exportProjects">Export CSV</button>`}</div></div>
  <details class="card add"${(l || !rows.length) && new Raw(' open')}><summary>+ Add a project</summary><form data-act="addProject" data-id="${l?.id}" class="grid">${projectFields(fill, l?.assigned_to)}<div class="full"><button class="btn">Add project</button></div></form></details>
  <form class="filters" data-go="projects"><input type="search" name="q" placeholder="Search project, client, site, PO number" aria-label="Search projects" value="${p.q}">
    <select name="status" aria-label="Status">${options([['', 'All statuses'], ...PSTATUSES], p.status)}</select><button class="btn ghost">Filter</button> <a href="#/projects">Clear</a></form>
  <div class="table"><table><thead><tr><th>Project</th><th>Type of work</th><th>Value</th><th>Status</th><th>Handled by</th><th>Start</th><th>Finish</th></tr></thead><tbody>
    ${rows.map(x => html`<tr><td><a href="${url('project', { id: x.id })}"><b>${x.name}</b></a><br><span class="muted">${[x.client, x.site].filter(Boolean).join(' · ')}</span></td><td>${x.service || '—'}</td><td>${x.value ? inr(x.value) : '—'}</td><td>${pill(x.status)}</td>
      <td>${nameOf(x.assigned_to, 'Unassigned')}</td><td>${d(x.start_date)}</td><td class="${x.end_date && x.end_date < t && !['Completed', 'Cancelled'].includes(x.status) ? 'late' : ''}">${d(x.end_date)}</td></tr>`)}
    ${!rows.length && html`<tr><td colspan="7" class="muted">No projects here yet.</td></tr>`}</tbody></table></div>
  <p><b>Total value: ${inr(rows.reduce((a, x) => a + x.value, 0))}</b></p>
  <p class="muted small">${rows.length} project${rows.length === 1 ? '' : 's'} shown${rows.length === 300 ? ' (newest 300 — narrow the filters to see older ones)' : ''}.</p>`];
};
pages.project = async p => {
  const [x, linked] = await Promise.all([run(sb.from('projects').select('*').eq('id', +p.id || 0).maybeSingle()), related('project_id', +p.id || 0)]);
  if (!x) return ['Project not found', html`<div class="card"><h1>Project not found</h1><p>It may have been deleted or given to someone else. <a href="#/projects">Back to projects</a></p></div>`];
  return [x.name, html`<p><a href="#/projects">‹ All projects</a></p><div class="head"><h1>${x.name} ${pill(x.status)}</h1>${x.lead_id && html`<div class="actions"><a class="btn ghost" href="${url('lead', { id: x.lead_id })}">Open the lead</a></div>`}</div>
  <p class="muted">Added ${dt(x.created_at)} · Last change ${dt(x.updated_at)}</p>
  <section class="card"><form data-act="saveProject" data-id="${x.id}" class="grid">${projectFields(x, x.assigned_to)}<div class="full"><button class="btn">Save changes</button></div></form>
    ${admin() && html`<details class="danger"><summary>Delete this project</summary><form data-act="deleteProject" data-id="${x.id}"><label class="check"><input type="checkbox" required> Yes, delete this project for good</label><button class="btn red">Delete project</button></form></details>`}</section>${linked}`];
};

/* ---------- accounts, contacts, meetings, calls, visits, campaigns, documents: one list + form for all ---------- */
// field: [label, column, type, choices]; a label ending in * is required
const OWNER = ['Handled by', 'assigned_to', 'owner'], NOTES = ['Details', 'details', 'area'], ACC = ['Account (company)', 'account_id', 'account'], PROJ = ['Project', 'project_id', 'project'];
const activity = (kind, place) => ({ t: 'activities', kind, one: kind.toLowerCase(), sort: 'at', find: ['name', 'person', 'place'], states: ['Planned', 'Done', 'Cancelled'],
  f: [['Subject *', 'name', 'text', 160], ['Date and time', 'at', 'at'], ACC, PROJ, ['Person', 'person', 'text', 100], [place === 'Phone' ? 'Phone' : 'Place', place === 'Phone' ? 'phone' : 'place', 'text', place === 'Phone' ? 20 : 200], ['Status', 'status', 'pick', ['Planned', 'Done', 'Cancelled']], OWNER, ['Notes / result', 'details', 'area']],
  cols: ['at', 'account_id', 'person', 'status', 'assigned_to'] });
const SECT = {
  accounts: { t: 'accounts', one: 'account', hint: 'The companies you work with.', find: ['name', 'city', 'phone', 'gst_no'], f: [['Company name *', 'name', 'text', 160], ['Phone', 'phone', 'text', 20], ['Email', 'email', 'text', 120], ['Website', 'website', 'text', 200], ['GST number', 'gst_no', 'text', 20], ['City', 'city', 'text', 60], ['Address', 'address', 'area', 500], NOTES, OWNER], cols: ['phone', 'city', 'gst_no', 'assigned_to'] },
  contacts: { t: 'contacts', one: 'contact', hint: 'The people you speak to.', find: ['name', 'job', 'phone', 'email', 'city'], f: [['Name *', 'name', 'text', 160], ACC, ['Job title', 'job', 'text', 100], ['Phone', 'phone', 'text', 20], ['Email', 'email', 'text', 120], ['City', 'city', 'text', 60], OWNER, NOTES], cols: ['account_id', 'job', 'phone', 'email', 'assigned_to'] },
  meetings: activity('Meeting', 'Place'), calls: activity('Call', 'Phone'), visits: activity('Visit', 'Place'),
  campaigns: { t: 'campaigns', one: 'campaign', find: ['name', 'type'], states: ['Planned', 'Running', 'Finished', 'Cancelled'], f: [['Campaign name *', 'name', 'text', 160], ['Type', 'type', 'pick', ['Exhibition', 'Email', 'WhatsApp', 'Social media', 'Google ads', 'Phone calls', 'Other']], ['Status', 'status', 'pick', ['Planned', 'Running', 'Finished', 'Cancelled']], OWNER, ['Start date', 'start_date', 'date'], ['Finish date', 'end_date', 'date'], ['Budget (₹)', 'budget', 'money'], ['Spent (₹)', 'spent', 'money'], ['Details / result', 'details', 'area']], cols: ['type', 'status', 'start_date', 'end_date', 'budget', 'spent'] },
  documents: { t: 'documents', one: 'document', hint: 'PDF, Word, Excel, PowerPoint, DWG, CSV, text or photos, up to 10 MB each.', find: ['name'], f: [['Document name', 'name', 'text', 160], ACC, PROJ, OWNER, NOTES], cols: ['account_id', 'project_id', 'size', 'created_at', 'assigned_to'] },
};
const OFFICE = 'application/vnd.openxmlformats-officedocument.';
const DOC = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', dwg: 'image/vnd.dwg', txt: 'text/plain', csv: 'text/csv', doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint',
  docx: OFFICE + 'wordprocessingml.document', xlsx: OFFICE + 'spreadsheetml.sheet', pptx: OFFICE + 'presentationml.presentation' };
const extOf = n => (/\.([a-z]{3,4})$/i.exec(n || '') || [])[1]?.toLowerCase();
const clock = v => iso(v) + 'T' + part(v, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });            // timestamp -> value of a date-and-time box, India time
const titleOf = k => NAV.find(n => n[0] === k)[1];
const names = async t => (await all(() => sb.from(t).select('id,name').order('name').order('id'))).map(x => [x.id, x.name]);
const linksFor = async () => { const [account, project] = await Promise.all([names('accounts'), names('projects')]); return { account, project }; };
const linkName = (list, id) => !id ? '' : list.find(x => x[0] === id)?.[1] ?? '(not shared with you)';
const sectField = ([label, k, type, x], r, L) => {
  const need = label.endsWith('*') && new Raw(' required'), v = r[k] ?? '';
  if (type === 'area') return html`<label class="full">${label}<textarea name="${k}" rows="${x ? 2 : 4}" maxlength="${x || 5000}">${v}</textarea></label>`;
  if (type === 'pick') return html`<label>${label}<select name="${k}">${options(x, v)}</select></label>`;
  if (type === 'owner') return html`<label>${label}<select name="${k}">${ownerOptions(v)}</select></label>`;
  // an entry linked to something you can't see keeps its link when you save
  if (L[type]) return html`<label>${label}<select name="${k}">${options([['', '—'], ...L[type], ...(v && !L[type].some(o => String(o[0]) === String(v)) ? [[v, '(not shared with you)']] : [])], v)}</select></label>`;
  if (type === 'at') return html`<label>${label}<input type="datetime-local" name="${k}" value="${v && clock(v)}"></label>`;
  if (type === 'date') return html`<label>${label}<input type="date" name="${k}" value="${v}"></label>`;
  return html`<label>${label}<input name="${k}" value="${v || ''}" maxlength="${type === 'money' ? 12 : x}"${type === 'money' && new Raw(' inputmode="numeric"')}${need}></label>`;
};
const sectRow = (S, f) => Object.fromEntries(S.f.map(([, k, type]) => [k, type === 'money' ? +(f[k] || '').replace(/\D/g, '') || 0 : type === 'at' ? (f[k] ? f[k] + ':00+05:30' : null) : ['date', 'owner', 'account', 'project'].includes(type) ? f[k] || null : f[k]]));
const sectCell = (k, r, L) => k === 'status' ? pill(r.status) : k === 'assigned_to' ? nameOf(r[k], 'Unassigned') : k === 'account_id' ? linkName(L.account, r[k]) || '—' : k === 'project_id' ? linkName(L.project, r[k]) || '—'
  : k === 'at' ? dt(r.at) : /_date$|_at$/.test(k) ? d(r[k]) : k === 'budget' || k === 'spent' ? (r[k] ? inr(r[k]) : '—') : k === 'size' ? Math.max(1, Math.round(r.size / 1024)) + ' KB' : r[k] || '—';
function sectQuery(S, p) {
  let q = sb.from(S.t).select('*').order(S.sort || 'id', { ascending: false, nullsFirst: false }).order('id', { ascending: false });
  if (S.kind) q = q.eq('kind', S.kind);
  const s = (p.q || '').replace(/["\\%*]/g, ' ').trim();
  if (s) q = q.or(S.find.map(c => `${c}.ilike."%${s}%"`).join(','));
  if (S.states?.includes(p.status)) q = q.eq('status', p.status);
  for (const k of ['account_id', 'project_id']) if (+p[k]) q = q.eq(k, +p[k]);
  return q;
}
async function related(col, id) {
  const keys = Object.keys(SECT).filter(k => SECT[k].f.some(x => x[1] === col)), sets = await Promise.all(keys.map(k => run(sectQuery(SECT[k], { [col]: id }).limit(50))));
  return html`<section class="card">${keys.map((k, i) => html`<h2>${titleOf(k)} <a class="small" href="${url(k, { [col]: id, add: 1 })}">+ Add</a></h2>
    <ul class="list">${sets[i].map(r => html`<li><a href="${url(k, { id: r.id })}">${r.name}</a> <span class="muted">${r.job || r.person}</span><span class="right">${r.status ? pill(r.status) : ''} ${r.at ? dt(r.at) : ''}</span></li>`)}${!sets[i].length && html`<li class="muted">None yet.</li>`}</ul>`)}</section>`;
}
const section = key => async p => {
  const S = SECT[key], L = await linksFor(), title = titleOf(key), label = k => S.f.find(x => x[1] === k)?.[0].replace(' *', '') ?? { size: 'Size', created_at: 'Added' }[k], t = new Date().toISOString();
  if (p.id) {
    const id = +p.id || 0, [r, linked] = await Promise.all([run(sb.from(S.t).select('*').eq('id', id).maybeSingle()), key === 'accounts' && related('account_id', id)]);
    if (!r) return ['Not found', html`<div class="card"><h1>Not found</h1><p>It may have been deleted or given to someone else. <a href="#/${key}">Back to ${title.toLowerCase()}</a></p></div>`];
    return [r.name, html`<p><a href="#/${key}">‹ All ${title.toLowerCase()}</a></p><div class="head"><h1>${r.name} ${r.status && pill(r.status)}</h1><div class="actions">
      ${r.path && html`<button class="btn" data-click="openDoc" data-path="${r.path}" data-name="${r.name}">Download</button>`}${r.phone && html`<a class="btn ghost" href="tel:${r.phone.replace(/[^0-9+]/g, '')}">Call</a>`} ${r.email && html`<a class="btn ghost" href="mailto:${r.email}">Email</a>`}</div></div>
    <p class="muted">Added ${dt(r.created_at)} by ${nameOf(r.created_by, '—')} · Last change ${dt(r.updated_at)}</p>
    <section class="card"><form data-act="saveRec" data-id="${key}:${r.id}" class="grid">${S.f.map(x => sectField(x, r, L))}<div class="full"><button class="btn">Save changes</button></div></form>
      ${admin() && html`<details class="danger"><summary>Delete this ${S.one}</summary><form data-act="deleteRec" data-id="${key}:${r.id}"><label class="check"><input type="checkbox" required> Yes, delete this ${S.one} for good</label><button class="btn red">Delete ${S.one}</button></form></details>`}</section>${linked}`];
  }
  // shortcut: shows the newest 300 matches, no paging, like the leads list
  const rows = await run(sectQuery(S, p).limit(300)), from = p.account_id ? linkName(L.account, +p.account_id) : p.project_id ? linkName(L.project, +p.project_id) : '';
  return [title, html`<div class="head"><h1>${title}</h1><div class="actions">${admin() && html`<button class="btn ghost" data-click="exportRec" data-key="${key}">Export CSV</button>`}</div></div>${S.hint && html`<p class="muted">${S.hint}</p>`}
  <details class="card add"${(p.add || !rows.length) && new Raw(' open')}><summary>+ Add ${S.one === 'account' ? 'an' : 'a'} ${S.one}</summary><form data-act="addRec" data-id="${key}" class="grid">
    ${key === 'documents' && html`<label class="full">File *<input type="file" name="file" required accept="${Object.keys(DOC).map(x => '.' + x).join(',')}"></label>`}${S.f.map(x => sectField(x, { account_id: p.account_id, project_id: p.project_id, status: S.states?.[0] }, L))}<div class="full"><button class="btn">Add ${S.one}</button></div></form></details>
  <form class="filters" data-go="${key}"><input type="search" name="q" placeholder="Search ${title.toLowerCase()}" aria-label="Search ${title.toLowerCase()}" value="${p.q}">
    ${S.states && html`<select name="status" aria-label="Status">${options([['', 'All statuses'], ...S.states], p.status)}</select>`}<button class="btn ghost">Filter</button> <a href="#/${key}">Clear</a></form>${from && html`<p>Showing only: <b>${from}</b></p>`}
  <div class="table"><table><thead><tr><th>${S.f[0][0].replace(' *', '')}</th>${S.cols.map(k => html`<th>${label(k)}</th>`)}</tr></thead><tbody>
    ${rows.map(r => html`<tr><td><a href="${url(key, { id: r.id })}"><b>${r.name}</b></a></td>${S.cols.map(k => html`<td class="${k === 'at' && r.status === 'Planned' && r.at && new Date(r.at).toISOString() < t ? 'late' : ''}">${sectCell(k, r, L)}</td>`)}</tr>`)}
    ${!rows.length && html`<tr><td colspan="${S.cols.length + 1}" class="muted">Nothing here yet.</td></tr>`}</tbody></table></div>
  <p class="muted small">${rows.length} shown${rows.length === 300 ? ' (newest 300 — narrow the search to see older ones)' : ''}.</p>`];
};
for (const k of Object.keys(SECT)) pages[k] = section(k);

pages.reports = async p => {
  // shortcut: added up in the browser; move the sums into the database if there are ever more than about 10,000 leads
  const get = (t, cols) => all(() => { let q = sb.from(t).select(cols).order('id'); if (p.from) q = q.gte('created_at', p.from + 'T00:00:00+05:30'); if (p.to) q = q.lt('created_at', addDays(p.to, 1) + 'T00:00:00+05:30'); return q; });
  const [leads, projects, acts] = await Promise.all([get('leads', 'id,status,value,source,assigned_to,created_at'), get('projects', 'id,status,value'), get('activities', 'id,kind,status,assigned_to')]);
  const sum = a => inr(a.reduce((n, x) => n + x.value, 0)), is = (a, s) => a.filter(x => x.status === s), uniq = a => [...new Set(a)];
  const table = (title, heads, rows) => html`<section class="card"><h2>${title}</h2><div class="table flat"><table><thead><tr>${heads.map(h => html`<th>${h}</th>`)}</tr></thead><tbody>${rows.map(r => html`<tr>${r.map((c, i) => i ? html`<td>${c}</td>` : html`<td><b>${c}</b></td>`)}</tr>`)}${!rows.length && html`<tr><td class="muted" colspan="${heads.length}">Nothing in this period.</td></tr>`}</tbody></table></div></section>`;
  const done = (id, kind) => acts.filter(a => a.assigned_to === id && a.kind === kind && a.status === 'Done').length;
  return ['Reports', html`<h1>Reports</h1><p class="muted">Counts leads, projects, meetings, calls and visits by the day they were added. Leave the dates empty for everything.</p>
  <form class="filters" data-go="reports"><label>Added from<input type="date" name="from" value="${p.from}"></label><label>Added to<input type="date" name="to" value="${p.to}"></label><button class="btn ghost">Show</button> <a href="#/reports">Clear</a></form>
  ${table('Leads by stage', ['Stage', 'Leads', 'Value'], STATUSES.map(s => [s, is(leads, s).length, sum(is(leads, s))]))}
  ${table('By person', ['Person', 'Leads', 'Open value', 'Won value', 'Lost value', 'Meetings done', 'Calls done', 'Visits done'], uniq([...leads, ...acts].map(x => x.assigned_to)).map(id => { const a = leads.filter(l => l.assigned_to === id); return [nameOf(id, id ? 'Former employee' : 'Unassigned'), a.length, sum(a.filter(l => OPEN.includes(l.status))), sum(is(a, 'Won')), sum(is(a, 'Lost')), done(id, 'Meeting'), done(id, 'Call'), done(id, 'Visit')]; }))}
  ${table('By source', ['Source', 'Leads', 'Won', 'Won value'], uniq(leads.map(l => l.source)).map(s => { const a = leads.filter(l => l.source === s); return [s, a.length, is(a, 'Won').length, sum(is(a, 'Won'))]; }))}
  ${table('By month added', ['Month', 'Leads', 'Value', 'Won value', 'Lost value'], uniq(leads.map(l => iso(l.created_at).slice(0, 7))).sort().reverse().map(m => { const a = leads.filter(l => iso(l.created_at).startsWith(m)); return [dayFmt(m + '-01', { month: 'short', year: 'numeric' }), a.length, sum(a), sum(is(a, 'Won')), sum(is(a, 'Lost'))]; }))}
  ${table('Projects by status', ['Status', 'Projects', 'Value'], PSTATUSES.map(s => [s, is(projects, s).length, sum(is(projects, s))]))}`];
};

pages.tasks = async p => {
  const who = p.who || (admin() ? 'all' : 'me'), t = today();
  let q = sb.from('tasks').select('*').order('status', { ascending: false }).order('done_at', { ascending: false }).order('due', { nullsFirst: false }).order('id', { ascending: false }).limit(300);
  if (who === 'me') q = q.eq('assigned_to', me.id); else if (who !== 'all') q = q.eq('assigned_to', who);
  const rows = await run(q);
  return ['Tasks', html`<div class="head"><h1>Tasks</h1>${admin() && html`<form data-go="tasks" class="filters inline"><select name="who" aria-label="Person">${options([['all', 'Everyone'], ['me', 'Mine'], ...team()], who)}</select><button class="btn ghost">Show</button></form>`}</div>
  <details class="card add"><summary>+ ${admin() ? 'Assign a task' : 'Add a to-do for myself'}</summary><form data-act="addTask" class="grid">
    <label class="full">Task *<input name="title" required maxlength="160" placeholder="e.g. Site survey at Bhiwandi plant"></label>
    ${admin() && html`<label>Assign to<select name="assigned_to">${options(team(), me.id)}</select></label>`}<label>Due date<input type="date" name="due"></label>
    <label class="full">Details<textarea name="details" rows="3" maxlength="2000"></textarea></label><div class="full"><button class="btn">Add task</button></div></form></details>
  <ul class="tasks">${rows.map(x => { const open = x.status === 'open', label = open ? 'Mark done' : 'Reopen'; return html`<li class="card ${x.status}"><form data-act="task" data-id="${x.id}">
    <button class="tick" value="${open ? 'done' : 'open'}" title="${label}" aria-label="${label}: ${x.title}">${open ? '' : '✓'}</button>
    <div class="body"><b>${x.title}</b>${x.details && html`<p>${lines(x.details)}</p>`}<span class="muted small">${nameOf(x.assigned_to, 'Former employee')} · due <span class="${open && x.due && x.due < t ? 'late' : ''}">${d(x.due)}</span> · from ${nameOf(x.created_by, '—')}${x.done_at ? ' · done ' + dt(x.done_at) : ''}</span></div>
    ${(admin() || x.created_by === me.id) && html`<button class="link-btn" value="delete">Delete</button>`}</form></li>`; })}
    ${!rows.length && html`<li class="muted">No tasks here.</li>`}</ul>`];
};

pages.updates = async p => {
  // shortcut: newest 150 posts only; add paging if the team needs older history on screen
  let q = sb.from('updates').select('*').order('id', { ascending: false }).limit(150);
  if (p.who) q = q.eq('user_id', p.who);
  const rows = await run(q), since = addDays(today(), -14), pinned = r => r.kind === 'announcement' && iso(r.created_at) >= since;
  rows.sort((a, b) => pinned(b) - pinned(a) || b.id - a.id);
  return ['Updates', html`<div class="head"><h1>Updates</h1><form data-go="updates" class="filters inline"><select name="who" aria-label="Person">${options([['', 'Everyone'], ...team()], p.who)}</select><button class="btn ghost">Show</button></form></div>
  <form data-act="post" class="card stack"><label>Today's work update<textarea name="body" rows="3" maxlength="3000" required placeholder="Sites visited, work done, quotes sent, materials needed…"></textarea></label>
    <div class="row">${admin() && html`<label class="check"><input type="checkbox" name="announce" value="1"> Post as an announcement to the whole team</label>`}<button class="btn">Post</button></div></form>
  <ul class="feed">${rows.map(r => html`<li class="card ${r.kind === 'announcement' ? 'ann' : ''}">${r.kind === 'announcement' && html`<span class="tag">Announcement</span> `}<b>${nameOf(r.user_id, 'Former employee')}</b> <span class="muted">${dt(r.created_at)}</span>
    <p>${lines(r.body)}</p>${(admin() || r.user_id === me.id) && html`<form data-act="deletePost" data-id="${r.id}"><button class="link-btn">Delete</button></form>`}</li>`)}
    ${!rows.length && html`<li class="muted">No updates yet.</li>`}</ul>`];
};

// the client's chat about the website; #/website?team=1 adds the reply boxes for whoever makes the changes
const REQ = { new: 'New', working: 'Working on it', question: 'Question for you', done: 'Done' };
const PHOTO = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const MAXFILES = 100, MAXSIZE = 25 * 1048576;
let picked = []; // files waiting to be sent: { file, name, path once uploaded }
const sizeOf = n => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : num(n / 1048576) + ' MB';
const pickedList = () => { const b = document.getElementById('picked'); if (!b) return;
  b.innerHTML = html`${picked.length > 0 && html`<p class="small"><b>${picked.length} ${picked.length === 1 ? 'file' : 'files'}, ${sizeOf(picked.reduce((n, x) => n + x.file.size, 0))}</b> <button type="button" class="link-btn" data-click="unpick">Remove all</button></p>
    <ul>${picked.map((x, i) => html`<li>${x.name} <span class="muted small">${sizeOf(x.file.size)}</span> <button type="button" class="link-btn" data-click="unpick" data-i="${i}" aria-label="Remove ${x.name}">Remove</button></li>`)}</ul>`}`.s; };
function pick(list) { // list: [{ file, name }]; name keeps the folder, for example "Site photos/pump room.jpg"
  const no = [];
  for (const x of list) {
    if (/(^|\/)(\.|Thumbs\.db$|desktop\.ini$)/i.test(x.name) || !x.file.size) continue;                        // hidden system files that come along with a folder
    if (picked.some(y => y.name === x.name && y.file.size === x.file.size)) continue;
    if (x.file.size > MAXSIZE) no.push(x.name + ' is larger than 25 MB.');
    else if (picked.length >= MAXFILES) { no.push(`One message can carry ${MAXFILES} files. Send the rest in another message.`); break; }
    else picked.push({ file: x.file, name: x.name.slice(-200) });
  }
  pickedList();
  if (no.length) message(no.slice(0, 5).join(' ') + (no.length > 5 ? ` And ${no.length - 5} more.` : ''));
}
// dropped folders: the only way a browser lets you add several folders at once
async function walk(entry, dir = '') {
  if (entry.isFile) return [{ file: await new Promise((y, n) => entry.file(y, n)), name: dir + entry.name }];
  const r = entry.createReader(), kids = [];
  for (;;) { const some = await new Promise((y, n) => r.readEntries(y, n)); if (!some.length) break; kids.push(...some); } // it hands over 100 at a time
  return (await Promise.all(kids.map(k => walk(k, dir + entry.name + '/')))).flat();
}
// big camera photos are made smaller first: the file store holds 1 GB in all, and the website needs no more than this
async function slim(file) {
  if (!/^image\/(jpeg|webp)$/.test(file.type) || file.size < 1.5 * 1048576) return file;
  try {
    const im = await createImageBitmap(file), k = Math.min(1, 2560 / Math.max(im.width, im.height)), c = document.createElement('canvas');
    c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const b = await new Promise(y => c.toBlob(y, file.type, .88));
    return b && b.size < file.size ? b : file;
  } catch { return file; }
}
const mins = n => n < 60 ? `${n} min` : num(n / 60) + (n === 60 ? ' hour' : ' hours');
const readyText = r => { // the time the website team gave, in India time
  if (!r.ready_at) return 'We will give a time when work starts.';
  const left = Math.ceil((new Date(r.ready_at) - Date.now()) / 6e4);
  return left > 0 ? `Ready by about ${iso(r.ready_at) === today() ? '' : d(r.ready_at) + ', '}${tm(r.ready_at)} (in ${mins(left)})` : 'Taking a little longer than planned.';
};
const liveRow = r => html`<li><div class="row"><b>#${r.id} ${r.body.replace(/\s+/g, ' ').slice(0, 70)}${r.body.length > 70 ? '…' : ''}</b><span class="pill s-${r.status}">${REQ[r.status]}</span></div>
  ${r.status === 'question' ? html`<p class="small">We need your answer to go on. Please write it as a new message.</p>` : html`<progress max="100" value="${r.status === 'done' ? 100 : r.progress}" aria-label="Progress of #${r.id}"></progress>
  <div class="row small muted"><span>${r.status === 'done' ? 'Finished' : r.step || (r.status === 'new' ? 'Received, waiting to start' : 'Working on it')}</span><span>${r.status === 'done' ? '100%' : html`${r.progress}% · ${readyText(r)}`}</span></div>`}</li>`;
let liveTimer, liveWas = {}; // what the screen shows now: { id: status and reply }
const liveKey = r => r.status + r.reply;
const liveList = rows => { const open = rows.filter(r => r.status !== 'done' || r.id in liveWas).sort((a, b) => a.id - b.id); return open.length > 0 && html`<h2>Work in progress</h2><ul>${open.map(liveRow)}</ul>`; };
// asks every 10 seconds while the chat is on screen; never touches the message box, so nothing being typed or attached is lost
async function liveTick() {
  const box = document.getElementById('live'); if (!box) return clearInterval(liveTimer);
  if (document.hidden) return;
  try {
    const ids = Object.keys(liveWas), data = await run(sb.from('site_requests').select('id,status,progress,step,ready_at,body,reply').or('status.neq.done' + (ids.length ? `,id.in.(${ids})` : '')).limit(100));
    if (data.some(r => liveKey(r) !== liveWas[r.id]) && !route()[1].team) {                     // a new reply or status: redraw the messages above too
      const t = await pages.website({}, true); if (box.isConnected) main.querySelector('.thread').innerHTML = t.s;
    }
    if (!box.isConnected) return;
    for (const r of data) liveWas[r.id] = liveKey(r);
    box.innerHTML = show(liveList(data));
  } catch (e) { console.warn(e); }                                                              // no internet: keep what is shown, try again in 10 seconds
}
pages.website = async (p, threadOnly) => {
  if (!admin()) return ['Website changes', html`<div class="card"><p>Only admins can open this page.</p></div>`];
  // shortcut: newest 100 messages, no paging; add it if the chat gets that busy
  const rows = await run(sb.from('site_requests').select('*').order('id', { ascending: false }).limit(100));
  const filesOf = r => [...(r.photo ? [{ path: r.photo, name: 'Photo' }] : []), ...(r.files || [])], isPic = x => !!PHOTO[extOf(x.path)];
  const pics = rows.flatMap(filesOf).filter(isPic).map(x => x.path), links = {};
  for (let i = 0; i < pics.length; i += 200) for (const x of await run(sb.storage.from('site-photos').createSignedUrls(pics.slice(i, i + 200), 3600))) links[x.path] = x.signedUrl;
  const shown = x => isPic(x) && links[x.path] ? html`<a href="${links[x.path]}" target="_blank" rel="noopener" title="${x.name}"><img src="${links[x.path]}" alt="${x.name}" loading="lazy"></a>`
    : html`<button type="button" class="link-btn" data-click="openDoc" data-box="site-photos" data-path="${x.path}" data-name="${x.name.split('/').pop()}">${x.name}</button>`;
  const thread = html`${rows.map(r => html`<article>
    <div class="msg mine"><b>${nameOf(r.user_id, 'Former employee')}</b> <span class="muted small">#${r.id} · ${dt(r.created_at)}</span><p>${lines(r.body)}</p>
      ${filesOf(r).length > 0 && html`<div class="files${filesOf(r).length > 1 ? ' many' : ''}">${filesOf(r).map(shown)}</div>`}<span class="pill s-${r.status}">${REQ[r.status]}</span></div>
    ${r.reply && html`<div class="msg"><b>Website team</b><p>${lines(r.reply)}</p></div>`}
    ${p.team && html`<form data-act="answerSite" data-id="${r.id}" class="stack"><label>Reply to #${r.id}<textarea name="reply" rows="2" maxlength="3000">${r.reply}</textarea></label>
      <div class="row"><select name="status" aria-label="Status of #${r.id}">${options(Object.entries(REQ), r.status)}</select><button class="btn ghost">Save reply</button></div></form>`}</article>`)}
    ${!rows.length && html`<p class="muted">No messages yet.</p>`}`;
  if (threadOnly) return thread;
  picked = []; liveWas = Object.fromEntries(rows.filter(r => r.status !== 'done').map(r => [r.id, liveKey(r)])); clearInterval(liveTimer); liveTimer = setInterval(liveTick, 1e4);
  return ['Website changes', html`<h1>Website changes</h1><p class="muted">Tell us what to change on the website, one change per message. Say which page it is on. Replies appear under your message.</p>
  <section class="card chat"><div class="thread" tabindex="0" role="region" aria-label="Messages">${thread}</div>
  <div id="live" class="live">${liveList(rows)}</div>
  <form data-act="askSite" class="stack"><label>Your message<textarea name="body" rows="3" maxlength="3000" required placeholder="Example: On the Contact page, change the phone number to…"></textarea></label>
    <div class="drop"><div class="actions"><button type="button" class="btn ghost" data-click="addFiles">Add files</button>${'webkitdirectory' in HTMLInputElement.prototype && html`<button type="button" class="btn ghost" data-click="addFiles" data-folder="1">Add a folder</button>`}</div>
      <p class="muted small">Add as many files and folders as you need, one after another, or drag several folders here together. Up to ${MAXFILES} files in one message, 25 MB each.</p><div id="picked" class="picked"></div></div>
    <div class="row"><span id="sending" class="muted small" role="status"></span><button class="btn">Send</button></div></form></section>`];
};

// month data: everyone for admins, only yourself for employees (the database decides)
async function monthData(m) {
  const first = m + '-01', last = addDays(addMonths(m, 1) + '-01', -1), att = {}, lv = {};
  const [a, l] = await Promise.all([all(() => sb.from('attendance').select('*').gte('day', first).lte('day', last).order('id')),
    all(() => sb.from('leaves').select('*').eq('status', 'approved').lte('start_day', last).gte('end_day', first).order('id'))]);
  for (const r of a) (att[r.user_id] ??= {})[r.day] = r;
  for (const r of l) for (const day of range(r.start_day > first ? r.start_day : first, r.end_day < last ? r.end_day : last)) if (!sunday(day)) (lv[r.user_id] ??= {})[day] = r;
  return { first, last, att, lv, days: range(first, last), who: people.filter(x => admin() ? x.active : x.id === me.id) };
}

pages.attendance = async p => {
  const t = today(), now = t.slice(0, 7), m = /^\d{4}-(0[1-9]|1[0-2])$/.test(p.m || '') ? p.m : now;
  const [card, M, tod, onLv] = await Promise.all([myDay(), monthData(m), admin() ? run(sb.from('attendance').select('*').eq('day', t)) : [],
    admin() ? run(sb.from('leaves').select('user_id,type').eq('status', 'approved').lte('start_day', t).gte('end_day', t)) : []]);
  const CODE = { Office: ['P', 'c-p'], Site: ['S', 'c-s'], 'Work from home': ['R', 'c-r'] };
  const row = x => { let P = 0, L = 0, A = 0;
    const cells = M.days.map(day => { const a = M.att[x.id]?.[day], l = M.lv[x.id]?.[day], half = l && +l.days === 0.5; let c = '', cls = '', tip = '';
      if (l) L += half ? 0.5 : 1;
      if (a) { P++; [c, cls] = CODE[a.place]; tip = `${a.place}: ${tm(a.in_at)} – ${tm(a.out_at)}${a.edited_by ? ' (edited by admin)' : ''}`; if (half) c += '½'; }
      else if (l) [c, cls, tip] = [half ? '½L' : 'L', 'c-l', l.type];
      else if (sunday(day)) [cls, tip] = ['off', 'Sunday'];
      else if (day < t && day >= x.joined) { A++; [c, cls, tip] = ['A', 'c-a', 'Absent']; }   // today isn't absent until it's over
      return html`<td class="${cls}" title="${tip}">${c}</td>`; });
    return html`<tr><th>${x.name}</th>${cells}<td><b>${P}</b></td><td>${num(L)}</td><td>${A}</td></tr>`; };
  const mine = Object.values(M.att[me.id] || {}).sort((a, b) => a.day < b.day ? 1 : -1);
  return ['Attendance', html`<div class="head"><h1>Attendance</h1><div class="actions"><a class="btn ghost" href="#/leave">Apply for leave</a>${admin() && html` <button class="btn ghost" data-click="exportMonth" data-m="${m}">Export month (CSV)</button>`}</div></div>${card}
  ${admin() && html`<section class="card"><h2>Today · ${dayFmt(t, { weekday: 'long', day: '2-digit', month: 'short' })}</h2><div class="table flat"><table><thead><tr><th>Person</th><th>Status</th><th>In</th><th>Out</th><th>Place / note</th></tr></thead><tbody>
    ${team().map(([id, n]) => { const a = tod.find(r => r.user_id === id), l = onLv.find(r => r.user_id === id); return html`<tr><td>${n}</td><td>${a ? html`<span class="pill s-won">${a.out_at ? 'Checked out' : 'In'}</span>` : l ? html`<span class="pill s-site-visit">${l.type}</span>` : sunday(t) ? html`<span class="pill">Sunday</span>` : html`<span class="pill s-lost">Not checked in</span>`}</td>
      <td>${tm(a?.in_at)}</td><td>${tm(a?.out_at)}</td><td>${a && [a.place, a.note].filter(Boolean).join(' · ')}</td></tr>`; })}</tbody></table></div></section>`}
  <div class="head month"><h2>${dayFmt(M.first, { month: 'long', year: 'numeric' })}</h2><div class="actions"><a class="btn ghost" href="${url('attendance', { m: addMonths(m, -1) })}">‹ Previous</a>${m < now && html` <a class="btn ghost" href="${url('attendance', { m: addMonths(m, 1) })}">Next ›</a>`}</div></div>
  <div class="table"><table class="register"><thead><tr><th>Person</th>${M.days.map(x => html`<th class="${sunday(x) ? 'off' : ''}">${+x.slice(8)}<br><span>${dayFmt(x, { weekday: 'narrow' })}</span></th>`)}<th>Present</th><th>Leave</th><th>Absent</th></tr></thead><tbody>${M.who.map(row)}</tbody></table></div>
  <p class="legend small"><span class="c-p">P</span> Office <span class="c-s">S</span> Site <span class="c-r">R</span> Work from home <span class="c-l">L</span> Leave (½ = half day) <span class="c-a">A</span> Absent · Sundays are the weekly off. Hover a cell for times.</p>
  ${admin() ? html`<details class="card add"><summary>Correct someone's attendance</summary><p class="muted small">For a missed check-in or check-out. Leave both times empty to remove the day. Changes are marked "edited by admin".</p>
    <form data-act="fixAtt" class="grid"><label>Person<select name="p_user">${options(team())}</select></label><label>Date<input type="date" name="p_day" required max="${t}" value="${t}"></label><label>Check-in<input type="time" name="p_in"></label><label>Check-out<input type="time" name="p_out"></label>
    <label>Place<select name="p_place">${options(PLACES)}</select></label><label>Note<input name="p_note" maxlength="200"></label><div class="full"><button class="btn">Save</button></div></form></details>`
  : html`<section class="card"><h2>My days this month</h2><div class="table flat"><table><thead><tr><th>Date</th><th>In</th><th>Out</th><th>Hours</th><th>Place / note</th></tr></thead><tbody>
    ${mine.map(a => html`<tr><td>${dayFmt(a.day, { weekday: 'short', day: '2-digit', month: 'short' })}</td><td>${tm(a.in_at)}</td><td>${tm(a.out_at)}</td><td>${hrs(a.in_at, a.out_at)}</td><td>${[a.place, a.note].filter(Boolean).join(' · ')}${a.edited_by && html` <span class="muted">(edited by admin)</span>`}</td></tr>`)}
    ${!mine.length && html`<tr><td colspan="5" class="muted">No check-ins this month.</td></tr>`}</tbody></table></div><p class="muted small">Forgot to check in or out? Ask your admin to correct it.</p></section>`}`];
};

pages.leave = async p => {
  const t = today(), thisYear = +t.slice(0, 4), y = /^\d{4}$/.test(p.y || '') ? +p.y : thisYear, who = admin() ? p.who || '' : me.id;
  const [year, pending] = await Promise.all([all(() => sb.from('leaves').select('*').gte('start_day', y + '-01-01').lte('start_day', y + '-12-31').order('start_day', { ascending: false }).order('id')),
    admin() ? run(sb.from('leaves').select('*').eq('status', 'pending').order('start_day')) : []]);
  const onLeave = admin() ? await run(sb.from('leaves').select('user_id,type').eq('status', 'approved').lte('start_day', t).gte('end_day', t)) : [];
  const rows = year.filter(l => !who || l.user_id === who), tot = {};
  for (const l of year) if (l.status === 'approved') { const o = tot[l.user_id] ??= {}; o[l.type] = (o[l.type] || 0) + +l.days; }
  const PILL = { pending: 's-site-visit', approved: 's-won', rejected: 's-lost', cancelled: 's-lost' };
  return ['Leave', html`<div class="head"><h1>Leave</h1><div class="actions"><a class="btn ghost" href="#/attendance">Attendance</a></div></div>
  ${admin() && html`<section class="card"><h2>Waiting for approval (${pending.length})</h2>${!pending.length && html`<p class="muted">No pending requests.</p>`}
    <ul class="feed">${pending.map(l => html`<li class="card ann"><b>${nameOf(l.user_id, '—')}</b> · ${l.type} · <b>${daysLabel(l.days)}</b> <span class="muted">(${d(l.start_day)}${l.end_day !== l.start_day ? ' – ' + d(l.end_day) : ''}${+l.days === 0.5 ? ', half day' : ''})</span>${l.reason && html`<p>${lines(l.reason)}</p>`}
      <form data-act="leaveAct" data-id="${l.id}" class="row"><input name="note" maxlength="300" placeholder="Note to employee (optional)" aria-label="Note to employee"><span class="actions"><button class="btn" value="approve">Approve</button><button class="btn ghost" value="reject">Reject</button></span></form></li>`)}</ul>
    ${onLeave.length > 0 && html`<p class="muted">On leave today: ${onLeave.map(l => `${nameOf(l.user_id, '—')} (${l.type})`).join(', ')}</p>`}</section>`}
  <details class="card add"${!admin() && new Raw(' open')}><summary>Apply for leave</summary><form data-act="applyLeave" class="grid"><label>Type<select name="type">${options(LEAVE_TYPES)}</select></label><span></span>
    <label>From<input type="date" name="from" required min="${addDays(t, -30)}"></label><label>To (same day for one day)<input type="date" name="to"></label>
    <label class="check full"><input type="checkbox" name="half" value="1"> Half day (one-day leave only)</label><label class="full">Reason<textarea name="reason" rows="2" maxlength="500"></textarea></label>
    <div class="full"><button class="btn">Send request</button> <span class="muted small">Sundays are not counted.</span></div></form></details>
  <section class="card"><div class="head"><h2>Leave taken in ${y} (approved)</h2><form data-go="leave" class="filters inline"><select name="y" aria-label="Year">${options([1, 0, -1, -2, -3].map(n => thisYear + n), y)}</select>
    ${admin() && html`<select name="who" aria-label="Person">${options([['', 'Everyone'], ...team()], who)}</select>`}<button class="btn ghost">Show</button></form></div>
    <div class="table flat"><table><thead><tr><th>Person</th>${LEAVE_TYPES.map(x => html`<th>${x}</th>`)}<th>Total</th></tr></thead><tbody>
    ${(admin() ? team() : [[me.id, me.name]]).map(([id, n]) => { const o = tot[id] || {}; return html`<tr><td>${n}</td>${LEAVE_TYPES.map(x => html`<td>${o[x] ? num(o[x]) : '—'}</td>`)}<td><b>${num(Object.values(o).reduce((a, b) => a + b, 0))}</b></td></tr>`; })}</tbody></table></div></section>
  <h2>${admin() ? who ? nameOf(who, '') + "'s requests" : 'All requests' : 'My requests'} · ${y}</h2>
  <div class="table"><table><thead><tr>${admin() && html`<th>Person</th>`}<th>Dates</th><th>Type</th><th>Days</th><th>Status</th><th>Reason / note</th><th></th></tr></thead><tbody>
    ${rows.map(l => html`<tr>${admin() && html`<td>${nameOf(l.user_id, '—')}</td>`}<td>${d(l.start_day)}${l.end_day !== l.start_day && html`<br>to ${d(l.end_day)}`}</td><td>${l.type}</td><td>${daysLabel(l.days)}</td>
      <td><span class="pill ${PILL[l.status]}">${l.status[0].toUpperCase() + l.status.slice(1)}</span>${l.decided_by && l.status !== 'cancelled' && html`<br><span class="muted small">by ${nameOf(l.decided_by, '—')}</span>`}</td>
      <td>${lines(l.reason)}${l.decision_note && html`<br><span class="muted">Admin: ${l.decision_note}</span>`}</td>
      <td><form data-act="leaveAct" data-id="${l.id}">${l.user_id === me.id && (l.status === 'pending' || (l.status === 'approved' && l.start_day > t)) ? html`<button class="link-btn" value="cancel">Cancel</button>` : admin() && l.status === 'approved' && html`<button class="link-btn" value="revoke">Cancel leave</button>`}</form></td></tr>`)}
    ${!rows.length && html`<tr><td colspan="7" class="muted">No leave requests.</td></tr>`}</tbody></table></div>`];
};

pages.team = async () => {
  if (!admin()) return ['Team', html`<div class="card"><p>Only admins can open this page.</p></div>`];
  const [rows, stats] = await Promise.all([run(sb.from('profiles').select('*').order('active', { ascending: false }).order('name')), rpc('team_stats')]);
  return ['Team', html`<h1>Team</h1><details class="card add"><summary>+ Add an employee</summary><form data-act="addPerson" class="grid"><label>Name *<input name="name" required maxlength="80"></label>
    <label>Email (login) *<input type="email" name="email" required maxlength="120" autocomplete="off"></label><label>Phone<input name="phone" maxlength="20"></label><label>Role<select name="role">${options([['employee', 'Employee'], ['admin', 'Admin']])}</select></label>
    <label class="full">First password (8+ characters, they can change it under My account)<input type="password" name="password" required minlength="8" autocomplete="new-password"></label><div class="full"><button class="btn">Add employee</button></div></form></details>
  <div class="table"><table><thead><tr><th>Person</th><th>Open leads</th><th>Won</th><th>Open tasks</th><th>Last update</th><th>Last login</th><th></th></tr></thead><tbody>
    ${rows.map(r => { const s = stats.find(x => x.id === r.id) || {}; return html`<tr class="${r.active ? '' : 'off'}"><td><b>${r.name}</b> ${r.role === 'admin' && html`<span class="tag">Admin</span>`}${!r.active && html` <span class="tag grey">Switched off</span>`}<br><span class="muted">${r.email}${r.phone && ' · ' + r.phone}</span></td>
      <td><a href="${url('leads', { owner: r.id, status: 'open' })}">${s.open_leads}</a></td><td>${s.won}</td><td><a href="${url('tasks', { who: r.id })}">${s.open_tasks}</a></td><td><a href="${url('updates', { who: r.id })}">${d(s.last_update)}</a></td><td>${dt(r.last_login)}</td>
      <td><details class="edit"><summary>Edit</summary><form data-act="savePerson" data-id="${r.id}" class="stack"><label>Name<input name="name" required maxlength="80" value="${r.name}"></label><label>Phone<input name="phone" maxlength="20" value="${r.phone}"></label>
        <label>Role<select name="role">${options([['employee', 'Employee'], ['admin', 'Admin']], r.role)}</select></label><label class="check"><input type="checkbox" name="active" value="1"${r.active && new Raw(' checked')}> Can log in</label><button class="btn">Save</button></form>
        <form data-act="resetPass" data-id="${r.id}" class="stack"><label>New password<input type="password" name="password" minlength="8" required autocomplete="new-password"></label><button class="btn ghost">Reset password</button></form></details></td></tr>`; })}</tbody></table></div>
  <p class="muted small">Switching someone off blocks their access at once and keeps their leads, notes and updates. Reassign their open leads from the Leads page.</p>`];
};

pages.account = async () => ['My account', html`<h1>My account</h1><div class="card narrow"><p><b>${me.name}</b><br><span class="muted">${me.email} · ${admin() ? 'Admin' : 'Employee'}</span></p><h2>Change password</h2>
  <form data-act="changePass" class="stack"><label>Current password<input type="password" name="current" required autocomplete="current-password"></label><label>New password (10+ characters)<input type="password" name="new" required minlength="10" autocomplete="new-password"></label>
  <label>New password again<input type="password" name="new2" required minlength="10" autocomplete="new-password"></label><button class="btn">Change password</button></form></div>`];

function loginPage() {
  return html`<div class="card narrow login"><h1>Employee login</h1><p class="muted">Ammar Pipes team only.</p>${notice && html`<p class="error" role="alert">${notice}</p>`}
    <form data-act="login" class="stack"><label>Email<input type="email" name="email" required autocomplete="username" autofocus></label><label>Password<input type="password" name="password" required autocomplete="current-password"></label><button class="btn">Log in</button></form>
    <p class="muted small">Forgot your password? Ask your admin to reset it.</p></div>`;
}

/* ---------- actions: each returns a message; `to` moves to another page ---------- */
const leadFields = f => ({ name: f.name, company: f.company, phone: f.phone, email: f.email, city: f.city, service: f.service, message: f.message, source: f.source,
  value: +(f.value || '').replace(/\D/g, '') || 0, assigned_to: f.assigned_to || null, follow_up: f.follow_up || null });
const projectRow = f => ({ ...f, value: +(f.value || '').replace(/\D/g, '') || 0, assigned_to: f.assigned_to || null, start_date: f.start_date || null, end_date: f.end_date || null });
const need = rows => { if (!rows.length) throw { code: 'P0001', message: 'That entry was changed or removed by someone else. Reload and try again.' }; return rows; };
const acts = {
  async login(f) {
    notice = '';
    const { error } = await sb.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) { notice = error.status === 400 ? 'Wrong email or password.' : error.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : 'Could not log in. Check your internet and try again.'; return ''; }
    localStorage.setItem('apcrm-seen', Date.now());
    await rpc('touch_login');
    return '';
  },
  checkIn: f => rpc('check_in', { p_place: f.place, p_note: f.note }),
  checkOut: f => rpc('check_out', { p_note: f.note }),
  async addLead(f) { const [l] = await run(sb.from('leads').insert(leadFields(f)).select('id')); location.hash = url('lead', { id: l.id }); return 'Lead added.'; },
  async saveLead(f, id) {
    // giving up a lead is allowed, but an employee can't see leads that belong to others, so no row comes back in rare races
    need(await run(sb.from('leads').update({ ...leadFields(f), status: f.status, lost_reason: f.lost_reason }).eq('id', id).select('id'))); return 'Lead saved.'; },
  async deleteLead(f, id) { need(await run(sb.from('leads').delete().eq('id', id).select('id'))); location.hash = '#/leads'; return 'Lead deleted.'; },
  async addRec(f, key) {
    const S = SECT[key], row = sectRow(S, f);
    if (S.kind) row.kind = S.kind;
    if (f.file) {
      const ext = extOf(f.file.name);
      if (!DOC[ext] || f.file.size > 10485760) throw { code: 'P0001', message: 'Please choose a PDF, Word, Excel, PowerPoint, DWG, CSV, text or photo file of up to 10 MB.' };
      Object.assign(row, { name: row.name || f.file.name.slice(0, 160), path: crypto.randomUUID() + '.' + ext, size: f.file.size });
      await run(sb.storage.from('crm-docs').upload(row.path, new Blob([f.file], { type: DOC[ext] })));
    }
    const [x] = await run(sb.from(S.t).insert(row).select('id')); location.hash = url(key, { id: x.id }); return 'Added.';
  },
  async saveRec(f, ref) { const [key, id] = ref.split(':'), S = SECT[key], row = sectRow(S, f); if (!row.name) return 'Please enter a name.'; need(await run(sb.from(S.t).update(row).eq('id', id).select('id'))); return 'Saved.'; },
  async deleteRec(f, ref) {
    const [key, id] = ref.split(':'), S = SECT[key];
    if (key === 'documents') { const x = await run(sb.from('documents').select('path').eq('id', id).single()); await run(sb.storage.from('crm-docs').remove([x.path])); } // file first: without its entry nobody could reach it
    need(await run(sb.from(S.t).delete().eq('id', id).select('id'))); location.hash = '#/' + key; return 'Deleted.';
  },
  async addProject(f, lead) { const [x] = await run(sb.from('projects').insert({ ...projectRow(f), lead_id: lead || null }).select('id')); location.hash = url('project', { id: x.id }); return 'Project added.'; },
  async saveProject(f, id) { need(await run(sb.from('projects').update(projectRow(f)).eq('id', id).select('id'))); return 'Project saved.'; },
  async deleteProject(f, id) { need(await run(sb.from('projects').delete().eq('id', id).select('id'))); location.hash = '#/projects'; return 'Project deleted.'; },
  async addNote(f, id) { await run(sb.from('lead_notes').insert({ lead_id: id, body: f.body })); return 'Note added.'; },
  async addTask(f) { await run(sb.from('tasks').insert({ title: f.title, details: f.details, due: f.due || null, assigned_to: f.assigned_to || me.id })); return 'Task added.'; },
  async task(f, id, v) { const q = sb.from('tasks'); need(await run((v === 'delete' ? q.delete() : q.update({ status: v })).eq('id', id).select('id'))); return ''; },
  async askSite(f) {
    const todo = picked.filter(x => !x.path), total = picked.length, say = () => { const s = document.getElementById('sending'); if (s) s.textContent = `Uploading ${total - left} of ${total}…`; };
    let left = todo.length, bad = null;
    const worker = async () => { for (let x; !bad && (x = todo.shift());) try {
      const ext = (/\.([a-z0-9]{1,8})$/i.exec(x.name) || [])[1]?.toLowerCase() || 'bin', type = PHOTO[ext] || (ext === 'pdf' ? 'application/pdf' : 'application/octet-stream');
      const path = crypto.randomUUID() + '.' + ext, blob = await slim(x.file);
      await run(sb.storage.from('site-photos').upload(path, new Blob([blob], { type })));
      x.path = path; x.size = blob.size; left--; say();                                     // kept, so Send after a lost connection carries on from here
    } catch (e) { bad = e; } };
    if (left) { say(); await Promise.all([1, 2, 3, 4].map(worker)); }
    if (bad) { const s = document.getElementById('sending'); if (s) s.textContent = ''; console.error(bad); throw { code: 'P0001', message: `${left} of ${total} files did not upload. Check your internet and press Send again; the others are kept.` }; }
    await run(sb.from('site_requests').insert({ body: f.body, files: picked.map(x => ({ path: x.path, name: x.name, size: x.size })) })); picked = []; return 'Sent. The reply will appear under your message.';
  },
  async answerSite(f, id) { need(await run(sb.from('site_requests').update({ reply: f.reply, status: f.status }).eq('id', id).select('id'))); return 'Reply saved.'; },
  async post(f) { await run(sb.from('updates').insert({ body: f.body, kind: f.announce ? 'announcement' : 'update' })); return 'Posted.'; },
  async deletePost(f, id) { need(await run(sb.from('updates').delete().eq('id', id).select('id'))); return ''; },
  async fixAtt(f) { const m = await rpc('fix_attendance', { ...f, p_in: f.p_in || null, p_out: f.p_out || null }); location.hash = url('attendance', { m: f.p_day.slice(0, 7) }); return m; },
  async applyLeave(f) { const n = await rpc('apply_leave', { p_type: f.type, p_from: f.from, p_to: f.to || null, p_half: !!f.half, p_reason: f.reason }); return `Leave request sent for ${daysLabel(n)}. Your admin will approve it here.`; },
  leaveAct: (f, id, v) => rpc('leave_action', { p_id: id, p_act: v, p_note: f.note || '' }),
  addPerson: f => adminCall({ act: 'add', ...f }),
  resetPass: (f, id) => adminCall({ act: 'password', id, password: f.password }),
  async savePerson(f, id) { need(await run(sb.from('profiles').update({ name: f.name, phone: f.phone, role: f.role, active: !!f.active }).eq('id', id).select('id'))); return 'Saved.'; },
  async changePass(f) {
    if (f.new !== f.new2) return 'The two new passwords do not match.';
    if (f.new.length < 10) return 'Use a new password of at least 10 characters.';
    if ((await sb.auth.signInWithPassword({ email: me.email, password: f.current })).error) return 'Your current password is wrong.';
    const { error } = await sb.auth.updateUser({ password: f.new });
    if (error) return error.code === 'same_password' ? 'The new password must be different from the old one.' : 'Could not change the password. Try a longer or less common one.';
    await sb.auth.signOut({ scope: 'others' });
    return 'Password changed. Other devices were logged out.';
  },
};
const clicks = {
  addFiles(b) {
    const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.webkitdirectory = !!b.dataset.folder;
    i.onchange = () => pick([...i.files].map(file => ({ file, name: file.webkitRelativePath || file.name }))); i.click();
  },
  unpick(b) { if (b.dataset.i) picked.splice(+b.dataset.i, 1); else picked = []; pickedList(); },
  async exportLeads() {
    const p = route()[1], rows = await all(() => leadQuery(p));
    csv(`ammar-pipes-leads-${today()}.csv`, [['ID', 'Added', 'Name', 'Company', 'Phone', 'Email', 'City', 'Requirement', 'Source', 'Status', 'Lost remark', 'Value (INR)', 'Owner', 'Follow-up', 'Details'],
      ...rows.map(l => [l.id, dt(l.created_at), l.name, l.company, l.phone, l.email, l.city, l.service, l.source, l.status, l.lost_reason, l.value, nameOf(l.assigned_to, ''), l.follow_up, l.message])]);
  },
  async openDoc(b) {
    const ext = extOf(b.dataset.path), name = extOf(b.dataset.name) === ext ? b.dataset.name : b.dataset.name + '.' + ext;
    location.assign((await run(sb.storage.from(b.dataset.box || 'crm-docs').createSignedUrl(b.dataset.path, 60, { download: name }))).signedUrl);
  },
  async exportRec(b) {
    const key = b.dataset.key, S = SECT[key], L = await linksFor(), rows = await all(() => sectQuery(S, route()[1]));
    csv(`ammar-pipes-${key}-${today()}.csv`, [['ID', ...S.f.map(x => x[0].replace(' *', '')), 'Added'],
      ...rows.map(r => [r.id, ...S.f.map(([, k, type]) => type === 'owner' ? nameOf(r[k], '') : L[type] ? linkName(L[type], r[k]) : type === 'at' ? (r[k] ? dt(r[k]) : '') : r[k]), dt(r.created_at)])]);
  },
  async exportProjects() {
    const p = route()[1], rows = await all(() => projectQuery(p));
    csv(`ammar-pipes-projects-${today()}.csv`, [['ID', 'Project', 'Client', 'Contact', 'Phone', 'Site', 'Type of work', 'PO number', 'Value (INR)', 'Status', 'Handled by', 'Start', 'Finish', 'Details'],
      ...rows.map(x => [x.id, x.name, x.client, x.contact, x.phone, x.site, x.service, x.order_no, x.value, x.status, nameOf(x.assigned_to, ''), x.start_date, x.end_date, x.details])]);
  },
  async exportMonth(b) {
    const M = await monthData(b.dataset.m), t = today(), out = [['Employee', 'Date', 'Status', 'Check-in', 'Check-out', 'Hours', 'Place', 'Note']];
    for (const x of M.who) for (const day of M.days) { if (day > t) break; const a = M.att[x.id]?.[day], l = M.lv[x.id]?.[day];
      out.push([x.name, day, a ? 'Present' : l ? l.type : sunday(day) ? 'Sunday' : day < x.joined || day === t ? '' : 'Absent', a ? tm(a.in_at) : '', a?.out_at ? tm(a.out_at) : '', a ? hrs(a.in_at, a.out_at) : '', a?.place, a ? a.note : l?.reason]); }
    csv(`ammar-pipes-attendance-${b.dataset.m}.csv`, out);
  },
  async logout() { await sb.auth.signOut({ scope: 'local' }); location.hash = ''; await render(); },
};

/* ---------- router ---------- */
const route = () => { const [p, q] = location.hash.replace(/^#\/?/, '').split('?'); return [Object.hasOwn(pages, p) ? p : 'dashboard', Object.fromEntries(new URLSearchParams(q))]; };
let turn = 0;
async function render() {
  const mine = ++turn, put = (title, body) => { if (mine === turn) { document.title = title + ' · Ammar Pipes CRM'; main.innerHTML = body.s; } };
  const bar = (nav = '') => { topBar.innerHTML = html`<a class="brand" href="#/"><img src="../assets/img/logo.png" alt="Ammar Pipes" height="30"><span>CRM</span></a>${nav}`.s; };
  if (!sb) { bar(); return put('Not connected', html`<div class="card narrow"><h1>CRM not connected yet</h1><p>The database for this CRM has not been set up.</p></div>`); }
  try {
    const { data: { session } } = await sb.auth.getSession();
    me = null;
    if (session) {
      if (Date.now() - (+localStorage.getItem('apcrm-seen') || 0) > IDLE) { notice = 'You were logged out after a long time away. Please log in again.'; await sb.auth.signOut({ scope: 'local' }); }
      else {
        [me, people] = await Promise.all([run(sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle()), rpc('people')]);
        if (me) localStorage.setItem('apcrm-seen', Date.now());
        else { notice = 'This account is switched off. Ask your admin.'; await sb.auth.signOut({ scope: 'local' }); }
      }
    }
    if (mine !== turn) return;
    if (!me) { bar(); return put('Log in', loginPage()); }
    const [page, params] = route();
    bar(html`<nav>${NAV.filter(([k]) => !['team', 'website'].includes(k) || admin()).map(([k, l]) => html`<a href="#/${k}"${(k === page || (['lead', 'project'].includes(page) && k === page + 's')) && new Raw(' aria-current="page"')}>${l}</a>`)}<button class="link-btn" data-click="logout">Log out</button></nav><span class="who">${me.name}${admin() ? ' · Admin' : ''}</span>`);
    const nav = topBar.querySelector('nav'), cur = nav.querySelector('[aria-current]'); if (cur) nav.scrollLeft = cur.offsetLeft - nav.offsetLeft - 40; // phones: the menu scrolls sideways
    const [title, body] = await pages[page](params);
    if (mine !== turn) return;
    put(title, html`${flash && html`<p class="flash" role="status">${flash}</p>`}${body}`); flash = '';
  } catch (e) { console.error(e); put('Error', html`<div class="card"><h1>That did not load</h1><p class="error">${friendly(e)}</p><p><a href="" data-click="again">Try again</a></p></div>`); }
}
clicks.again = render;

const message = m => { main.querySelector('.flash')?.remove(); main.insertAdjacentHTML('afterbegin', html`<p class="flash" role="alert">${m}</p>`.s); scrollTo(0, 0); };
document.addEventListener('submit', async e => {
  const f = e.target; e.preventDefault();
  const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, typeof x !== 'string' || k.startsWith('pass') || /^(current|new2?)$/.test(k) ? x : x.trim()]));
  if (f.dataset.go) { const to = url(f.dataset.go, v); if (location.hash === to) render(); else location.hash = to; return; }
  if (f.classList.contains('busy')) return;
  f.classList.add('busy');
  const before = location.hash;
  try {
    flash = await acts[f.dataset.act](v, f.dataset.id, e.submitter?.value) || '';
    if (location.hash === before) await render();         // otherwise hashchange draws the new page
    if (flash === '' && main.querySelector('.flash')) scrollTo(0, 0);
  } catch (x) { console.error(x); flash = ''; message(friendly(x)); f.classList.remove('busy'); }   // keep what was typed
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-click]'); if (!b) return;
  e.preventDefault();
  try { await clicks[b.dataset.click](b); } catch (x) { console.error(x); message(friendly(x)); }
});
for (const t of ['dragover', 'drop']) document.addEventListener(t, async e => { // the whole chat card takes drops
  const box = e.target.closest?.('.chat'); if (!box || !e.dataTransfer?.types.includes('Files')) return;
  e.preventDefault(); if (t === 'dragover' || box.querySelector('.busy')) return;
  const got = [...e.dataTransfer.items].map(x => x.webkitGetAsEntry?.()).filter(Boolean);         // must be read before the first await
  try { pick((await Promise.all(got.map(x => walk(x)))).flat()); } catch (x) { console.error(x); message('Those files could not be read. Please try the Add files button.'); }
});
addEventListener('hashchange', () => { scrollTo(0, 0); render(); });

if (window.CRM?.url) sb = supabase.createClient(CRM.url, CRM.key, { auth: { storageKey: 'apcrm' } });
render();
})();
