#!/usr/bin/env node
/**
 * Vérifie login patient + praticien et tokens LiveKit si fenêtre ouverte.
 * Usage: node scripts/test-visio.mjs [baseUrl]
 */
const base = (process.argv[2] ?? 'https://gabdoc-api-production.up.railway.app').replace(/\/$/, '');
const PASS = 'Demo1234!';

async function req(method, path, body, token) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 300)}`);
  return data;
}

const JOIN_EARLY_MS = 5 * 60 * 1000;
const GRACE_MS = 2 * 60 * 1000;

function visioOpen(startsAt, endsAt) {
  const t = Date.now();
  const start = new Date(startsAt).getTime() - JOIN_EARLY_MS;
  const end = new Date(endsAt).getTime() + GRACE_MS;
  return t >= start && t <= end;
}

async function main() {
  console.log('Base:', base);

  const patientLogin = await req('POST', '/auth/login', {
    email: 'patient.demo@gabdoc.ga',
    password: PASS,
  });
  const proLogin = await req('POST', '/auth/login', {
    email: 'dr.mba@gabdoc.ga',
    password: PASS,
  });
  console.log('✓ login patient', patientLogin.fullName);
  console.log('✓ login praticien', proLogin.fullName, proLogin.role);

  const patAppts = await req('GET', '/appointments', null, patientLogin.accessToken);
  const proAppts = await req('GET', '/appointments', null, proLogin.accessToken);
  const video = patAppts.filter((a) => a.type === 'VIDEO' && a.status === 'CONFIRMED');
  console.log('✓ RDV vidéo patient', video.length);

  if (!video.length) {
    console.warn('⚠ Pas de RDV vidéo — lancer visio-now sur Railway.');
    return;
  }

  const appt = video[0];
  const open = visioOpen(appt.startsAt, appt.endsAt);
  console.log('RDV', appt.id, 'fenêtre ouverte:', open);

  for (const [label, tok] of [
    ['patient', patientLogin.accessToken],
    ['praticien', proLogin.accessToken],
  ]) {
    try {
      const vt = await req('GET', `/appointments/${appt.id}/video-token`, null, tok);
      if (!vt.url || !vt.token) throw new Error('token/url manquant');
      console.log(`✓ video-token ${label}`, vt.roomName, vt.url.slice(0, 40) + '…');
    } catch (e) {
      if (open) {
        console.error(`✗ video-token ${label} (fenêtre ouverte!)`, e.message);
        process.exit(1);
      }
      console.log(`○ video-token ${label}:`, e.message.split(':').pop().trim());
    }
  }

  console.log('\nVisio OK si les deux tokens ci-dessus sont ✓ (fenêtre ouverte).');
  console.log('Web praticien:', base + '/pro');
}

main().catch((e) => {
  console.error('FAIL', e.message);
  process.exit(1);
});