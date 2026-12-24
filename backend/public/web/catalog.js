const fold = (v) => String(v || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function recent() {
  try { return JSON.parse(sessionStorage.getItem('gabdoc_recent') || '[]'); }
  catch { return []; }
}
function remember(q) {
  if (!q) return;
  const next = [q, ...recent().filter((x) => fold(x) !== fold(q))].slice(0, 6);
  sessionStorage.setItem('gabdoc_recent', JSON.stringify(next));
}

function avatar(p, name) {
  if (p.photoUrl) return `<div class="avatar"><img src="${p.photoUrl}" alt=""></div>`;
  const initials = String(name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return `<div class="avatar">${initials}</div>`;
}

function groupDays(calendar, dayKey, fmtDay) {
  const map = new Map();
  (calendar || []).forEach((s) => {
    const key = dayKey(s.startsAt);
    if (!map.has(key)) map.set(key, { key, label: fmtDay(s.startsAt), slots: [] });
    map.get(key).slots.push(s);
  });
  return [...map.values()];
}

export async function calendar(ctx, box, practitionerId, onPick) {
  const { get, fmtTime, fmtDay, dayKey, esc } = ctx;
  box.innerHTML = '<div class="skel" role="status" aria-label="Chargement des créneaux"></div>';
  try {
    const data = await get('practitioners/' + practitionerId + '/slots');
    const days = groupDays(data.calendar, dayKey, fmtDay);
    let selected = days.find((d) => d.slots.some((s) => s.status === 'available')) || days[0];
    const paint = () => {
      if (!days.length) {
        box.innerHTML = '<div class="empty"><h2>Agenda complet</h2><p>Aucun créneau sur les 7 prochains jours.</p></div>';
        return;
      }
      box.innerHTML = `<div class="days">${days.map((d) =>
        `<button type="button" class="day ${selected && selected.key === d.key ? 'on' : ''}" data-key="${d.key}">
          <strong>${esc(d.label)}</strong>${d.slots.filter((s) => s.status === 'available').length} libre(s)</button>`).join('')}</div>
        <div class="slots">${(selected?.slots || []).map((s) => {
          const free = s.status === 'available';
          const label = free ? fmtTime(s.startsAt) : fmtTime(s.startsAt) + (s.status === 'pending' ? ' · en attente' : ' · indisponible');
          return `<button type="button" class="slot" data-start="${esc(s.startsAt)}" ${free ? '' : 'disabled'}>${esc(label)}</button>`;
        }).join('')}</div>`;
      box.querySelector('.days').onclick = (e) => {
        const b = e.target.closest('[data-key]');
        if (!b) return;
        selected = days.find((d) => d.key === b.dataset.key);
        paint();
      };
      box.querySelectorAll('.slot:not(:disabled)').forEach((btn) => {
        btn.onclick = () => onPick(selected.slots.find((s) => s.startsAt === btn.dataset.start));
      });
    };
    paint();
  } catch (e) {
    box.innerHTML = `<p class="err">${esc(e.message)}</p><button class="btn btn-ghost">Réessayer</button>`;
    box.querySelector('button').onclick = () => calendar(ctx, box, practitionerId, onPick);
  }
}

async function filters(ctx) {
  if (filters.cache) return filters.cache;
  try { filters.cache = await ctx.get('practitioners/meta/filters'); }
  catch { filters.cache = { cities: ['Libreville', 'Port-Gentil', 'Franceville'], specialties: [] }; }
  return filters.cache;
}

function searchUrl(params) {
  const q = new URLSearchParams();
  if (params.q) q.set('q', params.q);
  if (params.city) q.set('city', params.city);
  if (params.specialty) q.set('specialty', params.specialty);
  q.set('type', params.type === 'VIDEO' ? 'VIDEO' : 'IN_PERSON');
  return '#/resultats?' + q.toString();
}

async function home(ctx) {
  const { root, icon, esc } = ctx;
  const meta = await filters(ctx);
  const type = ctx.params.type === 'VIDEO' ? 'VIDEO' : 'IN_PERSON';
  root.innerHTML = `<section class="hero">
    <div><h1>Un créneau.<br><em>Pas une file d’attente.</em></h1>
    <p>Choisissez une spécialité, voyez les horaires, réservez. Heure du Gabon.</p></div>
    <img src="/app/consultation.svg" alt=""></section>
    <form class="search-panel" id="search">
      <div class="search-grid">
        <label class="field suggest">Spécialité ou motif
          <input id="q" name="q" type="search" autocomplete="off" placeholder="Pédiatre, peau, suivi…">
          <div id="suggest" class="suggest-list hidden" role="listbox"></div>
        </label>
        <label class="field">Ville
          <input id="city" name="city" list="cities" placeholder="Toutes les villes">
          <datalist id="cities">${(meta.cities || []).map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
        </label>
        <button class="btn btn-primary" type="submit">${icon('search')} Voir les créneaux</button>
      </div>
      <div class="seg" id="type">
        <button type="button" data-type="IN_PERSON" class="${type === 'IN_PERSON' ? 'on' : ''}">Cabinet</button>
        <button type="button" data-type="VIDEO" class="${type === 'VIDEO' ? 'on' : ''}">Vidéo</button>
      </div>
    </form>
    <div class="chips" id="specs">${(meta.specialties || []).map((s) =>
      `<button type="button" class="chip" data-spec="${esc(s)}">${esc(s)}</button>`).join('')}</div>
    ${recent().length ? `<div class="chips" id="recent">${recent().map((q) =>
      `<button type="button" class="chip" data-recent="${esc(q)}">${esc(q)}</button>`).join('')}
      <button type="button" class="chip" id="clearRecent">Effacer</button></div>` : ''}`;

  let consult = type;
  const go = (extra = {}) => {
    const q = extra.q ?? $('#q', root).value.trim();
    const city = extra.city ?? $('#city', root).value.trim();
    remember(q);
    location.hash = searchUrl({ q, city, specialty: extra.specialty, type: consult });
  };
  $('#search', root).onsubmit = (e) => { e.preventDefault(); go(); };
  $('#type', root).onclick = (e) => {
    const b = e.target.closest('[data-type]');
    if (!b) return;
    consult = b.dataset.type;
    $('#type', root).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  };
  $('#specs', root).onclick = (e) => {
    const b = e.target.closest('[data-spec]');
    if (b) go({ specialty: b.dataset.spec, q: b.dataset.spec });
  };
  const rec = $('#recent', root);
  if (rec) rec.onclick = (e) => {
    if (e.target.id === 'clearRecent') {
      sessionStorage.removeItem('gabdoc_recent');
      home(ctx);
      return;
    }
    const b = e.target.closest('[data-recent]');
    if (b) go({ q: b.dataset.recent });
  };

  let timer;
  $('#q', root).oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = $('#q', root).value.trim();
      const box = $('#suggest', root);
      if (q.length < 2) { box.classList.add('hidden'); return; }
      try {
        const path = (sessionStorage.getItem('gabdoc_token') ? 'search/suggest' : 'search/suggest-public')
          + '?q=' + encodeURIComponent(q) + '&type=' + encodeURIComponent(consult);
        const s = await ctx.get(path);
        const specs = (s.specialties || []).slice(0, 8);
        const cities = (s.cities || []).slice(0, 4);
        if (!specs.length && !cities.length) { box.classList.add('hidden'); return; }
        box.innerHTML = specs.map((sp) => `<button type="button" data-kind="spec" data-val="${esc(sp)}"><strong>${esc(sp)}</strong> · Spécialité</button>`).join('')
          + cities.map((c) => `<button type="button" data-kind="city" data-val="${esc(c)}">${esc(c)} · Ville</button>`).join('');
        box.classList.remove('hidden');
        box.onclick = (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          if (b.dataset.kind === 'city') $('#city', root).value = b.dataset.val;
          else $('#q', root).value = b.dataset.val;
          go(b.dataset.kind === 'spec' ? { specialty: b.dataset.val, q: b.dataset.val } : {});
        };
      } catch { box.classList.add('hidden'); }
    }, 180);
  };
}

