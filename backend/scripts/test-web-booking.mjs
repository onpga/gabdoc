// node --test backend/scripts/test-web-booking.mjs
// Services réels, sans client Prisma, réseau, fichier téléversé ni base de données.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
require('ts-node').register({
  project: fileURLToPath(new URL('../tsconfig.json', import.meta.url)),
  transpileOnly: true,
});
const { Prisma } = require('@prisma/client');
const { AppointmentsService } = require('../src/appointments/appointments.service.ts');
const { DocumentsService } = require('../src/documents/documents.service.ts');
const { PractitionerWorkflowService } = require('../src/practitioners/practitioner-workflow.service.ts');
const { SlotsService } = require('../src/practitioners/slots.service.ts');

const patient = { userId: 'patient-a', role: 'PATIENT' };
const other = { userId: 'patient-b', role: 'PATIENT' };
const doctor = { userId: 'doctor', role: 'PRACTITIONER' };
const opening = new Date(Date.now() + 2 * 86_400_000);
opening.setUTCHours(8, 0, 0, 0); // 09:00 à Libreville
const at = (minutes) => new Date(opening.getTime() + minutes * 60_000).toISOString();
const request = (minutes, options) => ({
  practitionerId: 'practice', startsAt: at(minutes), type: 'VIDEO', ...options,
});
const fails = (operation, status, code) => assert.rejects(operation, (error) =>
  error.getStatus?.() === status && (!code || error.getResponse().code === code),
);

function matches(row, where) {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'OR') return value.some((part) => matches(row, part));
    if (value === null || typeof value !== 'object') return row[key] === value;
    if ('not' in value) return row[key] !== value.not;
    if ('in' in value) return value.in.includes(row[key]);
    if (key === 'appointment') return row[key] && matches(row[key], value);
    return (!value.lt || row[key] < value.lt) && (!value.gt || row[key] > value.gt)
      && (!value.gte || row[key] >= value.gte);
  });
}

function fixture(options = {}) {
  const practitioner = {
    id: 'practice', userId: doctor.userId, user: { fullName: 'Dr Test' },
    consultationMinutes: 20, requiresApproval: false, acceptsVideo: true,
    acceptsInPerson: true, ...options,
  };
  const beneficiaries = [
    { id: 'mine', ownerId: patient.userId, fullName: 'Mon proche' },
    { id: 'theirs', ownerId: other.userId, fullName: 'Autre proche' },
  ];
  const db = { appointments: [], blocks: [], logs: [] };
  const models = (state) => {
    const table = (name) => ({
      findMany: async ({ where }) => state[name].filter((row) => matches(row, where)),
      findFirst: async ({ where }) => state[name].find((row) => matches(row, where)),
      create: async ({ data }) => {
        const row = { id: `${name}-${state[name].length}`, ...data };
        state[name].push(row);
        return row;
      },
    });
    const include = (row) => row && { ...row, practitioner, patient: { fullName: 'Patient' } };
    const appointments = table('appointments');
    return {
      practitioner: {
        findUnique: async ({ where }) => matches(practitioner, where) ? practitioner : null,
      },
      beneficiary: {
        findFirst: async ({ where, select }) => {
          const row = beneficiaries.find((b) => matches(b, where));
          return row ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key]])) : null;
        },
      },
      appointment: {
        ...appointments,
        findUnique: async (args) => include(await appointments.findFirst(args)),
        create: async (args) => include(await appointments.create(args)),
        update: async ({ where, data }) => {
          const row = await appointments.findFirst({ where });
          return include(Object.assign(row, data));
        },
      },
      slotBlock: table('blocks'),
      notificationLog: table('logs'),
    };
  };
  let version = 0;
  const prisma = {
    ...models(db),
    // Simule deux instantanés concurrents et l'échec de sérialisation au commit.
    async $transaction(operation, options) {
      assert.equal(options?.isolationLevel, 'Serializable');
      const before = version;
      const snapshot = structuredClone(db);
      const result = await operation(models(snapshot));
      if (before !== version) {
        throw new Prisma.PrismaClientKnownRequestError('Write conflict', {
          code: 'P2034', clientVersion: Prisma.prismaVersion.client,
        });
      }
      version++;
      Object.assign(db, snapshot);
      return result;
    },
  };
  const appointments = new AppointmentsService(prisma, {});
  const workflow = new PractitionerWorkflowService(prisma, appointments);
  const slots = new SlotsService(prisma);
  return { appointments, workflow, db, practitioner, slots };
}

