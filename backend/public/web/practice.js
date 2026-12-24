const APPOINTMENTS = '/api/v1/appointments';
const PRACTICE = '/api/v1/practitioner';
const BLOCKS = `${PRACTICE}/slot-blocks`;
const DAY = 86400000;
const HOUR = 3600000;
const zone = 'Heure du Gabon (UTC+1)';

// Dates civiles de Libreville : ne jamais passer par le fuseau du navigateur.
const midnight = day => Date.parse(`${day}T00:00:00+01:00`);
const shift = (day, n) => new Date(midnight(day) + HOUR + n * DAY).toISOString().slice(0, 10);
const validDay = day => /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(midnight(day)) && shift(day, 0) === day;
const shortDate = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Africa/Libreville', day: 'numeric', month: 'short', year: 'numeric',
});
const weekdays = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'];
const byStart = (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt);
const overlaps = (item, start, end) => Date.parse(item.startsAt) < end && Date.parse(item.endsAt) > start;
const pending = a => a.status === 'PENDING' && Date.parse(a.startsAt) > Date.now();
const upcoming = a => a.status === 'CONFIRMED' && !a.visioEndedAt &&
  (a.joinable || Date.parse(a.visioExtendedUntil || a.endsAt) > Date.now());
const patient = a => a.displayName || a.patient?.fullName || 'Patient';
const agendaUrl = (day, mode) => `#/agenda?date=${day}&vue=${mode}`;
const errorMessage = e => e instanceof TypeError || !e.message
  ? 'Connexion impossible. Vérifiez votre réseau et réessayez.' : e.message;

function period(day) {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const monday = shift(day, -((weekday + 6) % 7));
  return weekdays.map((_, i) => shift(monday, i));
}

