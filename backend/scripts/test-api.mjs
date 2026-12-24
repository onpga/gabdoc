#!/usr/bin/env node
/** Smoke test GabDoc API (prod ou local). Usage: node scripts/test-api.mjs [baseUrl] */
const base = (process.argv[2] ?? 'https://gabdoc-api-production.up.railway.app').replace(/\/$/, '');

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
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 200)}`);
  return data;
}

async function main() {
  console.log('Base:', base);
  const health = await req('GET', '/health');
  console.log('✓ health', health);

  const filters = await req('GET', '/practitioners/meta/filters');
  console.log('✓ filters', filters.cities?.length, 'villes,', filters.specialties?.length, 'spécialités');

  const practitioners = await req('GET', '/practitioners?city=Libreville');
  console.log('✓ practitioners', practitioners.length, 'items (Libreville)');
  if (!practitioners.length) {
    console.warn('⚠ Aucun praticien — lancer le seed sur Railway.');
    return;
  }

  const p = practitioners[0];
  const detail = await req('GET', `/practitioners/${p.id}`);
  console.log('✓ practitioner detail', detail.user?.fullName ?? detail.user);

  const slots = await req('GET', `/practitioners/${p.id}/slots`);
  console.log('✓ slots', slots.slots?.length ?? 0, 'créneaux');

  const login = await req('POST', '/auth/login', {
    email: 'patient.demo@gabdoc.ga',
    password: 'Demo1234!',
  });
  console.log('✓ login', login.fullName);
  const token = login.accessToken;

  const appts = await req('GET', '/appointments', null, token);
  console.log('✓ appointments', appts.length);

  if (slots.slots?.length) {
    const videoP = practitioners.find((x) => x.acceptsVideo) ?? p;
    const s = await req('GET', `/practitioners/${videoP.id}/slots`);
    if (s.slots?.length) {
      const created = await req(
        'POST',
        '/appointments',
        {
          practitionerId: videoP.id,
          startsAt: s.slots[0],
          type: 'VIDEO',
        },
        token,
      );
      console.log('✓ create appointment', created.id, created.status);

      try {
        await req('GET', `/appointments/${created.id}/video-token`, null, token);
        console.log('✓ video-token (fenêtre ouverte ou message métier attendu)');
      } catch (e) {
        console.log('○ video-token:', e.message.split('\n')[0]);
      }
    }
  }

  console.log('\nTous les tests principaux OK pour l’app mobile.');
}

main().catch((e) => {
  console.error('FAIL', e.message);
  process.exit(1);
});