for (const minutes of [15, 20, 25, 45]) {
  test(`grille de Libreville et limites du calendrier (${minutes} min)`, async () => {
    const { appointments, slots } = fixture({ consultationMinutes: minutes });
    const available = async () => (await slots.listAvailable('practice', at(0))).calendar;
    const day = (await available()).filter((s) => s.startsAt < at(480));
    assert.equal(day[0].startsAt, at(0));
    const appt = await appointments.create(patient, request(0, { type: 'IN_PERSON' }));
    assert.equal(appt.endsAt.toISOString(), day[0].endsAt);
    assert.equal(appt.visioPhase, 'not_video');
    assert.equal((await available())[0].status, 'booked');
    const last = day.at(-1);
    const moved = await appointments.reschedule(doctor, appt.id, last.startsAt);
    assert.equal(moved.endsAt.toISOString(), last.endsAt);
    assert.equal((await available())[0].status, 'available');
    for (const startsAt of [at(-minutes), at(1), at(0.001), last.endsAt, at(-4320), 'invalide']) {
      await fails(appointments.create(patient, request(0, { startsAt })), 400);
      await fails(appointments.reschedule(patient, appt.id, startsAt), 400);
    }
  });
}

test('approbation, conflit, refus, annulation et durée historique de la visio', async () => {
  const { appointments, workflow, db, practitioner } = fixture({ requiresApproval: true });
  const first = await appointments.create(patient, request(0));
  assert.equal(first.status, 'PENDING');
  assert.equal(first.livekitRoomName, null);
  assert.equal(first.joinable, false);
  await fails(appointments.create(other, request(0)), 409, 'SLOT_TAKEN');
  await workflow.reject(doctor, first.id);
  const next = await appointments.create(other, request(0));
  assert.equal((await appointments.reschedule(other, next.id, at(20))).status, 'PENDING');
  const confirmed = await workflow.accept(doctor, next.id);
  assert.equal(confirmed.status, 'CONFIRMED');
  assert.ok(confirmed.livekitRoomName);
  practitioner.consultationMinutes = 15;
  assert.equal((await appointments.getOne(other, next.id)).durationMinutes, 20);
  assert.equal((await appointments.listForUser(other))[0].durationMinutes, 20);
  await fails(appointments.create(patient, request(15)), 409, 'SLOT_TAKEN');
  const moved = await appointments.reschedule(other, next.id, at(30));
  assert.equal(moved.durationMinutes, 15);
  assert.equal(moved.livekitRoomName, confirmed.livekitRoomName);
  await appointments.cancel(other, next.id);
  assert.equal((await appointments.create(patient, request(30))).status, 'PENDING');
  assert.equal(db.logs.length, 0);
});

test('blocage partiel, borne adjacente et créneau déjà réservé', async () => {
  const { appointments, workflow, db } = fixture();
  const first = await appointments.create(patient, request(0));
  await workflow.addSlotBlock(doctor, { startsAt: at(35), endsAt: at(40) });
  await fails(appointments.create(other, request(20)), 409, 'SLOT_BLOCKED');
  await fails(appointments.reschedule(patient, first.id, at(20)), 409, 'SLOT_BLOCKED');
  await fails(workflow.addSlotBlock(doctor, { startsAt: at(19), endsAt: at(21) }), 409, 'SLOT_TAKEN');
  await appointments.create(other, request(40));
  await fails(appointments.reschedule(patient, first.id, at(40)), 409, 'SLOT_TAKEN');
  assert.equal(db.appointments[0].startsAt.toISOString(), at(0));
});