function dashboard(list, ctx) {
  const { apptCard, icon, fmtDay, dayKey } = ctx;
  const today = dayKey(new Date());
  const next = list.filter(upcoming);
  const count = next.filter(a => dayKey(a.startsAt) === today).length;
  const requests = list.filter(pending).length;
  const action = (target, symbol, text) => `<a href="#/${target}" class="pr-action">
    ${icon(symbol)}<span>${text}</span>${icon('arrow')}</a>`;
  return `<header class="page-head"><div><h1>Tableau de bord</h1>
    <p class="muted pr-date">${fmtDay(new Date())} · ${zone}</p></div></header>
    <div class="pr-columns">
      <section class="stack pr-next">
        <div><h2>Prochains patients</h2>
        ${next.length ? `<p class="muted">${count ? `${count} rendez-vous aujourd’hui, en cours ou à venir` : 'Aucun rendez-vous restant aujourd’hui'}</p>` : ''}</div>
        ${next.length ? next.slice(0, 5).map(a => apptCard(a)).join('') :
          '<div class="panel empty">Aucun rendez-vous confirmé à venir.</div>'}
        <a class="pr-link" href="${next.length ? `#/agenda?date=${dayKey(next[0].startsAt)}` : '#/agenda'}">Voir l’agenda ${icon('arrow')}</a>
      </section>
      <aside class="panel pr-actions">
        <h2>Mon cabinet</h2>
        ${action('a-valider', 'check', `Demandes à valider <strong>${requests}</strong>`)}
        ${action('blocages', 'clock', 'Gérer les indisponibilités')}
        ${action('agenda?vue=historique', 'calendar', 'Historique des rendez-vous')}
      </aside>
    </div>`;
}

// Un blocage peut couvrir plusieurs jours. Afficher uniquement la partie du jour visible.
function dayEvents(day, list, blocks, fmtTime) {
  const start = midnight(day);
  const end = start + DAY;
  const events = [];
  function add(item, block) {
    if (!overlaps(item, start, end)) return;
    const from = Math.max(start, Date.parse(item.startsAt));
    const to = Math.min(end, Date.parse(item.endsAt));
    const allDay = from === start && to === end;
    const time = allDay ? 'Toute la journée' :
      `${fmtTime(from)} – ${to === end ? '24:00' : fmtTime(to)}`;
    events.push({ item, block, time, hour: allDay ? -1 : Math.floor((from - start) / HOUR), from, to });
  }
  list.forEach(a => {
    if (['CONFIRMED', 'COMPLETED', 'PENDING'].includes(a.status)) add(a, false);
  });
  blocks.forEach(b => add(b, true));
  return events.sort((a, b) => a.from - b.from);
}

function weekGrid(days, events, today, ctx) {
  const { esc, icon, consultLabel, statusInfo } = ctx;
  const all = events.flat();
  const first = Math.min(9, ...all.filter(e => e.hour >= 0).map(e => e.hour));
  const last = Math.max(16, ...all.map(e => e.hour));
  function eventLink({ item, block, time }) {
    const name = block ? item.reason || 'Indisponible' : patient(item);
    const state = block ? 'Bloqué' : statusInfo(item.status)[0];
    const mode = block ? '' : consultLabel(item.type);
    const href = block ? '#/blocages' : `#/rdv/${encodeURIComponent(item.id)}`;
    const style = block ? 'pr-block' : item.status === 'PENDING' ? 'pr-wait' : '';
    return `<a class="pr-event ${style}" href="${href}" title="${esc(`${time} · ${name} · ${state} ${mode}`)}">
      <span>${time}</span><strong>${esc(name)}</strong>
      <span>${block || item.status === 'PENDING' ? esc(state) : esc(mode)}</span></a>`;
  }
  const rows = [];
  if (all.some(e => e.hour === -1)) {
    const cells = events.map(items => `<td>${items.filter(e => e.hour === -1).map(eventLink).join('')}</td>`);
    rows.push(`<tr><th scope="row">Jour</th>${cells.join('')}</tr>`);
  }
  for (let hour = first; hour <= last; hour++) {
    const cells = events.map((items, i) => {
      const at = midnight(days[i]) + hour * HOUR;
      const covered = items.some(e => e.block && e.from < at && e.to >= at + HOUR);
      return `<td class="${days[i] === today ? 'pr-today' : ''} ${covered ? 'pr-covered' : ''}">
        ${covered ? '<span class="pr-continuation" role="img" aria-label="Indisponible"></span>' : ''}
        ${items.filter(e => e.hour === hour).map(eventLink).join('')}</td>`;
    });
    rows.push(`<tr><th scope="row">${String(hour).padStart(2, '0')}:00</th>${cells.join('')}</tr>`);
  }
  return `<div class="pr-scroll" tabindex="0" role="region" aria-label="Agenda de la semaine">
    <table class="pr-week"><thead><tr><th scope="col">${icon('clock')}</th>
      ${days.map((d, i) => `<th scope="col"><a class="pr-day" href="${agendaUrl(d, 'jour')}"
        ${d === today ? 'aria-current="date"' : ''}>${weekdays[i]} <strong>${Number(d.slice(-2))}</strong></a></th>`).join('')}
    </tr></thead><tbody>${rows.join('')}</tbody></table></div>
    ${!all.length ? '<p class="pr-note muted">Aucun rendez-vous ni blocage cette semaine. Sélectionnez un jour pour voir les créneaux disponibles.</p>' : ''}`;
}

function dayView(day, days, events, today, ctx) {
  const { esc, apptCard, icon } = ctx;
  return `<nav class="pr-strip" aria-label="Jours de la semaine">
    ${days.map((d, i) => `<a class="pr-day ${d === day ? 'pr-selected' : ''}" href="${agendaUrl(d, 'jour')}"
      ${d === day ? 'aria-current="page"' : ''} ${d === today ? 'data-today' : ''}>${weekdays[i]}<strong>${Number(d.slice(-2))}</strong></a>`).join('')}
    </nav>
    <div class="pr-columns">
      <section class="stack"><h2>Programme du jour</h2>
        ${events.length ? events.map(({ item, block, time }) => block
          ? `<a class="panel pr-block pr-block-row" href="#/blocages"><span><strong>${time} · Indisponible</strong>
              ${item.reason ? `<br>${esc(item.reason)}` : ''}</span>${icon('arrow')}</a>`
          : apptCard(item)).join('') : '<div class="panel empty">Aucun rendez-vous ni blocage ce jour.</div>'}
      </section>
      ${day >= today ? '<aside class="panel pr-free"><h2>Créneaux disponibles</h2><div data-slots aria-live="polite"></div></aside>' : ''}
    </div>`;
}

