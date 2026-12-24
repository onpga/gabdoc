/**
 * GabDoc Web — un shell, deux espaces (Patient / Praticien)
 */
const TZ = 'Africa/Libreville';
const LOCALE = 'fr-FR';
const CITIES = ['Libreville', 'Port-Gentil', 'Franceville', 'Oyem'];

const $ = (sel, root = document) => root.querySelector(sel);
const main = $('#contenu');
const headerEl = $('#siteHeader');
const footerEl = $('#siteFooter');
const modalRoot = $('#modalRoot');

const state = {
  consultType: 'IN_PERSON',
  filters: { cities: [], specialties: [] },
  visioCleanup: null,
};

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;');
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 3400);
}

function token() {
  return sessionStorage.getItem('gabdoc_token');
}
function sessionUser() {
  try {
    return JSON.parse(sessionStorage.getItem('gabdoc_user') || 'null');
  } catch {
    return null;
  }
}
function setSession(auth) {
  if (auth && auth.accessToken) sessionStorage.setItem('gabdoc_token', auth.accessToken);
  if (auth) sessionStorage.setItem('gabdoc_user', JSON.stringify(auth));
}
function clearSession() {
  sessionStorage.removeItem('gabdoc_token');
  sessionStorage.removeItem('gabdoc_user');
}
function role() {
  return sessionUser() && sessionUser().role;
}
function isPatient() {
  return role() === 'PATIENT';
}
function isPrac() {
  return role() === 'PRACTITIONER';
}
function homeHash() {
  if (isPrac()) return '#/espace';
  return '#/';
}

async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token() ? { Authorization: 'Bearer ' + token() } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = { message: text };
  }
  if (!res.ok) {
    throw new Error((raw && raw.error && raw.error.message) || raw.message || 'Erreur ' + res.status);
  }
  return raw && raw.data !== undefined ? raw.data : raw;
}

async function apiUpload(path, file) {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(path, {
    method: 'POST',
    headers: token() ? { Authorization: 'Bearer ' + token() } : {},
    body: fd,
  });
  const text = await res.text();
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = {};
  }
  if (!res.ok) throw new Error((raw.error && raw.error.message) || 'Envoi impossible');
  return raw.data !== undefined ? raw.data : raw;
}

async function downloadDoc(id, name) {
  const res = await fetch('/api/v1/documents/' + id + '/download', {
    headers: { Authorization: 'Bearer ' + token() },
  });
  if (!res.ok) throw new Error('Téléchargement impossible');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name || 'document';
  a.click();
  URL.revokeObjectURL(url);
}

