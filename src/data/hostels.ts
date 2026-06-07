export const ALL_UNIVERSITIES_OPTION = 'All Universities';
export const ALL_SCHOOLS_FILTER = 'All';

export type SchoolCatalogItem = {
  id: string;
  name: string;
  shortName: string;
  heroLabel: string;
  location: string;
  hostelCount: number;
  startingPrice: string;
  color: string;
  accent: string;
  emoji: string;
  logoSrc?: string;
  popular: boolean;
};

export type HostelListing = {
  id: string;
  name: string;
  school: string;
  location: string;
  distance: string;
  price: string;
  period: string;
  rating: number;
  reviewCount: number;
  roomTypes: string[];
  amenities: string[];
  rules?: string[];
  roomDetails?: {
    id: string;
    type: string;
    price: string;
    period?: string;
    totalRooms: number;
    amenities: string[];
    photos: string[];
  }[];
  available: number;
  totalRooms: number;
  verified: boolean;
  agentName: string;
  agentAvatar?: string;
  agentPhone: string;
  agentWhatsApp: string;
  image: string;
  photos?: string[];
  imageAlt: string;
  tag: string | null;
  tagColor: string;
  contactLocked?: boolean;
};

export const schoolCatalog: SchoolCatalogItem[] = [
  {
    id: 'school-legon',
    name: 'University of Ghana',
    shortName: 'UG Legon',
    heroLabel: 'University of Ghana, Legon',
    location: 'Accra, Greater Accra',
    hostelCount: 487,
    startingPrice: 'GHS 380',
    color: 'from-blue-600 to-indigo-700',
    accent: 'bg-blue-50 text-blue-700',
    emoji: 'UG',
    logoSrc: '/School Logos/legon.png',
    popular: true,
  },
  {
    id: 'school-knust',
    name: 'Kwame Nkrumah Univ. of S&T',
    shortName: 'KNUST',
    heroLabel: 'KNUST, Kumasi',
    location: 'Kumasi, Ashanti',
    hostelCount: 412,
    startingPrice: 'GHS 350',
    color: 'from-emerald-600 to-teal-700',
    accent: 'bg-emerald-50 text-emerald-700',
    emoji: 'KS',
    logoSrc: '/School Logos/Knust logo.png',
    popular: true,
  },
  {
    id: 'school-uds',
    name: 'University for Dev. Studies',
    shortName: 'UDS',
    heroLabel: 'UDS, Tamale',
    location: 'Tamale, Northern',
    hostelCount: 234,
    startingPrice: 'GHS 280',
    color: 'from-orange-500 to-red-600',
    accent: 'bg-orange-50 text-orange-700',
    emoji: 'UD',
    logoSrc: '/School Logos/uds.jpg',
    popular: false,
  },
  {
    id: 'school-uhas',
    name: 'University of Health & Allied Sci.',
    shortName: 'UHAS',
    heroLabel: 'UHAS, Ho',
    location: 'Ho, Volta Region',
    hostelCount: 178,
    startingPrice: 'GHS 310',
    color: 'from-pink-500 to-rose-600',
    accent: 'bg-pink-50 text-pink-700',
    emoji: 'UH',
    logoSrc: '/School Logos/uhas.png',
    popular: false,
  },
  {
    id: 'school-upsa',
    name: 'Univ. of Professional Studies',
    shortName: 'UPSA',
    heroLabel: 'UPSA, Accra',
    location: 'Accra, Greater Accra',
    hostelCount: 203,
    startingPrice: 'GHS 420',
    color: 'from-violet-600 to-purple-700',
    accent: 'bg-violet-50 text-violet-700',
    emoji: 'UP',
    logoSrc: '/School Logos/upsa.jpg',
    popular: false,
  },
  {
    id: 'school-ucc',
    name: 'University of Cape Coast',
    shortName: 'UCC',
    heroLabel: 'UCC, Cape Coast',
    location: 'Cape Coast, Central',
    hostelCount: 298,
    startingPrice: 'GHS 300',
    color: 'from-cyan-500 to-blue-600',
    accent: 'bg-cyan-50 text-cyan-700',
    emoji: 'UC',
    logoSrc: '/School Logos/ucc.png',
    popular: false,
  },
  {
    id: 'school-uew',
    name: 'Univ. of Education, Winneba',
    shortName: 'UEW',
    heroLabel: 'UEW, Winneba',
    location: 'Winneba, Central',
    hostelCount: 156,
    startingPrice: 'GHS 260',
    color: 'from-yellow-500 to-orange-500',
    accent: 'bg-yellow-50 text-yellow-700',
    emoji: 'UW',
    logoSrc: '/School Logos/uew.jpg',
    popular: false,
  },
  {
    id: 'school-gimpa',
    name: 'GIMPA',
    shortName: 'GIMPA',
    heroLabel: 'GIMPA, Accra',
    location: 'Accra, Greater Accra',
    hostelCount: 134,
    startingPrice: 'GHS 500',
    color: 'from-slate-600 to-slate-800',
    accent: 'bg-slate-100 text-slate-700',
    emoji: 'GI',
    logoSrc: '/School Logos/gimpa.jpg',
    popular: false,
  },
];