async function loadSlots(container, day, ctx) {
  const { api, esc, fmtTime } = ctx;
  container.innerHTML = '<div class="pr-loading" role="status" aria-label="Chargement des créneaux"></div>';
  try {
    const me = await api('GET', `${PRACTICE}/me`);
    const from = new Date(midnight(day)).toISOString();
    const data = await api('GET', `/api/v1/practitioners/${encodeURIComponent(me.id)}/slots?from=${encodeURIComponent(from)}`);
    const slots = data.calendar.filter(s => s.status === 'available' && overlaps(s, midnight(day), midnight(day) + DAY));
    container.innerHTML = slots.length
      ? `<p class="muted">${Number(data.consultationMinutes)} min · Choisissez un créneau pour le bloquer.</p>
        <div class="pr-slots">${slots.map(s => {
          const time = fmtTime(s.startsAt);
          return `<a href="#/blocages?debut=${day}T${time}&amp;fin=${day}T${fmtTime(s.endsAt)}" aria-label="Bloquer à ${time}">${time}</a>`;
        }).join('')}</div>`
      : '<p class="muted">Aucun créneau disponible.</p>';
  } catch (e) {
    container.innerHTML = `<p class="err" role="alert">${esc(errorMessage(e))}</p><button class="btn btn-ghost">Réessayer</button>`;
    container.querySelector('button').onclick = () => loadSlots(container, day, ctx);
  }
}

function agenda(list, blocks, day, mode, ctx) {
  const { dayKey, fmtDay, fmtTime, icon } = ctx;
  const days = period(day);
  const today = dayKey(new Date());
  const week = mode === 'semaine';
  const step = week ? 7 : 1;
  const title = week ? `${shortDate.format(midnight(days[0]))} – ${shortDate.format(midnight(days[6]))}`
    : `${fmtDay(midnight(day))} ${day.slice(0, 4)}`;
  const arrow = (direction, symbol, label) => `<a class="btn btn-ghost pr-arrow" aria-label="${label}"
    href="${agendaUrl(shift(day, direction * step), mode)}">${icon(symbol)}</a>`;
  return `<header class="page-head"><div><h1>Agenda</h1><p class="muted">${zone}</p></div>
      <a href="#/blocages" class="btn btn-primary">${icon('plus')} Bloquer une plage</a></header>
    <nav class="pr-modes" aria-label="Affichage de l’agenda">
      ${['semaine', 'jour', 'historique'].map(m => `<a href="${agendaUrl(day, m)}"
        ${m === mode ? 'aria-current="page"' : ''}>${m}</a>`).join('')}
    </nav>
    ${mode === 'historique' ? '<section class="stack" data-history><h2>Historique des rendez-vous</h2></section>' :
      `<div class="pr-tools"><div class="pr-period">
        ${arrow(-1, 'left', week ? 'Semaine précédente' : 'Jour précédent')}
        <h2 class="pr-date">${title}</h2>
        ${arrow(1, 'right', week ? 'Semaine suivante' : 'Jour suivant')}
      </div><div class="row-actions">
        <a class="btn btn-ghost" href="${agendaUrl(today, mode)}">Aujourd’hui</a>
        <input type="date" value="${day}" aria-label="Aller à la date" data-day>
      </div></div>
      ${week ? weekGrid(days, days.map(d => dayEvents(d, list, blocks, fmtTime)), today, ctx)
        : dayView(day, days, dayEvents(day, list, blocks, fmtTime), today, ctx)}`}`;
}

function historyList(list, ctx) {
  const history = list.filter(a => !upcoming(a) && !pending(a)).reverse();
  const container = ctx.root.querySelector('[data-history]');
  if (!history.length) {
    container.insertAdjacentHTML('beforeend', '<div class="panel empty">Aucun rendez-vous dans l’historique.</div>');
    return;
  }
  function showMore() {
    container.querySelector('button[data-more]')?.remove();
    container.insertAdjacentHTML('beforeend', history.splice(0, 15).map(a => ctx.apptCard(a)).join(''));
    if (history.length) {
      container.insertAdjacentHTML('beforeend', '<button class="btn btn-ghost" data-more>Voir plus</button>');
      container.querySelector('[data-more]').onclick = showMore;
    }
  }
  showMore();
}

