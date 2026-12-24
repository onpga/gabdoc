// node backend/scripts/test-web-search.mjs — in-memory only, no server or database.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
require('ts-node').register({ project: fileURLToPath(new URL('../tsconfig.json', import.meta.url)) });
const { PractitionersService } = require('../src/practitioners/practitioners.service.ts');
const { SearchService } = require('../src/search/search.service.ts');
const { V1PractitionersController } = require('../src/api/v1/v1-practitioners.controller.ts');
const { V1SearchController } = require('../src/api/v1/v1-search.controller.ts');

const profiles = [
  {
    id: 'a', user: { fullName: 'Dr. André Martin' }, specialty: 'Pédiatrie',
    city: 'Libreville', address: 'Mont-Bouët', acceptsVideo: true, acceptsInPerson: false,
    keywords: 'Fièvre, vaccins', bio: 'Suivi du nourrisson à Libreville',
  },
  {
    id: 'b', user: { fullName: 'Brigitte Ngué' }, specialty: 'Pédiatre',
    city: 'Port-Gentil', address: null, acceptsVideo: false, acceptsInPerson: true,
    keywords: 'Fièvre', bio: null,
  },
  {
    id: 'c', user: { fullName: 'Claire Mba' }, specialty: 'Gynécologue-obstétricien',
    city: 'Libreville', address: 'Glass', acceptsVideo: true, acceptsInPerson: true,
    keywords: 'Grossesse', bio: null,
  },
  {
    id: 'd', user: { fullName: 'David Nzé' }, specialty: 'Médecine générale',
    city: 'Lambaréné', address: null, acceptsVideo: true, acceptsInPerson: true,
    keywords: null, bio: 'Douleurs articulaires',
  },
];

function fixture() {
  const history = [];
  const prisma = {
    practitioner: {
      async findMany({ where, select, orderBy }) {
        assert.ok(select);
        assert.ok(!select.userId && !select.appointments);
        if (orderBy) {
          assert.deepEqual(orderBy, { user: { fullName: 'asc' } });
          assert.deepEqual(select.user, { select: { fullName: true } });
        } else {
          assert.ok(!select.user, 'No names needed for suggestions');
        }
        return profiles
          .filter((row) => Object.entries(where).every(([key, value]) => row[key] === value))
          .map((row) => Object.fromEntries(Object.keys(select).map((key) => [key, row[key]])));
      },
    },
    searchHistory: {
      create: ({ data }) => history.unshift(data),
      findMany: ({ where }) => history.filter((entry) => entry.userId === where.userId),
    },
  };
  const practitioners = new V1PractitionersController(new PractitionersService(prisma));
  const search = new V1SearchController(new SearchService(prisma));
  const ids = async (query) => (await practitioners.list(query)).map((row) => row.id);
  return { ids, search };
}

test('T06 – aliases, names, keywords and public motives', async () => {
  const { ids, search } = fixture();
  for (const q of ['  pediatre ', 'PÉDIATRIE', 'pédia']) {
    assert.deepEqual(await ids({ q }), ['a', 'b']);
    assert.deepEqual((await search.suggestPublic(q)).specialties, ['Pédiatre', 'Pédiatrie']);
  }
  for (const [q, id, label] of [
    ['GYNÉCO', 'c', 'Gynécologue-obstétricien'],
    ['generaliste', 'd', 'Médecine générale'],
    ['douleurs    ARTICULAIRES', 'd', 'Médecine générale'],
    ['vaccins', 'a', 'Pédiatrie'],
  ]) {
    assert.deepEqual(await ids({ q }), [id]);
    assert.deepEqual((await search.suggestPublic(q)).specialties, [label]);
  }
  assert.deepEqual(await ids({ q: 'dr   MARTIN' }), ['a']);
  assert.deepEqual(await ids({ q: '  andre   fievre ' }), ['a']);
  assert.deepEqual(await search.suggestPublic('Martin'), {
    specialties: [], cities: [], items: [], recent: [],
  });
});

test('T07 – optional location, blank, short and literal inputs', async () => {
  const { ids, search } = fixture();
  assert.deepEqual(await ids({ q: '  ', city: ' ', specialty: ' ' }), ['a', 'b', 'c', 'd']);
  for (const q of [' ', 'p', '...', '<script>', "%'_", 'x'.repeat(81)]) {
    assert.deepEqual(await search.suggestPublic(q), { specialties: [], cities: [], items: [], recent: [] });
  }
  for (const q of ['...', '<script>', "%'_"]) assert.deepEqual(await ids({ q }), []);
});

test('T08 – combined filters and neighborhood in both searches', async () => {
  const { ids, search } = fixture();
  const filters = { q: 'fievre', type: 'VIDEO', city: ' mont   BOUET ', specialty: 'pediatre' };
  assert.deepEqual(await ids(filters), ['a']);
  for (const change of [{ type: 'IN_PERSON' }, { city: 'Glass' }, { specialty: 'gyneco' }]) {
    const query = { ...filters, ...change };
    assert.deepEqual(await ids(query), []);
    assert.deepEqual((await search.suggestPublic(query.q, query.type, query.city, query.specialty)).specialties, []);
  }
  assert.deepEqual(await ids({ q: 'mont bouet' }), ['a']);
  assert.deepEqual(await ids({ city: 'port gentil' }), ['b']);
  assert.deepEqual((await search.suggestPublic('mont bouet')).cities, ['Libreville']);
  assert.deepEqual((await search.suggestPublic('lambarene')).cities, ['Lambaréné']);
  assert.deepEqual(await search.suggestPublic('libreville'), {
    specialties: [], cities: ['Libreville'], items: [], recent: [],
  });
  assert.deepEqual((await search.suggestPublic('fievre', 'IN_PERSON')).specialties, ['Pédiatre']);
});

test('Authenticated suggestions retain the items array and isolate recent searches', async () => {
  const { search } = fixture();
  const user = { userId: 'test' };
  const result = await search.suggest(user, '  fievre  ', 'VIDEO', 'Mont Bouët', 'Pédiatre');
  assert.deepEqual(result, { specialties: ['Pédiatrie'], cities: [], items: [], recent: ['fievre'] });
  assert.deepEqual((await search.suggest(user, 'fievre', 'VIDEO', 'Glass')).specialties, []);
  assert.deepEqual((await search.suggest({ userId: 'other' }, '')).recent, []);
  assert.deepEqual((await search.suggestPublic('fievre')).recent, []);
});