test('aucun report par un tiers, sur un mode indisponible, après début ou clôture', async () => {
  const { appointments, db, practitioner } = fixture();
  await fails(appointments.create(doctor, request(0)), 403);
  const first = await appointments.create(patient, request(0));
  const move = () => appointments.reschedule(patient, first.id, at(20));
  await fails(appointments.reschedule(other, first.id, at(20)), 403);
  practitioner.acceptsVideo = false;
  await fails(appointments.create(patient, request(20)), 400);
  await fails(move(), 400);
  practitioner.acceptsVideo = true;
  const row = db.appointments[0];
  for (const status of ['REJECTED', 'CANCELLED', 'COMPLETED', 'EXPIRED']) {
    row.status = status;
    await fails(move(), 400);
  }
  row.status = 'CONFIRMED';
  row.startsAt = new Date(Date.now() - 120_000);
  row.endsAt = new Date(row.startsAt.getTime() + 22 * 60_000);
  await fails(move(), 400);
  const demo = await appointments.getOne(patient, first.id);
  assert.equal(demo.durationMinutes, 22);
  assert.equal(demo.joinable, true);
});

test('le proche appartient au patient et seul son nom est partagé en détail', async () => {
  const { appointments, db } = fixture();
  for (const beneficiaryId of ['theirs', 'missing']) {
    await fails(appointments.create(patient, request(0, { beneficiaryId })), 404);
  }
  assert.equal(db.appointments.length, 0);
  const { id } = await appointments.create(patient, request(0, { beneficiaryId: 'mine' }));
  for (const user of [patient, doctor]) {
    assert.deepEqual((await appointments.getOne(user, id)).beneficiary, { fullName: 'Mon proche' });
  }
  await fails(appointments.getOne(other, id), 403);
  db.appointments[0].beneficiaryId = 'theirs'; // Ancienne référence incohérente
  assert.equal((await appointments.getOne(doctor, id)).beneficiary, null);
});

test('concurrence simulée : un succès et un 409, aucune écriture partielle', async () => {
  for (const action of ['create', 'reschedule', 'block']) {
    const { appointments, workflow, db } = fixture();
    const existing = await appointments.create(patient, request(0));
    const results = await Promise.allSettled([
      appointments.create(other, request(20)),
      action === 'create' ? appointments.create(patient, request(20))
        : action === 'reschedule' ? appointments.reschedule(patient, existing.id, at(20))
          : workflow.addSlotBlock(doctor, { startsAt: at(20), endsAt: at(40) }),
    ]);
    const errors = results.filter((r) => r.status === 'rejected');
    assert.equal(errors.length, 1, action);
    assert.equal(errors[0].reason.getStatus(), 409, action);
    const rows = [...db.appointments, ...db.blocks].filter((r) => r.startsAt.toISOString() === at(20));
    assert.equal(rows.length, 1, action);
    assert.equal(db.logs.length, db.appointments.length);
  }
});

test('documents : démo et consultations des deux déposants, uniquement pour le patient', async () => {
  const patientId = patient.userId;
  const rows = [
    { id: 'seed', patientId, appointmentId: null },
    { id: 'patient', patientId, appointmentId: 'rdv', appointment: { patientId }, uploadedByUserId: patientId },
    { id: 'doctor', patientId, appointmentId: 'rdv', appointment: { patientId }, uploadedByUserId: doctor.userId },
    { id: 'foreign', patientId: other.userId, appointmentId: null },
    { id: 'mismatch', patientId, appointmentId: 'other', appointment: { patientId: other.userId } },
  ];
  const documents = new DocumentsService({
    document: { findMany: async ({ where, orderBy }) => {
      assert.deepEqual(orderBy, { createdAt: 'desc' });
      return rows.filter((row) => matches(row, where));
    } },
  });
  assert.deepEqual((await documents.listPatientSeed(patient)).map((d) => d.id), ['seed', 'patient', 'doctor']);
  await fails(documents.listPatientSeed(doctor), 403);
});
