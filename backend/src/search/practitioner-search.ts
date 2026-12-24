import { ConsultationType, Practitioner } from '@prisma/client';

export function cleanText(value: unknown) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

export function fold(value?: string | null) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\s.'’‑-]+/g, ' ')
    .trim();
}

// Keep the original labels for display and partial queries.
function specialtyText(value: string) {
  const text = fold(value);
  if (/\bpediatr/.test(text)) return `${text} pediatre pediatrie`;
  if (/\bgyneco/.test(text)) return `${text} gynecologue gynecologie`;
  if (/\b(generaliste|medecine generale)\b/.test(text)) {
    return `${text} medecin generaliste medecine generale`;
  }
  return text;
}

type Filters = { type?: string; city?: string; specialty?: string; q?: string };
type Profile = Pick<Practitioner, 'city' | 'address' | 'specialty' | 'keywords' | 'bio'>;

export function practitionerSearch(query: Filters) {
  const where = query.type === ConsultationType.VIDEO ? { acceptsVideo: true }
    : query.type === ConsultationType.IN_PERSON ? { acceptsInPerson: true } : {};
  const city = fold(query.city);
  const specialty = fold(query.specialty);
  const term = fold(query.q).replace(/^(dr|docteur) /, '');
  const words = term.split(' ');
  const matches = (text: string) => words.every((word) => text.includes(word));
  const punctuationOnly = !term && !!cleanText(query.q);

  function match(profile: Profile, fullName?: string) {
    if (punctuationOnly) return null;
    const location = fold(`${profile.city} ${profile.address ?? ''}`);
    const discipline = specialtyText(profile.specialty);
    if (!location.includes(city) || !discipline.includes(specialty)) return null;
    if (!term) return { city: false, specialty: false };

    const topics = `${discipline} ${fold(profile.keywords)}`;
    const catalog = `${topics} ${fold(profile.bio)} ${location}`;
    if (!matches(`${catalog} ${fold(fullName)}`)) return null;

    // Biographies often repeat the city. A city alone shouldn't suggest every specialty.
    const cityMatch = matches(location);
    return {
      city: cityMatch,
      specialty: matches(topics) || (!cityMatch && matches(catalog)),
    };
  }

  return { where, match };
}