function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(LOCALE, {
    timeZone: TZ,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
function fmtDay(iso) {
  return new Date(iso).toLocaleDateString(LOCALE, {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}
function fmtDayShort(iso) {
  return new Date(iso).toLocaleDateString(LOCALE, {
    timeZone: TZ,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}
function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString(LOCALE, {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
  });
}
function dayKey(iso) {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });
}

function statusInfo(st) {
  const map = {
    PENDING: ['En attente', 'pending'],
    CONFIRMED: ['Confirmé', 'confirmed'],
    COMPLETED: ['Terminé', 'done'],
    CANCELLED: ['Annulé', 'cancelled'],
    REJECTED: ['Refusé', 'cancelled'],
    EXPIRED: ['Expiré', 'cancelled'],
  };
  return map[st] || [st, 'pending'];
}
function consultLabel(type) {
  return type === 'VIDEO' ? 'Vidéo' : 'Cabinet';
}
function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}
function avatarHtml(photo, name) {
  if (photo) return '<div class="avatar"><img src="' + esc(photo) + '" alt="" /></div>';
  return '<div class="avatar">' + esc(initials(name)) + '</div>';
}

function parseRoute() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const split = hash.split('?');
  const params = Object.fromEntries(new URLSearchParams(split[1] || ''));
  const parts = split[0].split('/').filter(Boolean);
  return { parts: parts, params: params };
}

function confirmModal(title, text, okLabel) {
  return new Promise((resolve) => {
    modalRoot.innerHTML =
      '<div class="modal-back" id="modalBack"><div class="modal" role="dialog" aria-modal="true">' +
      '<h3>' + esc(title) + '</h3><p class="muted">' + esc(text) + '</p>' +
      '<div class="modal-actions">' +
      '<button type="button" class="btn btn-ghost" id="modalNo">Annuler</button>' +
      '<button type="button" class="btn btn-primary" id="modalYes">' + esc(okLabel || 'Confirmer') + '</button>' +
      '</div></div></div>';
    const close = (v) => {
      modalRoot.innerHTML = '';
      resolve(v);
    };
    $('#modalNo').onclick = () => close(false);
    $('#modalYes').onclick = () => close(true);
    $('#modalBack').onclick = (e) => {
      if (e.target.id === 'modalBack') close(false);
    };
  });
}

function renderHeader() {
  const u = sessionUser();
  const path = parseRoute().parts[0] || '';
  let nav = '';
  if (!u) {
    nav =
      '<a href="#/" class="' + (!path ? 'on' : '') + '">Rechercher</a>' +
      '<a href="#/connexion">Connexion</a>' +
      '<a class="btn btn-primary" href="#/inscription">Inscription</a>';
  } else if (isPatient()) {
    nav =
      '<a href="#/" class="' + (!path || path === 'resultats' || path === 'praticien' ? 'on' : '') + '">Rechercher</a>' +
      '<a href="#/rdv" class="' + (path === 'rdv' ? 'on' : '') + '">Mes RDV</a>' +
      '<a href="#/documents" class="' + (path === 'documents' ? 'on' : '') + '">Documents</a>' +
      '<a href="#/compte" class="' + (path === 'compte' || path === 'proches' ? 'on' : '') + '">Compte</a>' +
      '<button type="button" class="linkish" id="btnLogout">Déconnexion</button>';
  } else {
    nav =
      '<a href="#/espace" class="' + (path === 'espace' ? 'on' : '') + '">Tableau de bord</a>' +
      '<a href="#/agenda" class="' + (path === 'agenda' ? 'on' : '') + '">Agenda</a>' +
      '<a href="#/a-valider" class="' + (path === 'a-valider' ? 'on' : '') + '">À valider</a>' +
      '<a href="#/blocages" class="' + (path === 'blocages' ? 'on' : '') + '">Indisponibilités</a>' +
      '<a href="#/compte" class="' + (path === 'compte' ? 'on' : '') + '">Compte</a>' +
      '<button type="button" class="linkish" id="btnLogout">Déconnexion</button>';
  }
  const subtitle = u
    ? isPrac()
      ? 'Espace praticien'
      : 'Espace patient'
    : 'Santé au Gabon';
  headerEl.innerHTML =
    '<div class="header-inner">' +
    '<a class="brand" href="' + homeHash() + '">' +
    '<img src="/gabdoc_logo.jpg" alt="" width="36" height="36" onerror="this.style.display=\'none\'" />' +
    '<span>GabDoc<small>' + subtitle + '</small></span></a>' +
    '<nav class="nav">' + nav + '</nav></div>';
  const out = $('#btnLogout');
  if (out) {
    out.onclick = () => {
      clearSession();
      location.hash = '#/';
      render();
    };
  }
}

function requireAuth(redirect) {
  if (token()) return true;
  location.hash = '#/connexion?redirect=' + encodeURIComponent(redirect || location.hash || '#/');
  return false;
}

function forbidCrossSpace(parts) {
  const pracOnly = ['espace', 'agenda', 'a-valider', 'blocages'];
  const patientOnly = ['resultats', 'praticien', 'reserver', 'documents', 'proches'];
  const head = parts[0] || '';
  if (isPrac() && (patientOnly.indexOf(head) >= 0 || head === 'rdv')) {
    location.hash = '#/espace';
    return true;
  }
  if (isPatient() && pracOnly.indexOf(head) >= 0) {
    location.hash = '#/rdv';
    return true;
  }
  if (!sessionUser() && pracOnly.indexOf(head) >= 0) {
    location.hash = '#/connexion?redirect=' + encodeURIComponent('#/' + parts.join('/'));
    return true;
  }
  return false;
}

async function loadFilters() {
  if (state.filters.specialties.length) return;
  try {
    state.filters = await api('GET', '/api/v1/practitioners/meta/filters');
  } catch {
    state.filters = { cities: CITIES, specialties: [] };
  }
}

async function firstAvailable(id) {
  try {
    const data = await api('GET', '/api/v1/practitioners/' + id + '/slots');
    return (data.calendar || []).find((s) => s.status === 'available') || null;
  } catch {
    return null;
  }
}

async function viewHome() {
  if (isPrac()) {
    location.hash = '#/espace';
    return;
  }
  await loadFilters();
  const specs = (state.filters.specialties || []).slice(0, 8);
  main.innerHTML =
    '<section class="hero"><h1>Trouvez un praticien, réservez en quelques clics</h1>' +
    '<p>Consultations au cabinet ou en vidéo, partout au Gabon. Les horaires sont affichés à l’heure de Libreville.</p></section>' +
    '<div class="search-panel"><div class="search-grid">' +
    '<div class="field suggest"><label for="homeQ">Spécialité, nom ou motif</label>' +
    '<input id="homeQ" type="search" placeholder="Ex. pédiatre, Dr Mba…" autocomplete="off" />' +
    '<div id="homeSuggest" class="suggest-list hidden"></div></div>' +
    '<div class="field"><label for="homeCity">Ville</label>' +
    '<input id="homeCity" list="cityList" placeholder="Libreville" />' +
    '<datalist id="cityList">' + (state.filters.cities || CITIES).map((c) => '<option value="' + esc(c) + '"></option>').join('') +
    '</datalist></div>' +
    '<button type="button" class="btn btn-primary" id="homeSearch">Rechercher</button></div>' +
    '<div class="seg" id="homeType">' +
    '<button type="button" data-type="IN_PERSON" class="' + (state.consultType === 'IN_PERSON' ? 'on' : '') + '">Cabinet</button>' +
    '<button type="button" data-type="VIDEO" class="' + (state.consultType === 'VIDEO' ? 'on' : '') + '">Vidéo</button></div></div>' +
    '<div class="chips" id="cityChips">' + CITIES.map((c) => '<button type="button" class="chip" data-city="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>' +
    '<div class="chips">' + specs.map((s) => '<button type="button" class="chip" data-spec="' + esc(s) + '">' + esc(s) + '</button>').join('') + '</div>';

  const go = () => {
    const p = new URLSearchParams();
    const q = $('#homeQ').value.trim();
    const city = $('#homeCity').value.trim();
    if (q) p.set('q', q);
    if (city) p.set('city', city);
    if (state.consultType) p.set('type', state.consultType);
    location.hash = '#/resultats?' + p.toString();
  };
  $('#homeSearch').onclick = go;
  $('#homeQ').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') go();
  });
  $('#homeType').onclick = (e) => {
    const b = e.target.closest('button[data-type]');
    if (!b) return;
    state.consultType = b.dataset.type;
    $('#homeType').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  };
  $('#cityChips').onclick = (e) => {
    const c = e.target.closest('[data-city]');
    if (c) $('#homeCity').value = c.dataset.city;
  };
  main.querySelectorAll('[data-spec]').forEach((el) => {
    el.onclick = () => {
      $('#homeQ').value = el.dataset.spec;
      go();
    };
  });

  let timer;
  $('#homeQ').oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = $('#homeQ').value.trim();
      const box = $('#homeSuggest');
      if (q.length < 2) {
        box.classList.add('hidden');
        return;
      }
      try {
        const path = token()
          ? '/api/v1/search/suggest?q=' + encodeURIComponent(q)
          : '/api/v1/search/suggest-public?q=' + encodeURIComponent(q);
        const s = await api('GET', path);
        const fold = (v) => String(v || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
        const qf = fold(q);
        const specs = (s.specialties && s.specialties.length
          ? s.specialties
          : (state.filters.specialties || []).filter((x) => fold(x).includes(qf))
        ).slice(0, 8);
        const cities = (s.cities || []).slice(0, 4);
        const names = (s.items || [])
          .filter((it) => fold(it.fullName).includes(qf))
          .slice(0, 4);
        if (!specs.length && !cities.length && !names.length) {
          box.classList.add('hidden');
          return;
        }
        let html = '';
        specs.forEach((sp) => {
          html += '<button type="button" data-kind="spec" data-val="' + esc(sp) + '"><strong>' + esc(sp) + '</strong><span class="muted"> · Spécialité</span></button>';
        });
        cities.forEach((c) => {
          html += '<button type="button" data-kind="city" data-val="' + esc(c) + '">' + esc(c) + '<span class="muted"> · Ville</span></button>';
        });
        names.forEach((it) => {
          html += '<button type="button" data-kind="doc" data-val="' + esc(it.practitionerId) + '">' + esc(it.fullName) + '<span class="muted"> · ' + esc(it.specialty) + '</span></button>';
        });
        box.innerHTML = html;
        box.classList.remove('hidden');
        box.querySelectorAll('button').forEach((btn) => {
          btn.onclick = () => {
            if (btn.dataset.kind === 'spec') {
              $('#homeQ').value = btn.dataset.val;
              go();
            } else if (btn.dataset.kind === 'city') {
              $('#homeCity').value = btn.dataset.val;
              go();
            } else {
              location.hash = '#/praticien/' + btn.dataset.val;
            }
          };
        });
      } catch {
        box.classList.add('hidden');
      }
    }, 250);
  };
}

