#!/usr/bin/env node
/**
 * Génère prisma/demo-practitioners.json (≥5 par spécialité, photos réelles Unsplash).
 * node scripts/generate-demo-practitioners.mjs
 */
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Portraits pro / soignants — Unsplash (démo, personnes noires / afrodescendantes). */
const PHOTOS = [
  'https://images.unsplash.com/photo-1622253692010-333f4da2161d?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1594824476967-48c8b964273f?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1651008377811-41bf895134d6?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1576091160399-112ba8d25d1f?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1582750433449-64868f6b858b?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1537368910024-6b6886b55f92?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1638205878312-92f8d0b0e4a0?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1551836022-d5d88e9218df?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1584982751601-97dcc096659c?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1666216140576-d2d7f1f98f72?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1573497019940-88c28b1af0aa?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1544006659-f0b21884ce1d?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400&h=400&fit=crop&auto=format',
  'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=400&h=400&fit=crop&auto=format',
];

const CITIES = [
  { city: 'Libreville', hood: 'Glass' },
  { city: 'Libreville', hood: 'Mont-Bouët' },
  { city: 'Libreville', hood: 'Akanda' },
  { city: 'Libreville', hood: 'Nzeng-Ayong' },
  { city: 'Libreville', hood: 'Louis' },
  { city: 'Port-Gentil', hood: 'Centre-ville' },
  { city: 'Port-Gentil', hood: 'Sogara' },
  { city: 'Franceville', hood: 'Poté' },
  { city: 'Franceville', hood: 'Okondja' },
  { city: 'Oyem', hood: 'Centre-ville' },
  { city: 'Moanda', hood: 'Moanda centre' },
  { city: 'Lambaréné', hood: 'Hôpital Albert Schweitzer' },
];

/** Au moins 5 noms par spécialité (prénoms / noms gabonais). */
const BY_SPECIALTY = {
  'Médecin généraliste': [
    'Dr. André Mba',
    'Dr. Grace Nkoghe',
    'Dr. Aïcha Bongo',
    'Dr. Samuel Ntoutoume',
    'Dr. Alain Kombila',
    'Dr. Inès Mengue',
  ],
  Pédiatre: [
    'Dr. Sylvie Obame',
    'Dr. Hugo Bekale',
    'Dr. Diane Mvé',
    'Dr. Fabrice Eyeghe',
    'Dr. Joséphine Nguema',
    'Dr. Lionel Assoumou',
  ],
  'Gynécologue-obstétricien': [
    'Dr. Paul Nzeng',
    'Dr. Patricia Mavouroukou',
    'Dr. Sandrine Meyo',
    'Dr. Ulrich Edou',
    'Dr. Véronique Kassa',
    'Dr. William Onanga',
  ],
  Dermatologue: [
    'Dr. Claire Mbina',
    'Dr. Nadège Oyono',
    'Dr. Christelle Ibinga',
    'Dr. Donald Mabiala',
    'Dr. Esther Koum',
    'Dr. Franck Boussougou',
  ],
  Psychologue: [
    'Dr. Jean Owono',
    'Dr. Carine Mouelet',
    'Dr. Bruno Nzigou',
    'Dr. Cédric Mintogo',
    'Dr. Delphine Bivigou',
    'Dr. Éric Nkomi',
  ],
  Cardiologue: [
    'Dr. Marc Engone',
    'Dr. Félicité Nzeng',
    'Dr. Gérard Ondo',
    'Dr. Hélène Mwengui',
    'Dr. Ivan Mezui',
    'Dr. Jeanne Nzé',
  ],
  Ophtalmologue: [
    'Dr. Bernadette Akendengué',
    'Dr. Kevin Mindou',
    'Dr. Laetitia Nkoghe',
    'Dr. Michel Bengone',
    'Dr. Nadia Obone',
    'Dr. Olivier Moukagni',
  ],
  ORL: [
    'Dr. Yves Moussavou',
    'Dr. Pascal Nkili',
    'Dr. Quitterie Oyoua',
    'Dr. Raoul Mengue',
    'Dr. Stéphanie Ndam',
    'Dr. Thierry Ovono',
  ],
  Dentiste: [
    'Dr. Kevin Nzamba',
    'Dr. Ursule Ngoye',
    'Dr. Victor Mabicka',
    'Dr. Wivine Okani',
    'Dr. Xavier Nkogho',
    'Dr. Yolande Mbitsi',
  ],
  Nutritionniste: [
    'Dr. Eva Mintsa',
    'Dr. Zacharie Nziengui',
    'Dr. Amandine Boulingui',
    'Dr. Boris Ngoua',
    'Dr. Chantal Mouniama',
    'Dr. Didier Koungou',
  ],
  Rhumatologue: [
    'Dr. Rodrigue Mabika',
    'Dr. Émilie Nkoghe',
    'Dr. Florian Okome',
    'Dr. Gaëlle Mve',
    'Dr. Henri Nto',
    'Dr. Irène Bouyou',
  ],
};

function slugEmail(fullName, specialty, index) {
  const base = fullName
    .toLowerCase()
    .replace(/^dr\.\s*/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/(^\.|\.$)/g, '');
  const spec = specialty
    .slice(0, 4)
    .toLowerCase()
    .replace(/[^a-z]/g, '');
  return `dr.${base}.${spec}${index}@gabdoc.ga`;
}

let photoIdx = 0;
let cityIdx = 0;
const out = [];

for (const [specialty, names] of Object.entries(BY_SPECIALTY)) {
  names.forEach((fullName, i) => {
    const loc = CITIES[cityIdx % CITIES.length];
    cityIdx++;
    const acceptsVideo = specialty !== 'Dentiste' && (i % 4 !== 2);
    const minutes =
      specialty === 'Psychologue' ? 45 : specialty === 'Dentiste' ? 30 : specialty === 'Dermatologue' ? 15 : 20;
    out.push({
      fullName,
      email: slugEmail(fullName, specialty, i),
      specialty,
      city: loc.city,
      minutes,
      address: `${loc.hood}, ${loc.city}`,
      acceptsVideo,
      photoUrl: PHOTOS[photoIdx++ % PHOTOS.length],
    });
  });
}

const path = join(root, 'prisma', 'demo-practitioners.json');
writeFileSync(path, JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(`Écrit ${out.length} praticiens (${Object.keys(BY_SPECIALTY).length} spécialités) → ${path}`);