function requestsView(list, ctx) {
  const { esc, fmtDate, consultLabel, icon } = ctx;
  return `<header class="page-head"><div><h1>Demandes à valider</h1><p class="muted">${zone}</p></div>
    <a class="btn btn-ghost" href="#/agenda">${icon('calendar')} Agenda</a></header>
    <div class="stack">${list.length ? list.map((a, i) => `
      <article class="panel pr-request">
        <div><h2><a href="#/rdv/${encodeURIComponent(a.id)}">${esc(patient(a))} ${icon('arrow')}</a></h2>
          <p>${fmtDate(a.startsAt)} · ${esc(consultLabel(a.type))}</p>
          ${a.consultationReason ? `<p class="muted">${esc(a.consultationReason)}</p>` : ''}</div>
        <div class="row-actions"><button class="btn btn-primary" data-accept="${i}">${icon('check')} Accepter</button>
          <button class="btn btn-danger" data-reject="${i}">${icon('close')} Refuser</button></div>
        <div class="err" role="alert"></div>
      </article>`).join('') :
      '<div class="panel empty"><h2>Aucune demande en attente</h2><a class="pr-link" href="#/agenda?vue=historique">Voir l’historique</a></div>'}</div>`;
}

function blockRange(b, ctx) {
  return `${ctx.fmtDate(b.startsAt)} – ${ctx.dayKey(b.startsAt) === ctx.dayKey(b.endsAt)
    ? ctx.fmtTime(b.endsAt) : ctx.fmtDate(b.endsAt)}`;
}

function blocksView(active, ctx) {
  const { icon, esc } = ctx;
  return `<header class="page-head"><div><h1>Indisponibilités</h1><p class="muted">${zone}</p></div>
    <a class="btn btn-ghost" href="#/agenda">${icon('calendar')} Agenda</a></header>
    <div class="pr-columns pr-block-layout">
      <form class="panel stack pr-form" novalidate>
        <h2>Bloquer une plage</h2>
        <div class="field"><label for="pr-start">Début</label><input type="datetime-local" required id="pr-start" name="start"></div>
        <div class="field"><label for="pr-end">Fin</label><input type="datetime-local" required id="pr-end" name="end"></div>
        <div class="field"><label for="pr-reason">Motif (facultatif)</label><input id="pr-reason" name="reason" placeholder="Congé, formation…" maxlength="200"></div>
        <div class="err" role="alert"></div>
        <button class="btn btn-primary" type="submit">${icon('plus')} Bloquer la plage</button>
      </form>
      <section class="stack"><h2>En cours et à venir</h2>
        ${active.length ? active.map((b, i) => `<article class="panel pr-request">
          <div><strong>${blockRange(b, ctx)}</strong>${b.reason ? `<p class="muted">${esc(b.reason)}</p>` : ''}</div>
          <button class="btn btn-ghost" data-remove="${i}">${icon('close')} Retirer</button>
          <div class="err" role="alert"></div></article>`).join('') :
          '<div class="panel empty">Aucune indisponibilité prévue.</div>'}
      </section>
    </div>`;
}

async function createBlock(form, ctx) {
  const { start, end, reason } = form.elements;
  const from = Date.parse(`${start.value}+01:00`);
  const to = Date.parse(`${end.value}+01:00`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) throw new Error('Renseignez les dates et heures de début et de fin.');
  if (to <= from) throw new Error('La fin doit être postérieure au début.');
  if (from <= Date.now()) throw new Error('Choisissez une heure de début dans le futur.');
  // Le POST ne vérifie pas les conflits : relire les plages au moment de la saisie.
  const [blocks, list] = await Promise.all([ctx.api('GET', BLOCKS), ctx.api('GET', APPOINTMENTS)]);
  if (blocks.some(b => overlaps(b, from, to))) throw new Error('Cette plage chevauche une autre indisponibilité.');
  if (list.some(a => ['PENDING', 'CONFIRMED'].includes(a.status) && overlaps(a, from, to))) {
    throw new Error('Un rendez-vous confirmé ou en attente occupe déjà cette plage. Vérifiez votre agenda.');
  }
  await ctx.api('POST', BLOCKS, {
    startsAt: new Date(from).toISOString(), endsAt: new Date(to).toISOString(),
    reason: reason.value.trim() || undefined,
  });
}