async function viewResults(params) {
  await loadFilters();
  main.innerHTML =
    '<div class="page-head"><div><h1>Résultats</h1><p class="muted" id="resCount">Recherche en cours…</p></div></div>' +
    '<div class="panel" style="margin-bottom:16px"><div class="search-grid">' +
    '<div class="field"><label>Recherche</label><input id="fQ" value="' + esc(params.q || '') + '" /></div>' +
    '<div class="field"><label>Ville</label><input id="fCity" list="fCities" value="' + esc(params.city || '') + '" />' +
    '<datalist id="fCities">' + (state.filters.cities || []).map((c) => '<option value="' + esc(c) + '"></option>').join('') + '</datalist></div>' +
    '<div class="field"><label>Spécialité</label><select id="fSpec"><option value="">Toutes</option>' +
    (state.filters.specialties || [])
      .map((s) => '<option value="' + esc(s) + '"' + (params.specialty === s ? ' selected' : '') + '>' + esc(s) + '</option>')
      .join('') +
    '</select></div></div>' +
    '<div class="seg" id="resType"><button type="button" data-type="IN_PERSON" class="' + (params.type !== 'VIDEO' ? 'on' : '') + '">Cabinet</button>' +
    '<button type="button" data-type="VIDEO" class="' + (params.type === 'VIDEO' ? 'on' : '') + '">Vidéo</button></div>' +
    '<button type="button" class="btn btn-primary" id="fApply" style="margin-top:12px">Appliquer les filtres</button></div>' +
    '<div class="stack" id="resList"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';

  let type = params.type || 'IN_PERSON';
  $('#resType').onclick = (e) => {
    const b = e.target.closest('button[data-type]');
    if (!b) return;
    type = b.dataset.type;
    $('#resType').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  };
  $('#fApply').onclick = () => {
    const p = new URLSearchParams();
    if ($('#fQ').value.trim()) p.set('q', $('#fQ').value.trim());
    if ($('#fCity').value.trim()) p.set('city', $('#fCity').value.trim());
    if ($('#fSpec').value) p.set('specialty', $('#fSpec').value);
    p.set('type', type);
    location.hash = '#/resultats?' + p.toString();
  };

  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.city) qs.set('city', params.city);
  if (params.specialty) qs.set('specialty', params.specialty);
  if (params.type) qs.set('type', params.type);

  try {
    const list = await api('GET', '/api/v1/practitioners?' + qs.toString());
    $('#resCount').textContent = list.length + ' praticien' + (list.length > 1 ? 's' : '');
    if (!list.length) {
      $('#resList').innerHTML =
        '<div class="empty panel"><h3>Aucun praticien trouvé</h3><p>Élargissez la ville ou la spécialité.</p><a class="btn btn-primary" href="#/">Nouvelle recherche</a></div>';
      return;
    }
    const shown = list.slice(0, 30);
    $('#resList').innerHTML = shown
      .map((p) => {
        const name = (p.user && p.user.fullName) || 'Praticien';
        return (
          '<article class="doc-card" data-pid="' + esc(p.id) + '">' +
          avatarHtml(p.photoUrl, name) +
          '<div><h3>' + esc(name) + '</h3>' +
          '<div class="meta">' + esc(p.specialty) + ' · ' + esc(p.city) + '</div>' +
          '<p class="meta">' + esc((p.bio || '').slice(0, 140)) + '</p>' +
          '<p class="meta">' + esc(p.address || 'Adresse communiquée à la confirmation') + '</p>' +
          '<p><span class="badge">' + esc(p.consultationMinutes) + ' min</span> ' +
          (p.acceptsVideo ? '<span class="badge visio">Vidéo</span>' : '') +
          (p.requiresApproval ? ' <span class="badge wait">Validation praticien</span>' : '') +
          '</p>' +
          '<p class="meta slot-hint">Chargement du prochain créneau…</p></div>' +
          '<a class="btn btn-primary" href="#/praticien/' + p.id + (params.type ? '?type=' + encodeURIComponent(params.type) : '') + '">Voir la fiche</a>' +
          '</article>'
        );
      })
      .join('');
    shown.forEach(async (p) => {
      const slot = await firstAvailable(p.id);
      const card = main.querySelector('[data-pid="' + p.id + '"] .slot-hint');
      if (!card) return;
      card.innerHTML = slot
        ? 'Prochain créneau : <strong>' + fmtDate(slot.startsAt) + '</strong>'
        : 'Aucun créneau cette semaine';
    });
  } catch (e) {
    $('#resList').innerHTML = '<div class="panel err">' + esc(e.message) + ' <button class="btn btn-ghost" id="retryRes">Réessayer</button></div>';
    $('#retryRes').onclick = () => viewResults(params);
  }
}

function groupAvailable(calendar) {
  const map = new Map();
  (calendar || []).forEach((s) => {
    const key = dayKey(s.startsAt);
    if (!map.has(key)) map.set(key, { key: key, label: fmtDayShort(s.startsAt), long: fmtDay(s.startsAt), slots: [] });
    map.get(key).slots.push(s);
  });
  return Array.from(map.values());
}

