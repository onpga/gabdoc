import { catalog, calendar } from './catalog.js';

const TZ = 'Africa/Libreville';
const $ = (selector, el = document) => el.querySelector(selector);
const main = $('#contenu');
const session = () => JSON.parse(sessionStorage.getItem('gabdoc_user') || 'null');
const token = () => sessionStorage.getItem('gabdoc_token');
const isPrac = () => session()?.role === 'PRACTITIONER';
const home = () => (isPrac() ? '#/espace' : '#/');
const esc = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const dateFormat = (options) => {
  const formatter = new Intl.DateTimeFormat('fr-FR', { timeZone: TZ, ...options });
  return (v) => formatter.format(new Date(v));
};
const fmtTime = dateFormat({ hour: '2-digit', minute: '2-digit' });
const fmtDate = dateFormat({ weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtDay = dateFormat({ weekday: 'long', day: 'numeric', month: 'long' });
const dayKey = (v) => new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(new Date(v));
const consultLabel = (type) => (type === 'VIDEO' ? 'Vidéo' : 'Cabinet');
const statusInfo = (st) => ({
  PENDING: ['En attente', 'pending'], CONFIRMED: ['Confirmé', 'confirmed'],
  COMPLETED: ['Terminé', 'done'], REJECTED: ['Refusé', 'cancelled'],
  EXPIRED: ['Expiré', 'cancelled'], CANCELLED: ['Annulé', 'cancelled'],
}[st] || ['À vérifier', 'pending']);
const paths = {
  search: 'M19 10.5a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM17 17l5 5',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  video: 'M4 5h10q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM16 10l6-4v12l-6-4',
  cabinet: 'M4 21V5q0-2 2-2h12q2 0 2 2v16M2 21h20M9 21v-5h6v5M9 9h6m-3-3v6',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Zm2-3v5m10-5v5M3 10h18',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 1 1-6 0V5ZM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2c0-7 16-7 16 0v2Z',
  arrow: 'M3 12h17m-6-6 6 6-6 6', right: 'm9 5 7 7-7 7', left: 'm15 5-7 7 7 7',
  close: 'm5 5 14 14M5 19 19 5', plus: 'M12 4v16M4 12h16', check: 'm4 12 5 5L20 6',
  file: 'M5 2h9l5 5v15H5ZM14 2v6h5M9 13h6m-6 4h4',
  logout: 'M11 3H4v18h7M9 12h13m-5-5 5 5-5 5',
  doctor: 'M6 3H3v6a5 5 0 1 0 10 0V3h-3m-2 11v2a5 5 0 0 0 10 0v-3',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
};
function icon(name) {
  return `<svg aria-hidden="true" class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name] || paths.doctor}"/></svg>`;
}
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add('hidden'), 3800);
}
function logout() {
  for (const key of ['gabdoc_user', 'gabdoc_token', 'gabdoc_recent']) sessionStorage.removeItem(key);
}
async function api(method, path, body) {
  const file = body instanceof FormData;
  const auth = token();
  const headers = auth ? { Authorization: `Bearer ${auth}` } : {};
  if (body && !file) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(path, {
      method, headers, body: file ? body : body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(file ? 60000 : 18000),
    });
  } catch {
    throw new Error('Connexion interrompue. Vérifiez votre réseau puis réessayez.');
  }
  const raw = await res.json().catch(() => null);
  if (!res.ok || !raw) {
    if (res.status === 401 && auth && auth === token() && !path.endsWith('/login')) {
      logout();
      toast('Session expirée. Reconnectez-vous pour continuer.');
      location.hash = '#/connexion?redirect=' + encodeURIComponent(location.hash);
    }
    const message = raw?.error?.message || raw?.message;
    const err = new Error(res.status >= 500 ? 'Service indisponible pour le moment.' : message || 'La demande n’a pas abouti.');
    err.status = res.status;
    throw err;
  }
  return Object.hasOwn(raw, 'data') ? raw.data : raw;
}
const get = (url) => api('GET', '/api/v1/' + url);
function apiUpload(path, file) {
  if (!file || !file.size) throw new Error('Choisissez un document non vide.');
  if (file.size > 8 * 1024 * 1024) throw new Error('Le fichier dépasse 8 Mo.');
  if (!['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw new Error('Formats acceptés : PDF, PNG, JPEG ou WebP.');
  }
  const form = new FormData();
  form.append('file', file);
  return api('POST', path, form);
}
function confirmModal(title, text, action = 'Confirmer') {
  const dialog = document.createElement('dialog');
  dialog.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><p>${esc(text)}</p>
    <div class="row-actions"><button class="btn btn-ghost" value="no">Retour</button>
    <button class="btn btn-primary" value="yes">${esc(action)}</button></div></form>`;
  $('#modalRoot').append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.onclose = () => { dialog.remove(); resolve(dialog.returnValue === 'yes'); };
  });
}
async function busy(button, action, errorBox) {
  if (button.disabled) return;
  button.disabled = true;
  if (errorBox) errorBox.textContent = '';
  try { await action(); }
  catch (e) {
    if (errorBox) errorBox.textContent = e.message;
    else toast(e.message);
  } finally { button.disabled = false; }
}
function header(page) {
  const pro = isPrac();
  const items = pro
    ? [['espace', 'Aujourd’hui', 'cabinet'], ['agenda', 'Agenda', 'calendar'], ['a-valider', 'Demandes', 'check'], ['blocages', 'Absences', 'clock'], ['compte', 'Compte', 'user']]
    : [['', 'Rechercher', 'search'], ['rdv', 'Mes RDV', 'calendar'], ['documents', 'Documents', 'file'], ['compte', 'Compte', 'user']];
  const active = ['resultats', 'praticien', 'reserver'].includes(page) ? '' : page;
  $('#siteHeader').innerHTML = `<div class="header-inner">
    <a class="brand" href="${home()}">GabDoc${pro ? '<small>Pro</small>' : ''}</a>
    ${session() ? `<nav class="member" aria-label="Navigation principale">${items.map(([route, text, symbol]) =>
      `<a href="#/${route}" ${active === route ? 'aria-current="page"' : ''}>${icon(symbol)}${text}</a>`).join('')}</nav>
      <button id="logout" class="icon-button" aria-label="Se déconnecter">${icon('logout')}</button>`
    : `<nav class="guest" aria-label="Navigation principale">
      <a href="#/connexion?espace=praticien" class="pro-link">Espace praticien</a>
      <a href="#/rdv" class="guest-rdv">Mes rendez-vous</a>
      <a class="btn btn-ink" href="#/connexion">Connexion</a></nav>`}</div>`;
  if ($('#logout')) {
    $('#logout').onclick = () => {
      const next = isPrac() ? '#/connexion?espace=praticien' : '#/';
      logout();
      if (location.hash === next) render(); else location.hash = next;
    };
  }
}
function authView(ctx, login) {
  const { root, params } = ctx;
  const pro = params.espace === 'praticien';
  const redirect = params.redirect?.startsWith('#/') ? params.redirect : '';
  const next = redirect ? '?redirect=' + encodeURIComponent(redirect) : '';
  root.innerHTML = `<div class="auth-layout">
    <aside><h2>${pro ? 'Votre journée,<br><em>bien organisée.</em>' : 'Votre santé,<br><em>à portée de main.</em>'}</h2>
    <img src="/app/consultation.svg" alt=""></aside>
    <form class="auth-form stack">
    <span class="overline">${pro ? 'Espace praticien' : login ? 'GabDoc' : 'Espace patient'}</span>
    <h1>${login ? 'Connexion' : 'Créer un compte'}</h1>
    ${login ? '' : `<label class="field">Prénom et nom<input name="fullName" autocomplete="name" required minlength="2" maxlength="100"></label>`}
    <label class="field">${login ? 'E-mail ou téléphone' : 'Adresse e-mail'}
      <input type="${login ? 'text' : 'email'}" name="identifier" autocomplete="username" required></label>
    <label class="field">Mot de passe<span class="password">
      <input name="password" type="password" autocomplete="${login ? 'current-password' : 'new-password'}" minlength="8" required>
      <button type="button" id="reveal">Afficher</button></span></label>
    ${login ? '' : `<label class="field">Téléphone (facultatif)<input type="tel" name="phone" autocomplete="tel"></label>
    <label class="field">Ville (facultatif)<input name="city" autocomplete="address-level2"></label>`}
    <div role="alert" class="err"></div>
    <button class="btn btn-primary" type="submit">${login ? 'Se connecter' : 'Créer mon compte'}</button>
    ${pro ? '<p class="muted"><a href="#/connexion">Accès patient</a></p>'
      : `<a href="#/${login ? 'inscription' : 'connexion'}${next}">${login ? 'Créer un compte patient' : 'J’ai déjà un compte'}</a>`}
    </form></div>`;
  const form = $('form', root);
  $('#reveal', root).onclick = (e) => {
    const input = form.elements.password;
    input.type = input.type === 'password' ? 'text' : 'password';
    e.currentTarget.textContent = input.type === 'password' ? 'Afficher' : 'Masquer';
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    busy($('[type=submit]', form), async () => {
      const { identifier, password, fullName, phone, city } = Object.fromEntries(new FormData(form));
      const value = identifier.trim();
      if (!value) throw new Error('Saisissez votre adresse e-mail ou votre téléphone.');
      const data = login
        ? { password, ...(value.includes('@') ? { email: value } : { phone: value.replace(/\s/g, '') }) }
        : { email: value, password, fullName: fullName.trim(), phone: phone.replace(/\s/g, '') || undefined, city: city.trim() || undefined };
      const user = await api('POST', '/api/v1/auth/' + (login ? 'login' : 'register'), data);
      if (!root.isConnected) return;
      const { accessToken, ...profile } = user;
      sessionStorage.setItem('gabdoc_token', accessToken);
      sessionStorage.setItem('gabdoc_user', JSON.stringify(profile));
      location.hash = redirect || (isPrac() ? '#/espace' : '#/rdv');
    }, $('.err', form));
  };
}
const back = (url, text = 'Retour') => `<a class="back" href="${esc(url)}">${icon('left')} ${esc(text)}</a>`;
function status(a) {
  const [label, style] = statusInfo(a.status);
  return `<span class="status ${style}">${label}</span>`;
}
function videoAction(a) {
  if (a.type !== 'VIDEO' || a.status !== 'CONFIRMED') return '';
  if (a.joinable) return `<a class="btn btn-primary" href="#/visio/${esc(a.id)}">${icon('video')} Rejoindre la visio</a>`;
  return `<span class="muted">${esc(a.joinMessage || 'Visio fermée')}</span>`;
}
function apptCard(a) {
  return `<article class="panel appointment">
    <div><b>${fmtTime(a.startsAt)}</b><div class="meta">${fmtDay(a.startsAt)}</div></div>
    <div><h3>${esc(a.displayName)}</h3><div class="meta">${consultLabel(a.type)} · ${a.durationMinutes} min ${status(a)}</div></div>
    <div class="row-actions">${videoAction(a)}<a class="btn btn-ghost" href="#/rdv/${esc(a.id)}">Détails</a></div></article>`;
}
function watchWindow(ctx, items) {
  const next = Math.min(...items.filter((a) => a.type === 'VIDEO' && a.status === 'CONFIRMED')
    .map((a) => (a.joinable ? Date.parse(a.visio?.windowEndsAt) : Date.parse(a.startsAt) - 300000))
    .filter((t) => t > Date.now()));
  if (!Number.isFinite(next)) return;
  const timer = setTimeout(() => { if (ctx.root.isConnected && !$('dialog')) render(); },
    Math.min(next - Date.now() + 1000, 2147483647));
  ctx.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
}
async function appointments(ctx) {
  const list = await get('appointments');
  const upcoming = list.filter((a) => ['CONFIRMED', 'PENDING'].includes(a.status)
    && (a.joinable || (!a.visioEndedAt && Date.parse(a.endsAt) > Date.now())))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const past = list.filter((a) => !upcoming.includes(a)).reverse();
  const history = ctx.params.vue === 'historique';
  const items = history ? past : upcoming;
  ctx.root.innerHTML = `<div class="page-head"><h1>Mes rendez-vous</h1><a href="#/" class="btn btn-primary">Nouveau rendez-vous</a></div>
    <div class="seg"><a href="#/rdv" class="${history ? '' : 'on'}">À venir (${upcoming.length})</a>
    <a class="${history ? 'on' : ''}" href="#/rdv?vue=historique">Historique (${past.length})</a></div>
    <div class="stack">${items.length ? items.map(apptCard).join('')
      : `<div class="panel empty"><h2>${history ? 'Aucun rendez-vous passé' : 'Aucun rendez-vous à venir'}</h2><a href="#/">Trouver un praticien</a></div>`}</div>`;
  watchWindow(ctx, upcoming);
}
async function documentList(el, id) {
  const endpoint = id ? `appointments/${id}/documents` : 'patient/documents';
  try {
    const docs = await get(endpoint);
    el.innerHTML = docs.map((d) => `<div class="file-row">${icon('file')}<div><strong>${esc(d.fileName)}</strong>
      <div class="meta">${fmtDate(d.createdAt)}</div></div>
      <button data-file="${esc(d.id)}" class="btn btn-ghost" aria-label="Télécharger ${esc(d.fileName)}">${icon('download')}</button></div>`).join('')
      || '<p class="muted">Aucun document pour le moment.</p>';
    el.querySelectorAll('[data-file]').forEach((b, i) => {
      b.onclick = () => busy(b, async () => {
        const res = await fetch('/api/v1/documents/' + b.dataset.file + '/download', { headers: { Authorization: 'Bearer ' + token() } });
        if (!res.ok) throw new Error('Document indisponible.');
        const a = document.createElement('a');
        a.href = URL.createObjectURL(await res.blob());
        a.download = docs[i].fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      });
    });
  } catch {
    el.innerHTML = 'Chargement impossible. <button class="btn btn-ghost">Réessayer</button>';
    $('button', el).onclick = () => documentList(el, id);
  }
}
async function detail(ctx, id) {
  const { root } = ctx;
  const a = await get('appointments/' + id);
  const active = ['PENDING', 'CONFIRMED'].includes(a.status) && Date.parse(a.startsAt) > Date.now();
  root.innerHTML = `${back(isPrac() ? '#/agenda' : '#/rdv', isPrac() ? 'Agenda' : 'Mes rendez-vous')}
    <div class="split"><section class="panel stack">${status(a)}
    <h1>${esc(a.displayName)}</h1><h2>${fmtDay(a.startsAt)}</h2>
    <div class="ticket">${fmtTime(a.startsAt)} – ${fmtTime(a.endsAt)} · ${a.durationMinutes} min</div>
    <strong>${consultLabel(a.type)}</strong>
    ${a.beneficiary ? `<div>Pour ${esc(a.beneficiary.fullName)}</div>` : ''}
    ${a.consultationReason ? `<div>Motif : ${esc(a.consultationReason)}</div>` : ''}
    ${a.status === 'PENDING' ? `<div class="banner">${isPrac() ? '<a href="#/a-valider">Examiner les demandes</a>' : 'En attente de validation par le praticien.'}</div>` : ''}
    ${videoAction(a)}
    ${active ? '<div class="row-actions"><button class="btn btn-ghost" id="move">Reporter</button><button class="btn btn-danger" id="cancel">Annuler le RDV</button></div>' : ''}
    </section><section class="panel stack"><h2>Documents de séance</h2><div id="files"></div>
    <label class="field">Ajouter un document<input id="file" type="file" accept=".pdf,image/jpeg,image/png,image/webp"></label>
    <button class="btn btn-ghost" id="upload" disabled>Partager</button>
    <div class="err" role="alert"></div></section></div><div id="moveBox"></div>`;
  const files = $('#files', root);
  documentList(files, id);
  const input = $('#file', root);
  const upload = $('#upload', root);
  input.onchange = () => { upload.disabled = !input.files.length; };
  upload.onclick = async () => {
    await busy(upload, async () => {
      await apiUpload(`/api/v1/appointments/${id}/documents`, input.files[0]);
      input.value = '';
      toast('Document partagé');
      await documentList(files, id);
    }, $('.err', root));
    upload.disabled = !input.files.length;
  };
  watchWindow(ctx, [a]);
  if (!active) return;
  $('#cancel', root).onclick = (e) => busy(e.currentTarget, async () => {
    if (!await confirmModal('Annuler ce rendez-vous ?', 'Le créneau sera libéré.', 'Annuler le rendez-vous')) return;
    await api('PATCH', `/api/v1/appointments/${id}/cancel`);
    toast('Rendez-vous annulé');
    if (root.isConnected) render();
  });
  $('#move', root).onclick = () => {
    const box = $('#moveBox', root);
    box.innerHTML = '<section class="panel"><h2>Choisir un autre créneau</h2><div class="calendar"></div></section>';
    const show = () => calendar(ctx, $('.calendar', box), a.practitionerId, async (slot) => {
      if (!await confirmModal('Confirmer le report ?', fmtDate(slot.startsAt), 'Reporter')) return;
      try {
        await api('PATCH', `/api/v1/appointments/${id}/reschedule`, { startsAt: slot.startsAt });
        toast('Rendez-vous reporté');
        if (root.isConnected) render();
      } catch (e) { toast(e.message); if (e.status === 409) show(); }
    });
    show();
  };
}
async function account({ root }) {
  const pro = isPrac();
  const [me, data] = await Promise.all([get('auth/me'), get(pro ? 'practitioner/me' : 'beneficiaries')]);
  const minutes = data.consultationMinutes;
  root.innerHTML = `<div class="page-head"><h1>Mon compte</h1></div><div class="split">
    <section class="panel stack"><h2>${esc(me.fullName)}</h2>
    ${pro ? `<strong>${esc(data.specialty)}</strong>` : ''}
    <div>${esc(me.email)}</div>
    <button class="btn btn-ghost" id="exit">Se déconnecter</button></section>
    <form class="panel stack">${pro ? `<h2>Consultations</h2>
    <label class="field">Durée<select name="duration">${[...new Set([15, 20, minutes])].map((m) =>
      `<option value="${m}" ${minutes === m ? 'selected' : ''}>${m} minutes</option>`).join('')}</select></label>
    <label class="toggle"><input type="checkbox" name="manual" ${data.requiresApproval ? 'checked' : ''}> Valider chaque demande</label>`
    : `<h2>Mes proches</h2>${data.map((b) => `<div>${esc(b.fullName)}</div>`).join('') || '<p class="muted">Aucun proche.</p>'}
    <label class="field">Nom du proche<input name="fullName" required minlength="2"></label>
    <label class="field">Lien<input name="relation"></label>`}
    <p role="alert" class="err"></p><button type="submit" class="btn btn-primary">${pro ? 'Enregistrer' : 'Ajouter un proche'}</button></form></div>`;
  $('#exit', root).onclick = () => $('#logout').click();
  const form = $('form', root);
  form.onsubmit = (e) => {
    e.preventDefault();
    busy($('button', form), async () => {
      const values = new FormData(form);
      if (pro) {
        const duration = Number(values.get('duration'));
        await api('PATCH', '/api/v1/practitioner/profile', {
          requiresApproval: values.has('manual'),
          consultationMinutes: duration !== minutes ? duration : undefined,
        });
      } else {
        const fullName = values.get('fullName').trim();
        if (fullName.length < 2) throw new Error('Indiquez le nom du proche.');
        await api('POST', '/api/v1/beneficiaries', { fullName, relation: values.get('relation').trim() || undefined });
      }
      toast(pro ? 'Préférences enregistrées' : 'Proche ajouté');
      if (root.isConnected) render();
    }, $('.err', form));
  };
}

let controller;
async function render() {
  controller?.abort();
  controller = new AbortController();
  $('dialog')?.close();
  const [path, query] = (location.hash.slice(1) || '/').split('?');
  const [page = '', id] = path.split('/').filter(Boolean);
  const params = Object.fromEntries(new URLSearchParams(query));
  const practicePages = ['espace', 'agenda', 'a-valider', 'blocages'];
  const publicPages = ['', 'praticien', 'resultats', 'connexion', 'inscription'];
  const proPath = /^\/(pro|pro-visio|visio)\/?$/.test(location.pathname);
  if (session() && !token()) logout();
  if (proPath && !location.hash && !session()) { location.replace('#/connexion?espace=praticien'); return; }
  if (!session() && !publicPages.includes(page)) {
    location.replace('#/connexion?' + new URLSearchParams({ redirect: location.hash, espace: practicePages.includes(page) ? 'praticien' : 'patient' }));
    return;
  }
  if (isPrac() && (['', 'resultats', 'praticien', 'reserver', 'documents', 'proches'].includes(page) || (page === 'rdv' && !id))) {
    location.replace('#/espace'); return;
  }
  if (session() && !isPrac() && practicePages.includes(page)) { location.replace('#/rdv'); return; }
  if (session() && ['connexion', 'inscription'].includes(page)) { location.replace(home()); return; }
  const root = document.createElement('div');
  root.id = 'view';
  root.innerHTML = '<div role="status" class="skel"></div>';
  main.replaceChildren(root);
  const ctx = {
    root, params, signal: controller.signal, api, get, esc, fmtTime, fmtDate, fmtDay, dayKey,
    icon, toast, apiUpload, isPrac, confirmModal, busy, statusInfo, consultLabel, apptCard, back, watchWindow,
  };
  header(page);
  document.body.classList.toggle('member-session', !!session());
  $('#siteFooter').hidden = page === 'visio';
  main.focus({ preventScroll: true });
  try {
    if (id && !/^[\w-]+$/.test(id)) throw new Error('Adresse de page invalide.');
    if (practicePages.includes(page)) await (await import('./practice.js')).practice(page, ctx);
    else if (page === 'visio' && id) await (await import('./room.js')).videoRoom(id, ctx);
    else if (page === 'rdv') await (id ? detail(ctx, id) : appointments(ctx));
    else if (page === 'documents') {
      root.innerHTML = '<div class="page-head"><h1>Mes documents</h1></div><div class="panel"></div>';
      await documentList($('.panel', root));
    } else if (['compte', 'proches'].includes(page)) await account(ctx);
    else if (['connexion', 'inscription'].includes(page)) authView(ctx, page === 'connexion');
    else if (['', 'resultats', 'praticien', 'reserver'].includes(page)) await catalog(ctx, page, id);
    else throw new Error('Cette page n’existe pas.');
    if (root.isConnected) document.title = ($('h1', root)?.textContent.trim() || 'Rendez-vous au Gabon') + ' · GabDoc';
  } catch (e) {
    root.innerHTML = `<section class="panel empty"><h1>Affichage impossible</h1><p role="alert">${esc(e.message)}</p>
      <button class="btn btn-primary">Réessayer</button></section>`;
    $('button', root).onclick = render;
  }
}
$('#skip').onclick = () => main.focus();
window.addEventListener('hashchange', render);
window.addEventListener('pagehide', () => controller?.abort());
window.addEventListener('pageshow', (e) => { if (e.persisted) render(); });
const network = () => $('#offline').classList.toggle('hidden', navigator.onLine);
window.addEventListener('online', network);
window.addEventListener('offline', network);
network();
render();
