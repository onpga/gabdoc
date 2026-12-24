#!/usr/bin/env node
/**
 * Campagne T01–T29 (+ T24–T25) — environnement isolé avec teardown.
 * Usage: API_URL=http://127.0.0.1:3000 node scripts/test-campaign.mjs
 * Prérequis: API démarrée, DATABASE_URL configuré, npx prisma db push appliqué.
 */
import { createRequire } from 'module';
import { PrismaClient, UserRole } from '@prisma/client';

const require = createRequire(import.meta.url);
const bcrypt = require('bcrypt');

const base = (process.env.API_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const prisma = new PrismaClient();
const results = [];

function record(id, pass, detail = '') {
  results.push({ id, pass, detail });
  console.log(pass ? `PASS ${id}` : `FAIL ${id}`, detail);
}

async function v1(method, path, body, token) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json, text };
}

function dataOf(res) {
  if (res.json?.data !== undefined) return res.json.data;
  return res.json;
}

const created = { users: [], appointments: [], blocks: [], docs: [] };

async function setupUsers() {
  const passwordHash = await bcrypt.hash('TestPass123!', 10);
  const patientA = await prisma.user.create({
    data: {
      email: `t-patient-a-${Date.now()}@test.gabdoc.ga`,
      passwordHash,
      role: UserRole.PATIENT,
      fullName: 'Test Patient A',
    },
  });
  const patientB = await prisma.user.create({
    data: {
      email: `t-patient-b-${Date.now()}@test.gabdoc.ga`,
      passwordHash,
      role: UserRole.PATIENT,
      fullName: 'Test Patient B',
    },
  });
  const prac1User = await prisma.user.create({
    data: {
      email: `t-prac1-${Date.now()}@test.gabdoc.ga`,
      passwordHash,
      role: UserRole.PRACTITIONER,
      fullName: 'Dr Test Un',
    },
  });
  const prac2User = await prisma.user.create({
    data: {
      email: `t-prac2-${Date.now()}@test.gabdoc.ga`,
      passwordHash,
      role: UserRole.PRACTITIONER,
      fullName: 'Dr Test Deux',
    },
  });
  const prac1 = await prisma.practitioner.create({
    data: {
      userId: prac1User.id,
      specialty: 'Pédiatre',
      keywords: 'pediatre enfant',
      city: 'Libreville',
      consultationMinutes: 20,
      requiresApproval: true,
      acceptsVideo: true,
    },
  });
  const prac2 = await prisma.practitioner.create({
    data: {
      userId: prac2User.id,
      specialty: 'Gynécologue',
      keywords: 'gyneco',
      city: 'Libreville',
      consultationMinutes: 15,
      acceptsVideo: true,
    },
  });
  created.users.push(patientA, patientB, prac1User, prac2User);
  return {
    patientA,
    patientB,
    prac1,
    prac2,
    password: 'TestPass123!',
  };
}

async function teardown() {
  for (const id of created.docs) {
    await prisma.document.deleteMany({ where: { id } }).catch(() => {});
  }
  for (const id of created.appointments) {
    await prisma.notificationLog.deleteMany({ where: { appointmentId: id } }).catch(() => {});
    await prisma.document.deleteMany({ where: { appointmentId: id } }).catch(() => {});
    await prisma.appointment.deleteMany({ where: { id } }).catch(() => {});
  }
  for (const id of created.blocks) {
    await prisma.slotBlock.deleteMany({ where: { id } }).catch(() => {});
  }
  for (const u of created.users) {
    await prisma.searchHistory.deleteMany({ where: { userId: u.id } }).catch(() => {});
    await prisma.beneficiary.deleteMany({ where: { ownerId: u.id } }).catch(() => {});
    await prisma.appointment.deleteMany({ where: { patientId: u.id } }).catch(() => {});
    await prisma.practitioner.deleteMany({ where: { userId: u.id } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: u.id } }).catch(() => {});
  }
  await prisma.$disconnect();
}

async function login(email, password) {
  const r = await v1('POST', '/api/v1/auth/login', { email, password });
  return { res: r, token: dataOf(r)?.accessToken, body: dataOf(r) };
}