async function viewPractitioner(id, params) {
  main.innerHTML = '<div class="skel"></div>';
  try {
    const p = await api('GET', '/api/v1/practitioners/' + id);
    if (!p) throw new Error('Praticien introuvable');
    const slotsData = await api('GET', '/api/v1/practitioners/' + id + '/slots');
    const days = groupAvailable(slotsData.calendar || []);
    let type = params.type || (p.acceptsInPerson ? 'IN_PERSON' : 'VIDEO');
    if (type === 'VIDEO' && !p.acceptsVideo) type = 'IN_PERSON';
    if (type === 'IN_PERSON' && !p.acceptsInPerson) type = 'VIDEO';
    let selectedDay = days.find((d) => d.slots.some((s) => s.status === 'available')) || days[0];
    let picked = null;
    const name = (p.user && p.user.fullName) || 'Praticien';

    const paint = () => {
      main.innerHTML =
        '<p><a href="#/resultats">← Retour aux résultats</a></p>' +
        '<div class="panel" style="margin:12px 0"><div class="doc-card" style="border:0;padding:0;box-shadow:none">' +
        avatarHtml(p.photoUrl, name) +
        '<div><h1 style="margin:0;font-size:1.4rem">' + esc(name) + '</h1>' +
        '<p class="meta">' + esc(p.specialty) + ' · ' + esc(p.city) + '</p>' +
        '<p>' + esc(p.bio || '') + '</p>' +
        '<p class="meta">' + esc(p.address || '') + '</p>' +
        '<p><span class="badge">' + esc(p.consultationMinutes) + ' min</span> ' +
        (p.acceptsVideo ? '<span class="badge visio">Vidéo</span>' : '') +
        '</p></div></div>' +
        '<div class="seg" id="ficheType">' +
        '<button type="button" data-type="IN_PERSON" class="' + (type === 'IN_PERSON' ? 'on' : '') + '"' + (!p.acceptsInPerson ? ' disabled' : '') + '>Cabinet</button>' +
        '<button type="button" data-type="VIDEO" class="' + (type === 'VIDEO' ? 'on' : '') + '"' + (!p.acceptsVideo ? ' disabled' : '') + '>Vidéo</button></div></div>' +
        '<div class="panel"><h2 style="margin-top:0">Choisir un créneau</h2>' +
        (days.length
          ? '<div class="days" id="dayStrip">' +
            days
              .map(
                (d) =>
                  '<button type="button" class="day' + (selectedDay && selectedDay.key === d.key ? ' on' : '') + '" data-key="' + d.key + '"><strong>' +
                  esc(d.label) +
                  '</strong>' +
                  d.slots.filter((s) => s.status === 'available').length +
                  ' libre(s)</button>',
              )
              .join('') +
            '</div><p class="muted" id="dayLabel">' + esc((selectedDay && selectedDay.long) || '') + '</p><div class="slots" id="slotBox"></div>'
          : '<div class="empty"><h3>Agenda complet</h3><p>Aucun créneau sur les 7 prochains jours.</p></div>') +
        '<button type="button" class="btn btn-primary btn-block" id="btnBook" style="margin-top:16px">Continuer</button></div>';

      const box = $('#slotBox');
      if (box && selectedDay) {
        box.innerHTML = selectedDay.slots
          .map((s) => {
            const disabled = s.status !== 'available';
            const label =
              s.status === 'available'
                ? fmtTime(s.startsAt)
                : s.status === 'pending'
                  ? fmtTime(s.startsAt) + ' · en attente'
                  : fmtTime(s.startsAt) + ' · indisponible';
            return (
              '<button type="button" class="slot' + (picked === s.startsAt ? ' pick' : '') + '" data-start="' +
              esc(s.startsAt) +
              '"' +
              (disabled ? ' disabled' : '') +
              '>' +
              esc(label) +
              '</button>'
            );
          })
          .join('');
        box.querySelectorAll('.slot:not(:disabled)').forEach((btn) => {
          btn.onclick = () => {
            picked = btn.dataset.start;
            paint();
          };
        });
      }
      const strip = $('#dayStrip');
      if (strip) {
        strip.onclick = (e) => {
          const b = e.target.closest('[data-key]');
          if (!b) return;
          selectedDay = days.find((d) => d.key === b.dataset.key);
          picked = null;
          paint();
        };
      }
      $('#ficheType').onclick = (e) => {
        const b = e.target.closest('button[data-type]');
        if (!b || b.disabled) return;
        type = b.dataset.type;
        paint();
      };
      $('#btnBook').onclick = () => {
        if (!picked) {
          toast('Choisissez un créneau');
          return;
        }
        const next = '#/reserver/' + id + '?startsAt=' + encodeURIComponent(picked) + '&type=' + type;
        if (!token()) {
          location.hash = '#/connexion?redirect=' + encodeURIComponent(next);
          return;
        }
        location.hash = next;
      };
    };
    paint();
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

async function viewBook(id, params) {
  if (!requireAuth(location.hash)) return;
  if (!isPatient()) {
    main.innerHTML = '<div class="panel">La réservation est réservée à l’espace patient.</div>';
    return;
  }
  const startsAt = params.startsAt;
  const type = params.type || 'IN_PERSON';
  main.innerHTML = '<div class="skel"></div>';
  try {
    const p = await api('GET', '/api/v1/practitioners/' + id);
    let proches = [];
    try {
      proches = await api('GET', '/api/v1/beneficiaries');
    } catch {
      proches = [];
    }
    const mins = p.consultationMinutes || 20;
    const end = new Date(new Date(startsAt).getTime() + mins * 60000);
    main.innerHTML =
      '<div class="panel"><h1 style="margin-top:0">Confirmer le rendez-vous</h1>' +
      '<p><strong>' + esc(p.user && p.user.fullName) + '</strong> — ' + esc(p.specialty) + '</p>' +
      '<p>' + fmtDate(startsAt) + ' · ' + consultLabel(type) + '</p>' +
      '<div class="duration-box"><div class="muted">Durée de consultation</div><div class="big">' + mins + ' minutes</div>' +
      '<div class="muted">Fin prévue à ' + fmtTime(end.toISOString()) + ' · heure du Gabon</div></div>' +
      (proches.length
        ? '<div class="field"><label>Pour qui ?</label><select id="benef"><option value="">Moi-même</option>' +
          proches.map((b) => '<option value="' + esc(b.id) + '">' + esc(b.fullName) + '</option>').join('') +
          '</select></div>'
        : '') +
      '<div class="field"><label>Motif (optionnel)</label><input id="reason" maxlength="500" placeholder="Ex. suivi, douleur…" /></div>' +
      '<div class="banner info">Après confirmation : notification immédiate, puis rappels prévus la veille (J-1) et 2 heures avant (H-2).</div>' +
      (p.requiresApproval ? '<div class="banner warn">Ce praticien valide les demandes. Le RDV restera en attente jusqu’à acceptation.</div>' : '') +
      '<button type="button" class="btn btn-primary btn-block" id="btnConfirm">Confirmer le rendez-vous</button>' +
      '<p id="bookErr" class="err"></p></div>';
    $('#btnConfirm').onclick = async () => {
      $('#btnConfirm').disabled = true;
      try {
        const body = { practitionerId: id, startsAt: startsAt, type: type };
        const reason = $('#reason').value.trim();
        if (reason) body.consultationReason = reason;
        const benef = $('#benef');
        if (benef && benef.value) body.beneficiaryId = benef.value;
        const appt = await api('POST', '/api/v1/appointments', body);
        toast(appt.status === 'PENDING' ? 'Demande envoyée' : 'Rendez-vous confirmé');
        location.hash = '#/rdv/' + appt.id;
      } catch (e) {
        $('#bookErr').textContent = e.message;
        $('#btnConfirm').disabled = false;
      }
    };
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

function apptCard(a, opts) {
  const info = statusInfo(a.status);
  const join = a.type === 'VIDEO' && a.joinable;
  return (
    '<article class="panel"><span class="status ' + info[1] + '">' + info[0] + '</span>' +
    '<h3 style="margin:8px 0 4px">' + esc(a.displayName) + '</h3>' +
    '<p class="meta">' + fmtDate(a.startsAt) + ' → ' + fmtTime(a.endsAt) + ' · ' + consultLabel(a.type) + ' · ' + (a.durationMinutes || 20) + ' min</p>' +
    '<p class="meta">' + esc(a.joinMessage || '') + '</p>' +
    '<div class="row-actions">' +
    (opts && opts.detail !== false ? '<a class="btn btn-ghost" href="#/rdv/' + a.id + '">Détail</a>' : '') +
    (join ? '<a class="btn btn-primary" href="#/visio/' + a.id + '">Rejoindre la visio</a>' : '') +
    '</div></article>'
  );
}

async function viewRdv() {
  if (!requireAuth('#/rdv')) return;
  if (!isPatient()) {
    location.hash = '#/agenda';
    return;
  }
  main.innerHTML = '<div class="skel"></div>';
  try {
    const list = await api('GET', '/api/v1/appointments');
    const now = Date.now();
    const upcoming = list
      .filter((a) => ['PENDING', 'CONFIRMED'].indexOf(a.status) >= 0 && new Date(a.endsAt).getTime() >= now - 2 * 60000)
      .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
    const hero = upcoming[0];
    const rest = list.filter((a) => !hero || a.id !== hero.id);
    main.innerHTML =
      '<div class="page-head"><h1>Mes rendez-vous</h1><a class="btn btn-primary" href="#/">Nouveau RDV</a></div>' +
      (hero
        ? '<p class="muted">Prochain rendez-vous</p>' + apptCard(hero)
        : '') +
      '<div class="stack">' +
      (rest.length ? rest.map((a) => apptCard(a)).join('') : list.length ? '' : '<div class="empty panel"><h3>Aucun rendez-vous</h3><p><a href="#/">Trouver un praticien</a></p></div>') +
      '</div>';
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

async function viewRdvDetail(id) {
  if (!requireAuth('#/rdv/' + id)) return;
  main.innerHTML = '<div class="skel"></div>';
  try {
    const a = await api('GET', '/api/v1/appointments/' + id);
    const docs = await api('GET', '/api/v1/appointments/' + id + '/documents');
    const info = statusInfo(a.status);
    const notifs = a.notifications || [];
    main.innerHTML =
      '<p><a href="' + (isPrac() ? '#/agenda' : '#/rdv') + '">← Retour</a></p>' +
      '<div class="panel"><span class="status ' + info[1] + '">' + info[0] + '</span>' +
      '<h1 style="margin:8px 0">' + esc(a.displayName) + '</h1>' +
      '<p>' + fmtDate(a.startsAt) + ' → ' + fmtTime(a.endsAt) + '</p>' +
      '<p class="meta">' + consultLabel(a.type) + ' · ' + (a.durationMinutes || 20) + ' min</p>' +
      (a.consultationReason ? '<p>Motif : ' + esc(a.consultationReason) + '</p>' : '') +
      (a.beneficiary ? '<p>Pour : ' + esc(a.beneficiary.fullName) + '</p>' : '') +
      '<p class="meta">' + esc(a.joinMessage || '') + '</p>' +
      (notifs.length
        ? '<p class="muted">Notifications : ' + notifs.map((n) => n.type).join(', ') + '</p>'
        : '<p class="muted">Confirmation enregistrée. Rappels J-1 et H-2 prévus.</p>') +
      '<div class="row-actions">' +
      (a.type === 'VIDEO' && a.joinable ? '<a class="btn btn-primary" href="#/visio/' + a.id + '">Rejoindre la visio</a>' : '') +
      (['PENDING', 'CONFIRMED'].indexOf(a.status) >= 0
        ? '<button type="button" class="btn btn-ghost" id="btnMove">Reporter</button><button type="button" class="btn btn-danger" id="btnCancel">Annuler</button>'
        : '') +
      '</div></div>' +
      '<div class="panel" style="margin-top:12px"><h2 style="margin-top:0">Documents de la consultation</h2>' +
      '<input type="file" id="docFile" accept=".pdf,image/jpeg,image/png,image/webp" />' +
      '<button type="button" class="btn btn-ghost" id="btnUp" style="margin-top:8px">Ajouter un document</button>' +
      '<ul id="docList">' +
      ((docs || []).map((d) => '<li><button type="button" class="linkish" data-dl="' + d.id + '" data-name="' + esc(d.fileName) + '">' + esc(d.fileName) + '</button></li>').join('') ||
        '<li class="muted">Aucun document</li>') +
      '</ul><p id="docErr" class="err"></p></div>' +
      '<div id="moveBox"></div>';

    const cancelBtn = $('#btnCancel');
    if (cancelBtn) {
      cancelBtn.onclick = async () => {
        const ok = await confirmModal('Annuler le rendez-vous', 'Le créneau sera libéré. Cette action est définitive.', 'Annuler le RDV');
        if (!ok) return;
        await api('PATCH', '/api/v1/appointments/' + id + '/cancel');
        toast('Rendez-vous annulé');
        viewRdvDetail(id);
      };
    }
    const moveBtn = $('#btnMove');
    if (moveBtn) {
      moveBtn.onclick = async () => {
        const slots = await api('GET', '/api/v1/practitioners/' + a.practitionerId + '/slots');
        const free = (slots.calendar || []).filter((s) => s.status === 'available');
        $('#moveBox').innerHTML =
          '<div class="panel"><h3>Nouveau créneau</h3><div class="slots">' +
          free
            .slice(0, 24)
            .map((s) => '<button type="button" class="slot" data-start="' + esc(s.startsAt) + '">' + fmtDate(s.startsAt) + '</button>')
            .join('') +
          '</div></div>';
        $('#moveBox').querySelectorAll('.slot').forEach((btn) => {
          btn.onclick = async () => {
            const ok = await confirmModal('Reporter', 'Confirmer le report au ' + fmtDate(btn.dataset.start) + ' ?', 'Reporter');
            if (!ok) return;
            await api('PATCH', '/api/v1/appointments/' + id + '/reschedule', { startsAt: btn.dataset.start });
            toast('Rendez-vous reporté');
            viewRdvDetail(id);
          };
        });
      };
    }
    $('#btnUp').onclick = async () => {
      const f = $('#docFile').files && $('#docFile').files[0];
      if (!f) return;
      try {
        await apiUpload('/api/v1/appointments/' + id + '/documents', f);
        toast('Document ajouté');
        viewRdvDetail(id);
      } catch (e) {
        $('#docErr').textContent = e.message;
      }
    };
    main.querySelectorAll('[data-dl]').forEach((b) => {
      b.onclick = () => downloadDoc(b.dataset.dl, b.dataset.name).catch((e) => toast(e.message));
    });
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

async function viewDocuments() {
  if (!requireAuth('#/documents')) return;
  if (!isPatient()) {
    location.hash = '#/espace';
    return;
  }
  main.innerHTML = '<div class="skel"></div>';
  try {
    const docs = await api('GET', '/api/v1/patient/documents');
    main.innerHTML =
      '<div class="page-head"><h1>Mes documents</h1></div>' +
      (docs.length
        ? '<div class="panel"><ul>' +
          docs
            .map(
              (d) =>
                '<li><button type="button" class="linkish" data-dl="' + d.id + '" data-name="' + esc(d.fileName) + '">' +
                esc(d.fileName) +
                '</button> <span class="muted">' +
                fmtDate(d.createdAt) +
                '</span></li>',
            )
            .join('') +
          '</ul></div>'
        : '<div class="empty panel"><h3>Aucun document</h3><p>Les pièces jointes à vos consultations apparaîtront ici.</p></div>');
    main.querySelectorAll('[data-dl]').forEach((b) => {
      b.onclick = () => downloadDoc(b.dataset.dl, b.dataset.name).catch((e) => toast(e.message));
    });
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

async function viewAccount() {
  if (!requireAuth('#/compte')) return;
  main.innerHTML = '<div class="skel"></div>';
  try {
    const me = await api('GET', '/api/v1/auth/me');
    if (isPatient()) {
      let proches = [];
      try {
        proches = await api('GET', '/api/v1/beneficiaries');
      } catch {
        proches = [];
      }
      main.innerHTML =
        '<div class="page-head"><h1>Compte patient</h1></div>' +
        '<div class="panel"><p><strong>' + esc(me.fullName) + '</strong></p><p class="meta">' + esc(me.email) + '</p>' +
        '<p class="meta">' + esc(me.phone || 'Téléphone non renseigné') + ' · ' + esc(me.city || '') + '</p></div>' +
        '<div class="panel" style="margin-top:12px"><h2 style="margin-top:0">Proches</h2>' +
        '<ul>' + (proches.map((b) => '<li>' + esc(b.fullName) + (b.relation ? ' · ' + esc(b.relation) : '') + '</li>').join('') || '<li class="muted">Aucun proche</li>') + '</ul>' +
        '<div class="field"><label>Nom du proche</label><input id="bName" /></div>' +
        '<div class="field"><label>Lien</label><input id="bRel" placeholder="Enfant, conjoint…" /></div>' +
        '<button type="button" class="btn btn-primary" id="bAdd">Ajouter</button></div>';
      $('#bAdd').onclick = async () => {
        await api('POST', '/api/v1/beneficiaries', { fullName: $('#bName').value.trim(), relation: $('#bRel').value.trim() || undefined });
        toast('Proche ajouté');
        viewAccount();
      };
      return;
    }
    const prac = await api('GET', '/api/v1/practitioner/me');
    main.innerHTML =
      '<div class="page-head"><h1>Compte praticien</h1></div>' +
      '<div class="panel"><p><strong>' + esc(prac.user.fullName) + '</strong></p>' +
      '<p class="meta">' + esc(prac.specialty) + ' · ' + esc(prac.city) + '</p>' +
      '<p class="meta">' + esc(prac.address || '') + '</p>' +
      '<div class="field"><label>Durée de consultation</label><select id="mins"><option value="15"' +
      (prac.consultationMinutes === 15 ? ' selected' : '') +
      '>15 minutes</option><option value="20"' +
      (prac.consultationMinutes === 20 ? ' selected' : '') +
      '>20 minutes</option></select></div>' +
      '<label class="muted"><input type="checkbox" id="needOk"' + (prac.requiresApproval ? ' checked' : '') + ' /> Valider manuellement les demandes de RDV</label>' +
      '<button type="button" class="btn btn-primary" id="saveProf" style="margin-top:12px">Enregistrer</button></div>';
    $('#saveProf').onclick = async () => {
      await api('PATCH', '/api/v1/practitioner/profile', {
        consultationMinutes: Number($('#mins').value),
        requiresApproval: $('#needOk').checked,
      });
      toast('Profil mis à jour');
    };
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

async function viewEspace() {
  if (!requireAuth('#/espace')) return;
  if (!isPrac()) {
    location.hash = '#/';
    return;
  }
  main.innerHTML = '<div class="skel"></div>';
  try {
    const [list, pending] = await Promise.all([
      api('GET', '/api/v1/appointments'),
      api('GET', '/api/v1/practitioner/appointments/pending'),
    ]);
    const today = dayKey(new Date().toISOString());
    const todayList = list.filter((a) => dayKey(a.startsAt) === today && a.status !== 'CANCELLED');
    const nextVideo = list.find((a) => a.type === 'VIDEO' && a.joinable);
    main.innerHTML =
      '<div class="page-head"><h1>Tableau de bord</h1></div>' +
      '<div class="kpi">' +
      '<div class="card"><span class="muted">Aujourd’hui</span><strong>' + todayList.length + '</strong></div>' +
      '<div class="card"><span class="muted">À valider</span><strong>' + pending.length + '</strong></div>' +
      '<div class="card"><span class="muted">Confirmés</span><strong>' + list.filter((a) => a.status === 'CONFIRMED').length + '</strong></div>' +
      '<div class="card"><span class="muted">Visio ouverte</span><strong>' + (nextVideo ? 'Oui' : 'Non') + '</strong></div></div>' +
      (nextVideo
        ? '<div class="panel" style="margin-top:16px"><h2 style="margin-top:0">Visio maintenant</h2><p>' +
          esc(nextVideo.displayName) +
          ' · ' +
          fmtDate(nextVideo.startsAt) +
          '</p><a class="btn btn-primary" href="#/visio/' +
          nextVideo.id +
          '">Préparer et rejoindre</a></div>'
        : '') +
      '<div class="panel" style="margin-top:16px"><h2 style="margin-top:0">Prochains patients</h2>' +
      (todayList.length ? todayList.map((a) => apptCard(a)).join('') : '<p class="muted">Aucun rendez-vous aujourd’hui.</p>') +
      '</div>';
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

async function viewAgenda() {
  if (!requireAuth('#/agenda')) return;
  if (!isPrac()) {
    location.hash = '#/rdv';
    return;
  }
  main.innerHTML = '<div class="skel"></div>';
  try {
    const list = await api('GET', '/api/v1/appointments');
    const groups = new Map();
    list.forEach((a) => {
      const k = dayKey(a.startsAt);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(a);
    });
    const keys = Array.from(groups.keys()).sort();
    main.innerHTML =
      '<div class="page-head"><h1>Agenda</h1></div>' +
      (keys.length
        ? keys
            .map((k) => {
              const items = groups.get(k);
              return '<h2>' + esc(fmtDay(items[0].startsAt)) + '</h2><div class="stack">' + items.map((a) => apptCard(a)).join('') + '</div>';
            })
            .join('')
        : '<div class="empty panel"><h3>Agenda vide</h3></div>');
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

async function viewPending() {
  if (!requireAuth('#/a-valider')) return;
  if (!isPrac()) {
    location.hash = '#/';
    return;
  }
  main.innerHTML = '<div class="skel"></div>';
  try {
    const pending = await api('GET', '/api/v1/practitioner/appointments/pending');
    main.innerHTML =
      '<div class="page-head"><h1>Demandes à valider</h1></div>' +
      (pending.length
        ? '<div class="stack">' +
          pending
            .map(
              (a) =>
                '<article class="panel"><h3 style="margin-top:0">' + esc(a.displayName) + '</h3>' +
                '<p class="meta">' + fmtDate(a.startsAt) + ' · ' + consultLabel(a.type) + '</p>' +
                '<div class="row-actions"><button type="button" class="btn btn-primary" data-ok="' + a.id + '">Accepter</button>' +
                '<button type="button" class="btn btn-danger" data-no="' + a.id + '">Refuser</button></div></article>',
            )
            .join('') +
          '</div>'
        : '<div class="empty panel"><h3>Aucune demande en attente</h3></div>');
    main.querySelectorAll('[data-ok]').forEach((b) => {
      b.onclick = async () => {
        await api('POST', '/api/v1/practitioner/appointments/' + b.dataset.ok + '/accept');
        toast('Rendez-vous accepté');
        viewPending();
      };
    });
    main.querySelectorAll('[data-no]').forEach((b) => {
      b.onclick = async () => {
        const ok = await confirmModal('Refuser la demande', 'Le créneau sera libéré.', 'Refuser');
        if (!ok) return;
        await api('POST', '/api/v1/practitioner/appointments/' + b.dataset.no + '/reject');
        toast('Demande refusée');
        viewPending();
      };
    });
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

async function viewBlocks() {
  if (!requireAuth('#/blocages')) return;
  if (!isPrac()) {
    location.hash = '#/';
    return;
  }
  main.innerHTML = '<div class="skel"></div>';
  try {
    const blocks = await api('GET', '/api/v1/practitioner/slot-blocks');
    main.innerHTML =
      '<div class="page-head"><h1>Indisponibilités</h1></div>' +
      '<div class="panel"><div class="search-grid">' +
      '<div class="field"><label>Début</label><input id="bStart" type="datetime-local" /></div>' +
      '<div class="field"><label>Fin</label><input id="bEnd" type="datetime-local" /></div>' +
      '<div class="field"><label>Motif</label><input id="bReason" placeholder="Congé, formation…" /></div></div>' +
      '<button type="button" class="btn btn-primary" id="bAdd">Bloquer la plage</button></div>' +
      '<div class="stack" style="margin-top:12px">' +
      (blocks.length
        ? blocks
            .map(
              (b) =>
                '<div class="panel"><strong>' + fmtDate(b.startsAt) + '</strong> → ' + fmtDate(b.endsAt) +
                '<p class="muted">' + esc(b.reason || '') + '</p>' +
                '<button type="button" class="btn btn-ghost" data-del="' + b.id + '">Retirer</button></div>',
            )
            .join('')
        : '<div class="empty panel"><h3>Aucun blocage</h3></div>') +
      '</div>';
    $('#bAdd').onclick = async () => {
      const startsAt = new Date($('#bStart').value).toISOString();
      const endsAt = new Date($('#bEnd').value).toISOString();
      await api('POST', '/api/v1/practitioner/slot-blocks', {
        startsAt: startsAt,
        endsAt: endsAt,
        reason: $('#bReason').value.trim() || undefined,
      });
      toast('Plage bloquée');
      viewBlocks();
    };
    main.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = async () => {
        await api('DELETE', '/api/v1/practitioner/slot-blocks/' + b.dataset.del);
        viewBlocks();
      };
    });
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

async function viewVisio(id) {
  if (!requireAuth('#/visio/' + id)) return;
  if (state.visioCleanup) {
    state.visioCleanup();
    state.visioCleanup = null;
  }
  footerEl.classList.add('hidden');
  main.classList.add('wide');
  main.innerHTML = '<div class="skel"></div>';
  try {
    const appt = await api('GET', '/api/v1/appointments/' + id);
    const vs = await api('GET', '/api/v1/appointments/' + id + '/visio-state');
    if (!vs.joinable) {
      main.innerHTML =
        '<div class="panel"><h1>Visio indisponible</h1><p>' + esc(vs.joinMessage) + '</p>' +
        '<a class="btn btn-primary" href="' + (isPrac() ? '#/agenda' : '#/rdv') + '">Retour</a></div>';
      return;
    }
    main.innerHTML =
      '<div class="panel"><h1 style="margin-top:0">Préparer ma visio</h1>' +
      '<p class="muted">' + esc(appt.displayName) + ' · ' + fmtDate(appt.startsAt) + '</p>' +
      '<ul class="check"><li id="chkCam">Caméra — non testée</li><li id="chkMic">Micro — non testé</li><li id="chkSpk">Son — non testé</li></ul>' +
      '<button type="button" class="btn btn-ghost" id="btnTest">Tester caméra et micro</button>' +
      '<button type="button" class="btn btn-ghost" id="btnBeep">Tester le son</button>' +
      '<button type="button" class="btn btn-primary" id="btnEnter">Entrer dans la salle</button>' +
      '<p id="prepErr" class="err"></p></div>';

    let preview;
    $('#btnTest').onclick = async () => {
      try {
        preview = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        $('#chkCam').textContent = 'Caméra — OK';
        $('#chkMic').textContent = 'Micro — OK';
      } catch (e) {
        $('#prepErr').textContent = 'Autorisez la caméra et le micro pour continuer.';
      }
    };
    $('#btnBeep').onclick = () => {
      const ctx = new AudioContext();
      const o = ctx.createOscillator();
      o.connect(ctx.destination);
      o.start();
      setTimeout(() => {
        o.stop();
        ctx.close();
      }, 180);
      $('#chkSpk').textContent = 'Son — OK';
    };
    $('#btnEnter').onclick = async () => {
      if (preview) preview.getTracks().forEach((t) => t.stop());
      await enterRoom(id, appt);
    };
  } catch (e) {
    main.innerHTML = '<div class="panel err">' + esc(e.message) + '</div>';
  }
}

async function enterRoom(id, appt) {
  const { Room, RoomEvent, Track } = await import('https://cdn.jsdelivr.net/npm/livekit-client@2.9.9/+esm');
  let room = null;
  const timers = [];
  const cleanup = () => {
    timers.forEach(clearInterval);
    if (room) room.disconnect();
    room = null;
    footerEl.classList.remove('hidden');
    main.classList.remove('wide');
  };
  state.visioCleanup = cleanup;

  main.innerHTML =
    '<div class="visio-wrap"><div class="stage"><video id="remoteV" autoplay playsinline></video>' +
    '<div class="pip"><video id="localV" autoplay playsinline muted></video></div></div>' +
    '<div class="panel"><h2 style="margin-top:0">' + esc(appt.displayName) + '</h2>' +
    '<p id="visioTimer" class="muted"></p><div id="visioBanner" class="banner warn hidden"></div>' +
    '<p id="visioMsg" class="muted"></p>' +
    '<button type="button" class="btn btn-primary btn-block" id="btnAudio">Activer le son</button>' +
    '<button type="button" class="btn btn-ghost btn-block" id="btnCam">Couper / activer la caméra</button>' +
    '<button type="button" class="btn btn-ghost btn-block" id="btnMic">Couper / activer le micro</button>' +
    '<button type="button" class="btn btn-ghost btn-block" id="btnFlip">Changer de caméra</button>' +
    '<button type="button" class="btn btn-ghost btn-block" id="btnProlong" style="display:none">Prolonger</button>' +
    '<button type="button" class="btn btn-ghost btn-block" id="btnEnd" style="display:none">Terminer</button>' +
    '<div class="field" style="margin-top:12px"><label>Document de séance</label><input type="file" id="vDoc" accept=".pdf,image/jpeg,image/png,image/webp" /></div>' +
    '<button type="button" class="btn btn-ghost btn-block" id="btnVDoc">Envoyer le document</button>' +
    '<button type="button" class="btn btn-danger btn-block" id="btnLeave">Quitter</button>' +
    '<p id="visioErr" class="err"></p><audio id="remoteA" autoplay playsinline></audio></div></div>';

  const remoteV = $('#remoteV');
  const localV = $('#localV');
  const remoteA = $('#remoteA');
  let camOn = true;
  let micOn = true;
  let facing = 'user';

  const attach = () => {
    if (!room) return;
    room.remoteParticipants.forEach((p) => {
      p.trackPublications.forEach((pub) => {
        if (pub.track && pub.isSubscribed && pub.track.kind === Track.Kind.Video) {
          remoteV.srcObject = new MediaStream([pub.track.mediaStreamTrack]);
        }
        if (pub.track && pub.isSubscribed && pub.track.kind === Track.Kind.Audio) {
          remoteA.srcObject = new MediaStream([pub.track.mediaStreamTrack]);
        }
      });
    });
  };

  try {
    const lk = await api('GET', '/api/v1/appointments/' + id + '/video-token');
    room = new Room({ adaptiveStream: true });
    room.on(RoomEvent.TrackSubscribed, attach);
    room.on(RoomEvent.TrackUnsubscribed, attach);
    room.on(RoomEvent.Reconnecting, () => {
      $('#visioMsg').textContent = 'Reconnexion en cours…';
    });
    room.on(RoomEvent.Reconnected, () => {
      $('#visioMsg').textContent = 'Reconnecté';
      attach();
    });
    await room.connect(lk.url, lk.token);
    await room.localParticipant.setMicrophoneEnabled(true);
    await room.localParticipant.setCameraEnabled(true, { facingMode: facing });
    const pub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    if (pub && pub.track) localV.srcObject = new MediaStream([pub.track.mediaStreamTrack]);
  } catch (e) {
    $('#visioErr').textContent = e.message;
    return;
  }

  $('#btnAudio').onclick = async () => {
    try {
      await remoteA.play();
    } catch {
      /* gesture already provided */
    }
    attach();
  };
  $('#btnCam').onclick = async () => {
    camOn = !camOn;
    await room.localParticipant.setCameraEnabled(camOn, { facingMode: facing });
  };
  $('#btnMic').onclick = async () => {
    micOn = !micOn;
    await room.localParticipant.setMicrophoneEnabled(micOn);
  };
  $('#btnFlip').onclick = async () => {
    facing = facing === 'user' ? 'environment' : 'user';
    await room.localParticipant.setCameraEnabled(true, { facingMode: facing });
    const pub = room.localParticipant.getTrackPublication(Track.Source.Camera);
    if (pub && pub.track) localV.srcObject = new MediaStream([pub.track.mediaStreamTrack]);
  };
  $('#btnLeave').onclick = () => {
    cleanup();
    location.hash = isPrac() ? '#/agenda' : '#/rdv';
  };
  $('#btnProlong').onclick = async () => {
    await api('POST', '/api/v1/appointments/' + id + '/visio/prolong');
    toast('Consultation prolongée');
  };
  $('#btnEnd').onclick = async () => {
    await api('POST', '/api/v1/appointments/' + id + '/visio/end');
    cleanup();
    location.hash = isPrac() ? '#/agenda' : '#/rdv';
  };
  $('#btnVDoc').onclick = async () => {
    const f = $('#vDoc').files && $('#vDoc').files[0];
    if (!f) return;
    try {
      await apiUpload('/api/v1/appointments/' + id + '/documents', f);
      toast('Document envoyé');
    } catch (e) {
      $('#visioErr').textContent = e.message;
    }
  };

  let alert5 = false;
  let alert1 = false;
  const tick = async () => {
    let vs;
    try {
      vs = await api('GET', '/api/v1/appointments/' + id + '/visio-state');
    } catch {
      return;
    }
    $('#visioMsg').textContent = vs.joinMessage || '';
    const end = new Date(vs.effectiveEndsAt || appt.endsAt).getTime();
    const windowEnd = new Date(vs.windowEndsAt || appt.endsAt).getTime();
    const remain = end - Date.now();
    if (remain > 0) {
      const m = Math.floor(remain / 60000);
      const s = Math.floor((remain % 60000) / 1000);
      $('#visioTimer').textContent = 'Fin du créneau dans ' + m + ':' + String(s).padStart(2, '0');
    } else {
      $('#visioTimer').textContent = 'Créneau écoulé — vous pouvez prolonger ou terminer';
    }
    const banner = $('#visioBanner');
    if (remain <= 5 * 60000 && remain > 60000 && !alert5) {
      alert5 = true;
      banner.textContent = 'Plus que 5 minutes avant la fin du créneau.';
      banner.classList.remove('hidden');
    }
    if (remain <= 60000 && remain > 0 && !alert1) {
      alert1 = true;
      banner.textContent = 'Plus qu’une minute. La consultation ne sera pas coupée brutalement.';
      banner.classList.remove('hidden');
    }
    if (remain <= 2 * 60000) {
      $('#btnProlong').style.display = 'inline-flex';
      $('#btnEnd').style.display = 'inline-flex';
    }
    if (Date.now() >= windowEnd) {
      banner.textContent = 'La fenêtre de visio est terminée.';
      banner.classList.remove('hidden');
    }
  };
  tick();
  timers.push(setInterval(tick, 1000));
}

function viewAuth(mode, params) {
  const login = mode === 'connexion';
  const espace = params.espace === 'praticien' || location.pathname.indexOf('/pro') === 0;
  main.innerHTML =
    '<div class="panel auth-card"><h1 style="margin-top:0">' + (login ? 'Connexion' : 'Créer un compte patient') + '</h1>' +
    '<p class="muted">' + (espace && login ? 'Espace praticien ou patient — vous serez orienté selon votre compte.' : 'Les comptes praticiens sont fournis par GabDoc.') + '</p>' +
    '<div class="auth-tabs">' +
    '<button type="button" class="' + (login ? 'on' : '') + '" data-go="connexion">Connexion</button>' +
    '<button type="button" class="' + (!login ? 'on' : '') + '" data-go="inscription">Inscription</button></div>' +
    '<div class="field" id="emailField"><label>Email</label><input id="authEmail" type="email" autocomplete="username" /></div>' +
    (!login
      ? '<div class="field"><label>Nom complet</label><input id="authName" /></div>' +
        '<div class="field"><label>Téléphone</label><input id="authPhoneReg" type="tel" autocomplete="tel" /></div>' +
        '<div class="field"><label>Ville</label><input id="authCity" placeholder="Libreville" /></div>'
      : '') +
    '<div class="field"><label>Mot de passe</label><input id="authPass" type="password" minlength="8" autocomplete="' + (login ? 'current-password' : 'new-password') + '" /></div>' +
    (login
      ? '<p class="muted"><button type="button" class="linkish" id="togglePhone">Connexion par téléphone</button></p>' +
        '<div class="field hidden" id="phoneField"><label>Téléphone</label><input id="authPhone" type="tel" placeholder="+241…" autocomplete="tel" /></div>'
      : '') +
    '<button type="button" class="btn btn-primary btn-block" id="authSubmit">' + (login ? 'Se connecter' : 'Créer mon compte') + '</button>' +
    '<p id="authErr" class="err"></p>' +
    (login ? '<p class="muted">Démo patient : patient.demo@gabdoc.ga · Démo praticien : dr.mba@gabdoc.ga<br>Mot de passe : Demo1234!</p>' : '') +
    '</div>';
  main.querySelectorAll('[data-go]').forEach((b) => {
    b.onclick = () => {
      location.hash = '#/' + b.dataset.go;
    };
  });
  const togglePhone = $('#togglePhone');
  if (togglePhone) {
    togglePhone.onclick = () => {
      const phoneField = $('#phoneField');
      const emailField = $('#emailField');
      const usePhone = phoneField.classList.contains('hidden');
      phoneField.classList.toggle('hidden', !usePhone);
      emailField.classList.toggle('hidden', usePhone);
      togglePhone.textContent = usePhone ? 'Connexion par email' : 'Connexion par téléphone';
      if (usePhone) $('#authEmail').value = '';
      else $('#authPhone').value = '';
    };
  }
  $('#authPass').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('#authSubmit').click();
  });
  $('#authSubmit').onclick = async () => {
    try {
      const password = $('#authPass').value;
      if (!password || password.length < 8) {
        throw new Error('Saisissez votre mot de passe (8 caractères minimum).');
      }
      let auth;
      if (login) {
        const phoneMode = $('#phoneField') && !$('#phoneField').classList.contains('hidden');
        const body = { password: password };
        if (phoneMode) {
          const phone = $('#authPhone').value.trim();
          if (!phone) throw new Error('Saisissez votre numéro de téléphone.');
          body.phone = phone;
        } else {
          const email = $('#authEmail').value.trim();
          if (!email) throw new Error('Saisissez votre email.');
          body.email = email;
        }
        auth = await api('POST', '/api/v1/auth/login', body);
      } else {
        auth = await api('POST', '/api/v1/auth/register', {
          email: $('#authEmail').value.trim(),
          password: password,
          fullName: $('#authName').value.trim(),
          phone: $('#authPhoneReg').value.trim() || undefined,
          city: $('#authCity').value.trim() || undefined,
        });
      }
      setSession(auth);
      const me = await api('GET', '/api/v1/auth/me');
      setSession(Object.assign({}, auth, me, { accessToken: auth.accessToken, role: me.role || auth.role }));
      toast('Bienvenue');
      if (params.redirect) {
        const red = decodeURIComponent(params.redirect);
        location.hash = red.charAt(0) === '#' ? red : '#' + red;
      } else {
        location.hash = me.role === 'PRACTITIONER' || auth.role === 'PRACTITIONER' ? '#/espace' : '#/rdv';
      }
    } catch (e) {
      $('#authErr').textContent = e.message;
    }
  };
}

async function render() {
  try {
    if (state.visioCleanup && parseRoute().parts[0] !== 'visio') {
      state.visioCleanup();
      state.visioCleanup = null;
    }
    if (parseRoute().parts[0] !== 'visio') {
      footerEl.classList.remove('hidden');
      main.classList.remove('wide');
    }
    if (location.pathname.indexOf('/pro') === 0 && !location.hash) {
      location.hash = isPrac() ? '#/espace' : '#/connexion?espace=praticien';
    }
    renderHeader();
    const route = parseRoute();
    const parts = route.parts;
    const params = route.params;
    if (forbidCrossSpace(parts)) return;
    if (!parts.length) await viewHome();
    else if (parts[0] === 'resultats') await viewResults(params);
    else if (parts[0] === 'praticien' && parts[1]) await viewPractitioner(parts[1], params);
    else if (parts[0] === 'reserver' && parts[1]) await viewBook(parts[1], params);
    else if (parts[0] === 'rdv' && parts[1]) await viewRdvDetail(parts[1]);
    else if (parts[0] === 'rdv') await viewRdv();
    else if (parts[0] === 'documents') await viewDocuments();
    else if (parts[0] === 'compte' || parts[0] === 'proches') await viewAccount();
    else if (parts[0] === 'espace') await viewEspace();
    else if (parts[0] === 'agenda') await viewAgenda();
    else if (parts[0] === 'a-valider') await viewPending();
    else if (parts[0] === 'blocages') await viewBlocks();
    else if (parts[0] === 'visio' && parts[1]) await viewVisio(parts[1]);
    else if (parts[0] === 'connexion') viewAuth('connexion', params);
    else if (parts[0] === 'inscription') viewAuth('inscription', params);
    else main.innerHTML = '<div class="empty panel"><h3>Page introuvable</h3><a href="' + homeHash() + '">Retour</a></div>';
  } catch (e) {
    console.error(e);
    main.innerHTML = '<div class="panel err"><h2>Un problème est survenu</h2><p>' + esc(e.message) + '</p><button class="btn btn-primary" onclick="location.reload()">Recharger</button></div>';
  }
}

window.addEventListener('hashchange', render);
window.addEventListener('offline', () => $('#offline').classList.remove('hidden'));
window.addEventListener('online', () => $('#offline').classList.add('hidden'));
if (!navigator.onLine) $('#offline').classList.remove('hidden');
render();