export const hostelListings: HostelListing[] = [
  {
    id: 'hostel-001',
    name: 'Prestige Court Hostel',
    school: 'KNUST',
    location: 'Ayeduase, Kumasi',
    distance: '5 min walk to campus',
    price: 'GHS 650',
    period: 'per semester',
    rating: 4.8,
    reviewCount: 124,
    roomTypes: ['Single', 'Double', 'Self-contained'],
    amenities: ['WiFi', 'Generator', 'A/C', 'Security'],
    available: 3,
    totalRooms: 48,
    verified: true,
    agentName: 'Kwame Asante',
    agentPhone: '+233 24 567 8901',
    agentWhatsApp: '+233245678901',
    image:
      'https://images.unsplash.com/photo-1726152163134-8b98a48e7774?auto=format&fit=crop&w=1200&q=70',
    photos: [
      'https://images.unsplash.com/photo-1726152163134-8b98a48e7774?auto=format&fit=crop&w=1200&q=70',
      'https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=1200&q=70',
      'https://images.unsplash.com/photo-1560185008-b033106af5c3?auto=format&fit=crop&w=1200&q=70',
    ],
    imageAlt: 'Modern multi-story hostel building with white exterior and large windows in Ghana',
    tag: 'Most Popular',
    tagColor: 'bg-amber-400 text-white',
  },
  {
    id: 'hostel-002',
    name: 'Unity Halls Legon',
    school: 'UG Legon',
    location: 'East Legon, Accra',
    distance: '8 min walk to campus',
    price: 'GHS 580',
    period: 'per semester',
    rating: 4.6,
    reviewCount: 89,
    roomTypes: ['Double', 'Triple', 'Self-contained'],
    amenities: ['WiFi', 'Generator', 'Security'],
    available: 12,
    totalRooms: 60,
    verified: true,
    agentName: 'Abena Mensah',
    agentPhone: '+233 20 123 4567',
    agentWhatsApp: '+233201234567',
    image:
      'https://img.rocket.new/generatedImages/rocket_gen_img_12c936ae9-1772145093120.png?width=1200&quality=70',
    photos: [
      'https://img.rocket.new/generatedImages/rocket_gen_img_12c936ae9-1772145093120.png?width=1200&quality=70',
      'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=70',
      'https://images.unsplash.com/photo-1616593969747-4797dc75033e?auto=format&fit=crop&w=1200&q=70',
    ],
    imageAlt: 'Clean student hostel room with two beds, wooden furniture and tiled floor',
    tag: 'Best Value',
    tagColor: 'bg-emerald-500 text-white',
  },
  {
    id: 'hostel-003',
    name: 'Volta View Residence',
    school: 'UHAS',
    location: 'Ho Town Centre',
    distance: '12 min walk to campus',
    price: 'GHS 420',
    period: 'per semester',
    rating: 4.4,
    reviewCount: 56,
    roomTypes: ['Single', 'Double'],
    amenities: ['Generator', 'Security'],
    available: 8,
    totalRooms: 32,
    verified: false,
    agentName: 'Edem Agbeko',
    agentPhone: '+233 54 789 0123',
    agentWhatsApp: '+233547890123',
    image:
      'https://img.rocket.new/generatedImages/rocket_gen_img_135f90366-1772939271266.png?width=1200&quality=70',
    photos: [
      'https://img.rocket.new/generatedImages/rocket_gen_img_135f90366-1772939271266.png?width=1200&quality=70',
      'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=1200&q=70',
      'https://images.unsplash.com/photo-1600210492486-724fe5c67fb3?auto=format&fit=crop&w=1200&q=70',
    ],
    imageAlt: 'Affordable hostel room with single bed and study desk near university in Ghana',
    tag: null,
    tagColor: '',
  },
  {
    id: 'hostel-004',
    name: 'Northern Star Lodge',
    school: 'UDS',
    location: 'Sagnarigu, Tamale',
    distance: '3 min drive to campus',
    price: 'GHS 380',
    period: 'per semester',
    rating: 4.2,
    reviewCount: 43,
    roomTypes: ['Double', 'Triple'],
    amenities: ['WiFi', 'Generator'],
    available: 0,
    totalRooms: 40,
    verified: true,
    agentName: 'Ibrahim Alhassan',
    agentPhone: '+233 26 345 6789',
    agentWhatsApp: '+233263456789',
    image:
      'https://img.rocket.new/generatedImages/rocket_gen_img_1bd823401-1765064010852.png?width=1200&quality=70',
    photos: [
      'https://img.rocket.new/generatedImages/rocket_gen_img_1bd823401-1765064010852.png?width=1200&quality=70',
      'https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=1200&q=70',
      'https://images.unsplash.com/photo-1615874959474-d609969a20ed?auto=format&fit=crop&w=1200&q=70',
    ],
    imageAlt: 'Student accommodation building exterior with parking area and green landscaping',
    tag: 'Fully Booked',
    tagColor: 'bg-red-500 text-white',
  },
  {
    id: 'hostel-005',
    name: 'Capitol Hill Suites',
    school: 'UPSA',
    location: 'Accra New Town',
    distance: '10 min walk to campus',
    price: 'GHS 720',
    period: 'per semester',
    rating: 4.9,
    reviewCount: 201,
    roomTypes: ['Self-contained', 'Studio'],
    amenities: ['WiFi', 'Generator', 'A/C', 'Security'],
    available: 5,
    totalRooms: 36,
    verified: true,
    agentName: 'Nana Osei',
    agentPhone: '+233 55 678 9012',
    agentWhatsApp: '+233556789012',
    image:
      'https://img.rocket.new/generatedImages/rocket_gen_img_161e4d098-1772203621012.png?width=1200&quality=70',
    photos: [
      'https://img.rocket.new/generatedImages/rocket_gen_img_161e4d098-1772203621012.png?width=1200&quality=70',
      'https://images.unsplash.com/photo-1484101403633-562f891dc89a?auto=format&fit=crop&w=1200&q=70',
      'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1200&q=70',
    ],
    imageAlt:
      'Premium student hostel room with modern furnishings, air conditioning and large window',
    tag: 'Premium',
    tagColor: 'bg-violet-600 text-white',
  },
  {
    id: 'hostel-006',
    name: 'Coastal Breeze Halls',
    school: 'UCC',
    location: 'Pedu, Cape Coast',
    distance: '6 min walk to campus',
    price: 'GHS 460',
    period: 'per semester',
    rating: 4.5,
    reviewCount: 77,
    roomTypes: ['Single', 'Double', 'Triple'],
    amenities: ['WiFi', 'Generator', 'Security'],
    available: 15,
    totalRooms: 52,
    verified: true,
    agentName: 'Ama Sekyi',
    agentPhone: '+233 23 456 7890',
    agentWhatsApp: '+233234567890',
    image:
      'https://img.rocket.new/generatedImages/rocket_gen_img_1666ada8b-1777070286984.png?width=1200&quality=70',
    photos: [
      'https://img.rocket.new/generatedImages/rocket_gen_img_1666ada8b-1777070286984.png?width=1200&quality=70',
      'https://images.unsplash.com/photo-1460317442991-0ec209397118?auto=format&fit=crop&w=1200&q=70',
      'https://images.unsplash.com/photo-1501183638710-841dd1904471?auto=format&fit=crop&w=1200&q=70',
    ],
    imageAlt:
      'Well-maintained student hostel with balconies and clean common areas near university',
    tag: 'New Listing',
    tagColor: 'bg-blue-500 text-white',
  },
];

export const heroSchoolOptions = [
  ALL_UNIVERSITIES_OPTION,
  ...schoolCatalog.map((school) => school.heroLabel),
];

export const availableSchoolFilters = [
  ALL_SCHOOLS_FILTER,
  ...schoolCatalog.map((school) => school.shortName),
];

export const heroToFilterSchoolMap: Record<string, string> = {
  [ALL_UNIVERSITIES_OPTION]: ALL_SCHOOLS_FILTER,
  ...schoolCatalog.reduce<Record<string, string>>((acc, school) => {
    acc[school.heroLabel] = school.shortName;
    return acc;
  }, {}),
};

export const filterToHeroSchoolMap: Record<string, string> = {
  [ALL_SCHOOLS_FILTER]: ALL_UNIVERSITIES_OPTION,
  ...schoolCatalog.reduce<Record<string, string>>((acc, school) => {
    acc[school.shortName] = school.heroLabel;
    return acc;
  }, {}),
};