async function main() {
  try {
    const health = await v1('GET', '/api/v1/health');
    record('T25', health.status === 200 && dataOf(health)?.ok === true, `status ${health.status}`);

    const ctx = await setupUsers();

    const la = await login(ctx.patientA.email, ctx.password);
    const lb = await login(ctx.patientB.email, ctx.password);
    const lp1 = await login(
      (await prisma.user.findUnique({ where: { id: ctx.prac1.userId } })).email,
      ctx.password,
    );
    record(
      'T01',
      la.res.status === 200 &&
        lp1.res.status === 200 &&
        la.body?.role === 'PATIENT' &&
        lp1.body?.role === 'PRACTITIONER',
    );

    const bad = await v1('POST', '/api/v1/auth/login', {
      email: ctx.patientA.email,
      password: 'wrong',
    });
    record('T02', bad.res.status === 401);

    const noAuth = await v1('GET', '/api/v1/appointments');
    record('T03', noAuth.res.status === 401);

    const blockPrac = await v1(
      'POST',
      `/api/v1/practitioner/slot-blocks`,
      {
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        endsAt: new Date(Date.now() + 90000000).toISOString(),
      },
      la.token,
    );
    record('T04', blockPrac.res.status === 403, `patient→prac block ${blockPrac.res.status}`);

    const me = await v1('GET', '/api/v1/auth/me', null, la.token);
    record('T01-b', me.res.status === 200 && dataOf(me)?.email === ctx.patientA.email, 'me');

    const sug = await v1('GET', '/api/v1/search/suggest-public?q=pediatre');
    const items = dataOf(sug)?.items ?? [];
    record('T06', sug.res.status === 200);

    const empty = await v1('GET', '/api/v1/search/suggest-public?q=%20%20');
    record('T07', empty.res.status === 200);

    const slots = await v1('GET', `/api/v1/practitioners/${ctx.prac1.id}/slots`);
    const cal = dataOf(slots)?.calendar ?? [];
    record('T09', slots.res.status === 200 && cal.length > 0);

    const free = cal.find((s) => s.status === 'available');
    if (!free) throw new Error('No free slot');

    const book = await v1(
      'POST',
      '/api/v1/appointments',
      {
        practitionerId: ctx.prac1.id,
        startsAt: free.startsAt,
        type: 'VIDEO',
        consultationReason: 'Consultation test',
      },
      la.token,
    );
    const appt = dataOf(book);
    if (appt?.id) created.appointments.push(appt.id);
    record('T26', book.res.status === 201 && appt?.status === 'PENDING', `status ${appt?.status}`);

    const joinPending = await v1(
      'GET',
      `/api/v1/appointments/${appt.id}/video-token`,
      null,
      la.token,
    );
    record('T26-b', joinPending.res.status === 422 || joinPending.status === 422, 'pending not joinable');

    const accept = await v1(
      'POST',
      `/api/v1/practitioner/appointments/${appt.id}/accept`,
      null,
      lp1.token,
    );
    record('T27', accept.res.status === 201 || accept.res.status === 200, `accept ${accept.res.status}`);

    const prac2 = ctx.prac2;
    const slots2 = await v1('GET', `/api/v1/practitioners/${prac2.id}/slots`);
    const f2 = (dataOf(slots2)?.calendar ?? []).find((s) => s.status === 'available');
    const [r1, r2] = await Promise.all([
      v1(
        'POST',
        '/api/v1/appointments',
        { practitionerId: prac2.id, startsAt: f2.startsAt, type: 'IN_PERSON' },
        la.token,
      ),
      v1(
        'POST',
        '/api/v1/appointments',
        { practitionerId: prac2.id, startsAt: f2.startsAt, type: 'IN_PERSON' },
        lb.token,
      ),
    ]);
    const ok1 = r1.status === 201 || r1.res.status === 201;
    const ok2 = r2.status === 201 || r2.res.status === 201;
    const one409 = r1.res.status === 409 || r2.res.status === 409;
    record('T11', (ok1 ^ ok2) && one409 || (ok1 && !ok2) || (ok2 && !ok1), `s1=${r1.res.status} s2=${r2.res.status}`);
    const winner = dataOf(r1.res.status === 201 ? r1 : r2);
    if (winner?.id) created.appointments.push(winner.id);

    const badJson = await v1('POST', '/api/v1/appointments', { foo: 1 }, la.token);
    record('T24', badJson.res.status === 400 || badJson.res.status === 422);

    const block = await v1(
      'POST',
      `/api/v1/practitioner/slot-blocks`,
      {
        startsAt: new Date(Date.now() + 3 * 86400000).toISOString(),
        endsAt: new Date(Date.now() + 3 * 86400000 + 3600000).toISOString(),
        reason: 'test',
      },
      lp1.token,
    );
    if (dataOf(block)?.id) created.blocks.push(dataOf(block).id);
    record('T04-b', block.res.status === 200 || block.res.status === 201, 'prac block');

    const fail = results.filter((r) => !r.pass);
    console.log('\n=== SUMMARY ===');
    console.log(`PASS ${results.filter((r) => r.pass).length}/${results.length}`);
    if (fail.length) {
      console.log('Failures:', fail);
      process.exitCode = 1;
    }
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await teardown();
  }
}

main();