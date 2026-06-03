export const SCHOOL_OTHER_VALUE = '__other_school__';
export const CITY_OTHER_VALUE = '__other_city__';

export const SCHOOL_OPTIONS = ['UG Legon', 'KNUST', 'UDS', 'UHAS', 'UPSA', 'UCC', 'UEW'] as const;
export const SCHOOL_OPTIONS_WITH_OTHER = [...SCHOOL_OPTIONS, 'Other'] as const;

export const GHANA_CITY_OPTIONS = [
  'Accra',
  'Kumasi',
  'Tamale',
  'Ho',
  'Cape Coast',
  'Winneba',
  'Koforidua',
  'Sunyani',
  'Wa',
  'Bolgatanga',
] as const;

export const PRICE_PERIOD_OPTIONS = ['per month', 'per semester', 'per academic year'] as const;
export type PricePeriod = (typeof PRICE_PERIOD_OPTIONS)[number];
export const DEFAULT_PRICE_PERIOD: PricePeriod = 'per semester';

export const DISTANCE_OPTIONS = [
  '2 min walk to campus',
  '5 min walk to campus',
  '8 min walk to campus',
  '10 min walk to campus',
  '12 min walk to campus',
  '15 min walk to campus',
  '3 min drive to campus',
  '5 min drive to campus',
  '10 min drive to campus',
] as const;

export const ROOM_TYPE_OPTIONS = ['Single', 'Double', 'Triple', 'Self-contained', 'Studio'] as const;

export const AMENITY_PRESET_OPTIONS = [
  'Bed',
  'Mattress',
  'Fan',
  'Kitchen',
  'Bathroom',
  'Meters',
  'Wardrobe',
  'WiFi',
  'Generator',
  'A/C',
  'Security',
  'TV',
  'Running Water',
] as const;

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
}

const schoolAliases: Record<string, string> = {
  uglegon: 'UG Legon',
  ug: 'UG Legon',
  universityofghana: 'UG Legon',
  universityofghanalegon: 'UG Legon',
  legon: 'UG Legon',
  knust: 'KNUST',
  kwamenkrumahuniversityofscienceandtechnology: 'KNUST',
  kwamenkrumahunivofst: 'KNUST',
  uds: 'UDS',
  udstamale: 'UDS',
  universityfordevelopmentstudies: 'UDS',
  universityfordevstudies: 'UDS',
  uhas: 'UHAS',
  uhasho: 'UHAS',
  universityofhealthandalliedsciences: 'UHAS',
  upsa: 'UPSA',
  upsaccra: 'UPSA',
  universityofprofessionalstudiesaccra: 'UPSA',
  ucc: 'UCC',
  ucccapecoast: 'UCC',
  universityofcapecoast: 'UCC',
  uew: 'UEW',
  uewwinneba: 'UEW',
  universityofeducationwinneba: 'UEW',
};

export function normalizeSchoolName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }
  const alias = schoolAliases[normalizeKey(trimmed)];
  return alias || trimmed;
}

export function normalizeSchoolList(values: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const value of values) {
    const next = normalizeSchoolName(value);
    if (!next || seen.has(next)) {
      continue;
    }
    seen.add(next);
    normalized.push(next);
  }
  return normalized;
}

export function normalizePricePeriod(value: string): PricePeriod {
  const trimmed = value.trim().toLowerCase();
  if (trimmed === 'month' || trimmed === 'per month' || trimmed === 'monthly') {
    return 'per month';
  }
  if (trimmed === 'academic year' || trimmed === 'per academic year') {
    return 'per academic year';
  }
  if (trimmed === 'semester' || trimmed === 'per semester') {
    return 'per semester';
  }
  return DEFAULT_PRICE_PERIOD;
}

export function splitRulesText(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function joinRulesText(rules: string[]): string {
  return rules.map((rule) => rule.trim()).filter(Boolean).join('\n');
}