function bindActions(list, blocks, ctx, reload) {
  const { root, api, toast, confirmModal, fmtDate } = ctx;
  let busy = false;
  async function save(control, message, task, question) {
    if (busy) return;
    busy = true;
    const error = control.closest('form,article').querySelector('.err');
    error.textContent = '';
    const controls = root.querySelectorAll('button,input');
    try {
      if (question && !await confirmModal(...question)) return;
      if (!root.isConnected) return;
      controls.forEach(el => { el.disabled = true; });
      await task();
      if (!root.isConnected) return;
      toast(message);
      await reload();
    } catch (e) {
      error.textContent = errorMessage(e);
      error.insertAdjacentHTML('beforeend', ' <button class="pr-link" type="button">Actualiser</button>');
      error.querySelector('button').onclick = reload;
    } finally {
      controls.forEach(el => { el.disabled = false; });
      busy = false;
    }
  }
  root.querySelectorAll('[data-accept],[data-reject]').forEach(button => {
    const accept = button.hasAttribute('data-accept');
    const a = list[button.dataset.accept ?? button.dataset.reject];
    const verb = accept ? 'Accepter' : 'Refuser';
    button.onclick = () => save(button, accept ? 'Rendez-vous accepté' : 'Demande refusée', async () => {
      if (!pending(a)) throw new Error('L’heure de ce rendez-vous est passée.');
      await api('POST', `${PRACTICE}/appointments/${encodeURIComponent(a.id)}/${accept ? 'accept' : 'reject'}`);
    }, [`${verb} la demande ?`, `${patient(a)} · ${fmtDate(a.startsAt)}. ${accept ? 'Le rendez-vous sera confirmé.' : 'Le créneau sera libéré.'}`, verb]);
  });
  root.querySelectorAll('[data-remove]').forEach(button => {
    const b = blocks[button.dataset.remove];
    button.onclick = () => save(button, 'Indisponibilité retirée',
      () => api('DELETE', `${BLOCKS}/${encodeURIComponent(b.id)}`),
      ['Retirer cette indisponibilité ?', blockRange(b, ctx), 'Retirer']);
  });
  const form = root.querySelector('.pr-form');
  if (!form) return;
  form.elements.start.value = ctx.params.debut || '';
  form.elements.end.value = ctx.params.fin || '';
  form.onsubmit = event => {
    event.preventDefault();
    return save(form, 'Plage bloquée', async () => {
      await createBlock(form, ctx);
      ctx.params = {};
    });
  };
}

export async function practice(page, ctx) {
  const params = ctx.params instanceof URLSearchParams ? Object.fromEntries(ctx.params) : ctx.params || {};
  ctx = { ...ctx, params };
  const { root, api, dayKey, esc } = ctx;
  const day = validDay(params.date) ? params.date : dayKey(new Date());
  const mode = ['jour', 'semaine', 'historique'].includes(params.vue) ? params.vue :
    (window.matchMedia('(max-width: 760px)').matches ? 'jour' : 'semaine');
  async function load() {
    root.innerHTML = '<div class="pr-loading" role="status" aria-label="Chargement en cours"></div>';
    try {
      const needBlocks = page === 'blocages' || (page === 'agenda' && mode !== 'historique');
      const [appointments, ranges] = await Promise.all([
        page === 'blocages' ? [] : api('GET', page === 'a-valider' ? `${PRACTICE}/appointments/pending` : APPOINTMENTS),
        needBlocks ? api('GET', BLOCKS) : [],
      ]);
      const list = (page === 'a-valider' ? appointments.filter(pending) : appointments).sort(byStart);
      const blocks = (page === 'blocages' ? ranges.filter(b => Date.parse(b.endsAt) > Date.now()) : ranges).sort(byStart);
      let content;
      if (page === 'espace') content = dashboard(list, ctx);
      if (page === 'agenda') content = agenda(list, blocks, day, mode, ctx);
      if (page === 'a-valider') content = requestsView(list, ctx);
      if (page === 'blocages') content = blocksView(blocks, ctx);
      root.innerHTML = `<div class="pr-view">${content}</div>`;
      if (page === 'a-valider' || page === 'blocages') {
        bindActions(list, blocks, ctx, load);
      }
      if (page === 'agenda') {
        if (mode === 'historique') return historyList(list, ctx);
        root.querySelector('[data-day]').onchange = e => {
          if (validDay(e.target.value)) location.hash = agendaUrl(e.target.value, mode);
        };
        const slots = root.querySelector('[data-slots]');
        if (slots) await loadSlots(slots, day, ctx);
      }
    } catch (e) {
      root.innerHTML = `<div class="panel empty"><p class="err" role="alert">${esc(errorMessage(e))}</p>
        <button class="btn btn-ghost">Réessayer</button></div>`;
      root.querySelector('button').onclick = load;
    }
  }
  await load();
}