async function results(ctx) {
  const { root, params, esc, fmtDate, icon } = ctx;
  const meta = await filters(ctx);
  const type = params.type === 'VIDEO' ? 'VIDEO' : 'IN_PERSON';
  root.innerHTML = `<div class="page-head"><div><h1>Disponibilités</h1><p class="muted" id="count">Recherche…</p></div>
    <a class="btn btn-ghost" href="#/">Modifier</a></div>
    <form class="search-panel" id="filters">
      <div class="search-grid">
        <label class="field">Recherche<input name="q" value="${esc(params.q || '')}"></label>
        <label class="field">Ville<input name="city" list="cities" value="${esc(params.city || '')}">
          <datalist id="cities">${(meta.cities || []).map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
        <label class="field">Spécialité<select name="specialty"><option value="">Toutes</option>
          ${(meta.specialties || []).map((s) => `<option ${params.specialty === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
        </select></label>
      </div>
      <div class="seg"><button type="button" data-type="IN_PERSON" class="${type !== 'VIDEO' ? 'on' : ''}">Cabinet</button>
        <button type="button" data-type="VIDEO" class="${type === 'VIDEO' ? 'on' : ''}">Vidéo</button></div>
      <button class="btn btn-primary" style="margin-top:12px">Actualiser</button>
    </form>
    <div class="stack" id="list"><div class="skel"></div><div class="skel"></div></div>`;

  let consult = type;
  $('#filters .seg', root).onclick = (e) => {
    const b = e.target.closest('[data-type]');
    if (!b) return;
    consult = b.dataset.type;
    $('#filters .seg', root).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  };
  $('#filters', root).onsubmit = (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    location.hash = searchUrl({ q: fd.get('q'), city: fd.get('city'), specialty: fd.get('specialty'), type: consult });
  };

  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.city) qs.set('city', params.city);
  if (params.specialty) qs.set('specialty', params.specialty);
  qs.set('type', type);
  try {
    const list = await ctx.get('practitioners?' + qs.toString());
    $('#count', root).textContent = list.length + ' praticien' + (list.length > 1 ? 's' : '');
    if (!list.length) {
      $('#list', root).innerHTML = '<div class="panel empty"><h2>Aucun résultat</h2><p>Élargissez la ville ou la spécialité.</p><a class="btn btn-primary" href="#/">Nouvelle recherche</a></div>';
      return;
    }
    $('#list', root).innerHTML = list.map((p) => {
      const name = p.user?.fullName || 'Praticien';
      return `<article class="doc-card" data-id="${esc(p.id)}">${avatar(p, name)}
        <div><h2 style="margin:0">${esc(name)}</h2>
        <div class="meta">${esc(p.specialty)} · ${esc(p.city)}</div>
        <p class="meta">${esc(p.address || 'Adresse communiquée à la confirmation')}</p>
        <p><span class="badge">${esc(p.consultationMinutes)} min</span>
        ${p.acceptsVideo ? '<span class="badge visio">Vidéo</span>' : ''}
        ${p.requiresApproval ? '<span class="badge">Validation</span>' : ''}</p>
        <div class="slots" data-slots>Chargement des horaires…</div></div>
        <a class="btn btn-ghost" href="#/praticien/${esc(p.id)}?type=${type}">Fiche ${icon('right')}</a></article>`;
    }).join('');
    list.forEach(async (p) => {
      const box = root.querySelector(`[data-id="${p.id}"] [data-slots]`);
      if (!box) return;
      try {
        const data = await ctx.get('practitioners/' + p.id + '/slots');
        const free = (data.calendar || []).filter((s) => s.status === 'available').slice(0, 4);
        box.innerHTML = free.length
          ? free.map((s) => `<a class="slot" href="#/reserver/${esc(p.id)}?startsAt=${encodeURIComponent(s.startsAt)}&type=${type}">${esc(fmtDate(s.startsAt))}</a>`).join('')
            + `<a class="slot" href="#/praticien/${esc(p.id)}?type=${type}">Plus d’horaires</a>`
          : '<span class="muted">Aucun créneau cette semaine</span>';
      } catch {
        box.innerHTML = '<span class="muted">Horaires indisponibles</span>';
      }
    });
  } catch (e) {
    $('#list', root).innerHTML = `<div class="panel err">${esc(e.message)} <button class="btn btn-ghost" id="retry">Réessayer</button></div>`;
    $('#retry', root).onclick = () => results(ctx);
  }
}

async function profile(ctx, id) {
  const { root, esc, params } = ctx;
  const p = await ctx.get('practitioners/' + id);
  if (!p) throw new Error('Praticien introuvable');
  let type = params.type === 'VIDEO' ? 'VIDEO' : 'IN_PERSON';
  if (type === 'VIDEO' && !p.acceptsVideo) type = 'IN_PERSON';
  if (type === 'IN_PERSON' && !p.acceptsInPerson) type = 'VIDEO';
  const name = p.user?.fullName || 'Praticien';
  const paint = () => {
    root.innerHTML = `${ctx.back('#/resultats', 'Résultats')}
      <section class="panel" style="margin-top:12px">
        <div class="doc-card" style="border:0;padding:0">${avatar(p, name)}
          <div><h1 style="margin:0">${esc(name)}</h1>
          <p class="meta">${esc(p.specialty)} · ${esc(p.city)}</p>
          <p>${esc(p.bio || '')}</p>
          <p class="meta">${esc(p.address || '')}</p>
          <p><span class="badge">${esc(p.consultationMinutes)} min</span> ${p.acceptsVideo ? '<span class="badge visio">Vidéo</span>' : ''}</p></div>
        </div>
        <div class="seg" id="mode">
          <button type="button" data-type="IN_PERSON" class="${type === 'IN_PERSON' ? 'on' : ''}" ${p.acceptsInPerson ? '' : 'disabled'}>Cabinet</button>
          <button type="button" data-type="VIDEO" class="${type === 'VIDEO' ? 'on' : ''}" ${p.acceptsVideo ? '' : 'disabled'}>Vidéo</button>
        </div>
      </section>
      <section class="panel" style="margin-top:12px"><h2>Choisir un horaire</h2><div id="cal"></div></section>`;
    $('#mode', root).onclick = (e) => {
      const b = e.target.closest('[data-type]');
      if (!b || b.disabled) return;
      type = b.dataset.type;
      paint();
    };
    calendar(ctx, $('#cal', root), id, (slot) => {
      const next = `#/reserver/${id}?startsAt=${encodeURIComponent(slot.startsAt)}&type=${type}`;
      if (!sessionStorage.getItem('gabdoc_token')) {
        location.hash = '#/connexion?redirect=' + encodeURIComponent(next);
        return;
      }
      location.hash = next;
    });
  };
  paint();
}

async function book(ctx, id) {
  const { root, params, esc, fmtDay, fmtTime } = ctx;
  if (ctx.isPrac()) {
    root.innerHTML = '<div class="panel">La réservation est réservée à l’espace patient.</div>';
    return;
  }
  const startsAt = params.startsAt;
  const type = params.type === 'VIDEO' ? 'VIDEO' : 'IN_PERSON';
  if (!startsAt) throw new Error('Choisissez un créneau.');
  const [p, proches] = await Promise.all([
    ctx.get('practitioners/' + id),
    ctx.get('beneficiaries').catch(() => []),
  ]);
  const mins = p.consultationMinutes || 20;
  const end = new Date(Date.parse(startsAt) + mins * 60000).toISOString();
  root.innerHTML = `${ctx.back('#/praticien/' + id + '?type=' + type, 'Changer d’horaire')}
    <form class="panel stack" style="margin-top:12px">
      <h1>Confirmer</h1>
      <p><strong>${esc(p.user?.fullName)}</strong> · ${esc(p.specialty)}</p>
      <p>${esc(fmtDay(startsAt))} · ${esc(fmtTime(startsAt))} · ${type === 'VIDEO' ? 'Vidéo' : 'Cabinet'}</p>
      <div class="duration-box"><div class="muted">Durée</div><div class="big">${mins} min</div>
        <div class="muted">Fin prévue à ${esc(fmtTime(end))}</div></div>
      ${proches.length ? `<label class="field">Pour qui ?<select name="beneficiaryId"><option value="">Moi-même</option>
        ${proches.map((b) => `<option value="${esc(b.id)}">${esc(b.fullName)}</option>`).join('')}</select></label>` : ''}
      <label class="field">Motif (facultatif)<input name="reason" maxlength="500" placeholder="Suivi, douleur…"></label>
      ${p.requiresApproval ? '<div class="banner">Le praticien validera cette demande avant confirmation.</div>' : ''}
      <p class="err" role="alert"></p>
      <button class="btn btn-primary btn-block" type="submit">Confirmer le rendez-vous</button>
    </form>`;
  const form = root.querySelector('form');
  form.onsubmit = (e) => {
    e.preventDefault();
    ctx.busy(form.querySelector('button'), async () => {
      const fd = new FormData(form);
      const body = { practitionerId: id, startsAt, type };
      const reason = String(fd.get('reason') || '').trim();
      if (reason) body.consultationReason = reason;
      if (fd.get('beneficiaryId')) body.beneficiaryId = fd.get('beneficiaryId');
      const appt = await ctx.api('POST', '/api/v1/appointments', body);
      ctx.toast(appt.status === 'PENDING' ? 'Demande envoyée' : 'Rendez-vous confirmé');
      location.hash = '#/rdv/' + appt.id;
    }, form.querySelector('.err'));
  };
}

const $ = (sel, root) => root.querySelector(sel);

export async function catalog(ctx, page, id) {
  if (page === 'resultats') return results(ctx);
  if (page === 'praticien') return profile(ctx, id);
  if (page === 'reserver') return book(ctx, id);
  return home(ctx);
}
