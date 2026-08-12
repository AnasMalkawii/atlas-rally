/**
 * Curated candidate locations for Stage 2 (street imagery).
 *
 * Why a curated list rather than random coordinates: roughly 71% of the planet
 * is ocean, and most of the remaining land has no street-level photography at
 * all. Sampling random lat/lng would produce an unplayable round the
 * overwhelming majority of the time.
 *
 * Each entry is a *seed point*, not a final answer. `npm run seed:mapillary`
 * searches Mapillary around each seed, picks a well-connected panorama, and
 * writes the real image id plus that image's true coordinates into the
 * database. The seed's own lat/lng is only a search origin.
 *
 * Selection principles:
 *  - spread across all seven regions, no more than a handful per country
 *  - streets and squares rather than highways, so there are readable clues
 *  - places with known dense Mapillary coverage
 *
 * Adding more is deliberately trivial: append an entry, run `npm run gen:seed`,
 * apply the generated migration, and re-run the Mapillary seeding script.
 */

// Relative rather than aliased so `npm run gen:seed` can load this module
// directly under Node's TypeScript stripping, which has no path aliases.
import type { Region } from './countries.ts';

export interface StreetLocationSeed {
  /** Stable slug, used as the natural key so re-seeding is idempotent. */
  slug: string;
  country: string;
  /** ISO alpha-2, lowercase. Used to show a flag on the results screen. */
  countryCode: string;
  city: string;
  region: Region;
  lat: number;
  lng: number;
  /** Metres to search around the seed point for usable imagery. */
  searchRadiusM: number;
}

export const STREET_LOCATION_SEEDS: readonly StreetLocationSeed[] = [
  // --- Europe ---------------------------------------------------------------
  { slug: 'london-southbank', country: 'United Kingdom', countryCode: 'gb', city: 'London', region: 'Europe', lat: 51.5074, lng: -0.1196, searchRadiusM: 400 },
  { slug: 'edinburgh-royal-mile', country: 'United Kingdom', countryCode: 'gb', city: 'Edinburgh', region: 'Europe', lat: 55.9505, lng: -3.1875, searchRadiusM: 400 },
  { slug: 'manchester-centre', country: 'United Kingdom', countryCode: 'gb', city: 'Manchester', region: 'Europe', lat: 53.4808, lng: -2.2426, searchRadiusM: 400 },
  { slug: 'dublin-oconnell', country: 'Ireland', countryCode: 'ie', city: 'Dublin', region: 'Europe', lat: 53.3498, lng: -6.2603, searchRadiusM: 400 },
  { slug: 'paris-marais', country: 'France', countryCode: 'fr', city: 'Paris', region: 'Europe', lat: 48.8566, lng: 2.3522, searchRadiusM: 400 },
  { slug: 'lyon-presquile', country: 'France', countryCode: 'fr', city: 'Lyon', region: 'Europe', lat: 45.764, lng: 4.8357, searchRadiusM: 400 },
  { slug: 'marseille-vieux-port', country: 'France', countryCode: 'fr', city: 'Marseille', region: 'Europe', lat: 43.2965, lng: 5.3698, searchRadiusM: 400 },
  { slug: 'madrid-sol', country: 'Spain', countryCode: 'es', city: 'Madrid', region: 'Europe', lat: 40.4168, lng: -3.7038, searchRadiusM: 400 },
  { slug: 'barcelona-eixample', country: 'Spain', countryCode: 'es', city: 'Barcelona', region: 'Europe', lat: 41.3874, lng: 2.1686, searchRadiusM: 400 },
  { slug: 'seville-centro', country: 'Spain', countryCode: 'es', city: 'Seville', region: 'Europe', lat: 37.3891, lng: -5.9845, searchRadiusM: 400 },
  { slug: 'lisbon-baixa', country: 'Portugal', countryCode: 'pt', city: 'Lisbon', region: 'Europe', lat: 38.7223, lng: -9.1393, searchRadiusM: 400 },
  { slug: 'porto-ribeira', country: 'Portugal', countryCode: 'pt', city: 'Porto', region: 'Europe', lat: 41.1408, lng: -8.6116, searchRadiusM: 400 },
  { slug: 'berlin-mitte', country: 'Germany', countryCode: 'de', city: 'Berlin', region: 'Europe', lat: 52.52, lng: 13.405, searchRadiusM: 400 },
  { slug: 'munich-altstadt', country: 'Germany', countryCode: 'de', city: 'Munich', region: 'Europe', lat: 48.1372, lng: 11.5755, searchRadiusM: 400 },
  { slug: 'hamburg-hafencity', country: 'Germany', countryCode: 'de', city: 'Hamburg', region: 'Europe', lat: 53.5511, lng: 9.9937, searchRadiusM: 400 },
  { slug: 'cologne-dom', country: 'Germany', countryCode: 'de', city: 'Cologne', region: 'Europe', lat: 50.9413, lng: 6.958, searchRadiusM: 400 },
  { slug: 'rome-centro', country: 'Italy', countryCode: 'it', city: 'Rome', region: 'Europe', lat: 41.9028, lng: 12.4964, searchRadiusM: 400 },
  { slug: 'milan-duomo', country: 'Italy', countryCode: 'it', city: 'Milan', region: 'Europe', lat: 45.4642, lng: 9.19, searchRadiusM: 400 },
  { slug: 'naples-centro', country: 'Italy', countryCode: 'it', city: 'Naples', region: 'Europe', lat: 40.8518, lng: 14.2681, searchRadiusM: 400 },
  { slug: 'amsterdam-canals', country: 'Netherlands', countryCode: 'nl', city: 'Amsterdam', region: 'Europe', lat: 52.3676, lng: 4.9041, searchRadiusM: 400 },
  { slug: 'rotterdam-centrum', country: 'Netherlands', countryCode: 'nl', city: 'Rotterdam', region: 'Europe', lat: 51.9244, lng: 4.4777, searchRadiusM: 400 },
  { slug: 'utrecht-oudegracht', country: 'Netherlands', countryCode: 'nl', city: 'Utrecht', region: 'Europe', lat: 52.0907, lng: 5.1214, searchRadiusM: 400 },
  { slug: 'brussels-grand-place', country: 'Belgium', countryCode: 'be', city: 'Brussels', region: 'Europe', lat: 50.8476, lng: 4.3572, searchRadiusM: 400 },
  { slug: 'ghent-centrum', country: 'Belgium', countryCode: 'be', city: 'Ghent', region: 'Europe', lat: 51.0543, lng: 3.7174, searchRadiusM: 400 },
  { slug: 'zurich-altstadt', country: 'Switzerland', countryCode: 'ch', city: 'Zurich', region: 'Europe', lat: 47.3769, lng: 8.5417, searchRadiusM: 400 },
  { slug: 'geneva-centre', country: 'Switzerland', countryCode: 'ch', city: 'Geneva', region: 'Europe', lat: 46.2044, lng: 6.1432, searchRadiusM: 400 },
  { slug: 'vienna-innere-stadt', country: 'Austria', countryCode: 'at', city: 'Vienna', region: 'Europe', lat: 48.2082, lng: 16.3738, searchRadiusM: 400 },
  { slug: 'warsaw-srodmiescie', country: 'Poland', countryCode: 'pl', city: 'Warsaw', region: 'Europe', lat: 52.2297, lng: 21.0122, searchRadiusM: 400 },
  { slug: 'krakow-rynek', country: 'Poland', countryCode: 'pl', city: 'Krakow', region: 'Europe', lat: 50.0647, lng: 19.945, searchRadiusM: 400 },
  { slug: 'prague-stare-mesto', country: 'Czechia', countryCode: 'cz', city: 'Prague', region: 'Europe', lat: 50.0755, lng: 14.4378, searchRadiusM: 400 },
  { slug: 'bratislava-old-town', country: 'Slovakia', countryCode: 'sk', city: 'Bratislava', region: 'Europe', lat: 48.1486, lng: 17.1077, searchRadiusM: 400 },
  { slug: 'budapest-pest', country: 'Hungary', countryCode: 'hu', city: 'Budapest', region: 'Europe', lat: 47.4979, lng: 19.0402, searchRadiusM: 400 },
  { slug: 'bucharest-centru', country: 'Romania', countryCode: 'ro', city: 'Bucharest', region: 'Europe', lat: 44.4268, lng: 26.1025, searchRadiusM: 400 },
  { slug: 'sofia-centre', country: 'Bulgaria', countryCode: 'bg', city: 'Sofia', region: 'Europe', lat: 42.6977, lng: 23.3219, searchRadiusM: 400 },
  { slug: 'athens-plaka', country: 'Greece', countryCode: 'gr', city: 'Athens', region: 'Europe', lat: 37.9838, lng: 23.7275, searchRadiusM: 400 },
  { slug: 'thessaloniki-centre', country: 'Greece', countryCode: 'gr', city: 'Thessaloniki', region: 'Europe', lat: 40.6401, lng: 22.9444, searchRadiusM: 400 },
  { slug: 'zagreb-centre', country: 'Croatia', countryCode: 'hr', city: 'Zagreb', region: 'Europe', lat: 45.815, lng: 15.9819, searchRadiusM: 400 },
  { slug: 'split-riva', country: 'Croatia', countryCode: 'hr', city: 'Split', region: 'Europe', lat: 43.5081, lng: 16.4402, searchRadiusM: 400 },
  { slug: 'ljubljana-centre', country: 'Slovenia', countryCode: 'si', city: 'Ljubljana', region: 'Europe', lat: 46.0569, lng: 14.5058, searchRadiusM: 400 },
  { slug: 'belgrade-centre', country: 'Serbia', countryCode: 'rs', city: 'Belgrade', region: 'Europe', lat: 44.7866, lng: 20.4489, searchRadiusM: 400 },
  { slug: 'sarajevo-bascarsija', country: 'Bosnia and Herzegovina', countryCode: 'ba', city: 'Sarajevo', region: 'Europe', lat: 43.8563, lng: 18.4131, searchRadiusM: 400 },
  { slug: 'tirana-centre', country: 'Albania', countryCode: 'al', city: 'Tirana', region: 'Europe', lat: 41.3275, lng: 19.8187, searchRadiusM: 400 },
  { slug: 'copenhagen-indre-by', country: 'Denmark', countryCode: 'dk', city: 'Copenhagen', region: 'Europe', lat: 55.6761, lng: 12.5683, searchRadiusM: 400 },
  { slug: 'aarhus-centre', country: 'Denmark', countryCode: 'dk', city: 'Aarhus', region: 'Europe', lat: 56.1629, lng: 10.2039, searchRadiusM: 400 },
  { slug: 'stockholm-gamla-stan', country: 'Sweden', countryCode: 'se', city: 'Stockholm', region: 'Europe', lat: 59.3293, lng: 18.0686, searchRadiusM: 400 },
  { slug: 'gothenburg-centre', country: 'Sweden', countryCode: 'se', city: 'Gothenburg', region: 'Europe', lat: 57.7089, lng: 11.9746, searchRadiusM: 400 },
  { slug: 'oslo-sentrum', country: 'Norway', countryCode: 'no', city: 'Oslo', region: 'Europe', lat: 59.9139, lng: 10.7522, searchRadiusM: 400 },
  { slug: 'bergen-bryggen', country: 'Norway', countryCode: 'no', city: 'Bergen', region: 'Europe', lat: 60.3913, lng: 5.3221, searchRadiusM: 400 },
  { slug: 'helsinki-centre', country: 'Finland', countryCode: 'fi', city: 'Helsinki', region: 'Europe', lat: 60.1699, lng: 24.9384, searchRadiusM: 400 },
  { slug: 'reykjavik-centre', country: 'Iceland', countryCode: 'is', city: 'Reykjavik', region: 'Europe', lat: 64.1466, lng: -21.9426, searchRadiusM: 500 },
  { slug: 'tallinn-vanalinn', country: 'Estonia', countryCode: 'ee', city: 'Tallinn', region: 'Europe', lat: 59.437, lng: 24.7536, searchRadiusM: 400 },
  { slug: 'riga-vecriga', country: 'Latvia', countryCode: 'lv', city: 'Riga', region: 'Europe', lat: 56.9496, lng: 24.1052, searchRadiusM: 400 },
  { slug: 'vilnius-old-town', country: 'Lithuania', countryCode: 'lt', city: 'Vilnius', region: 'Europe', lat: 54.6872, lng: 25.2797, searchRadiusM: 400 },
  { slug: 'kyiv-centre', country: 'Ukraine', countryCode: 'ua', city: 'Kyiv', region: 'Europe', lat: 50.4501, lng: 30.5234, searchRadiusM: 500 },
  { slug: 'lviv-centre', country: 'Ukraine', countryCode: 'ua', city: 'Lviv', region: 'Europe', lat: 49.8397, lng: 24.0297, searchRadiusM: 500 },
  { slug: 'moscow-centre', country: 'Russia', countryCode: 'ru', city: 'Moscow', region: 'Europe', lat: 55.7558, lng: 37.6173, searchRadiusM: 500 },
  { slug: 'saint-petersburg-centre', country: 'Russia', countryCode: 'ru', city: 'Saint Petersburg', region: 'Europe', lat: 59.9311, lng: 30.3609, searchRadiusM: 500 },
  { slug: 'valletta-centre', country: 'Malta', countryCode: 'mt', city: 'Valletta', region: 'Europe', lat: 35.8989, lng: 14.5146, searchRadiusM: 400 },

  // --- Middle East ----------------------------------------------------------
  { slug: 'amman-downtown', country: 'Jordan', countryCode: 'jo', city: 'Amman', region: 'Middle East', lat: 31.9539, lng: 35.9106, searchRadiusM: 800 },
  { slug: 'aqaba-centre', country: 'Jordan', countryCode: 'jo', city: 'Aqaba', region: 'Middle East', lat: 29.5321, lng: 35.0063, searchRadiusM: 900 },
  { slug: 'jerusalem-old-city', country: 'Israel', countryCode: 'il', city: 'Jerusalem', region: 'Middle East', lat: 31.7767, lng: 35.2345, searchRadiusM: 600 },
  { slug: 'tel-aviv-centre', country: 'Israel', countryCode: 'il', city: 'Tel Aviv', region: 'Middle East', lat: 32.0853, lng: 34.7818, searchRadiusM: 600 },
  { slug: 'beirut-hamra', country: 'Lebanon', countryCode: 'lb', city: 'Beirut', region: 'Middle East', lat: 33.8938, lng: 35.5018, searchRadiusM: 800 },
  { slug: 'dubai-marina', country: 'United Arab Emirates', countryCode: 'ae', city: 'Dubai', region: 'Middle East', lat: 25.0805, lng: 55.1403, searchRadiusM: 800 },
  { slug: 'abu-dhabi-corniche', country: 'United Arab Emirates', countryCode: 'ae', city: 'Abu Dhabi', region: 'Middle East', lat: 24.4539, lng: 54.3773, searchRadiusM: 800 },
  { slug: 'doha-corniche', country: 'Qatar', countryCode: 'qa', city: 'Doha', region: 'Middle East', lat: 25.2854, lng: 51.531, searchRadiusM: 900 },
  { slug: 'kuwait-city-centre', country: 'Kuwait', countryCode: 'kw', city: 'Kuwait City', region: 'Middle East', lat: 29.3759, lng: 47.9774, searchRadiusM: 900 },
  { slug: 'muscat-mutrah', country: 'Oman', countryCode: 'om', city: 'Muscat', region: 'Middle East', lat: 23.6155, lng: 58.5922, searchRadiusM: 900 },
  { slug: 'riyadh-centre', country: 'Saudi Arabia', countryCode: 'sa', city: 'Riyadh', region: 'Middle East', lat: 24.7136, lng: 46.6753, searchRadiusM: 1000 },
  { slug: 'jeddah-corniche', country: 'Saudi Arabia', countryCode: 'sa', city: 'Jeddah', region: 'Middle East', lat: 21.4858, lng: 39.1925, searchRadiusM: 1000 },
  { slug: 'istanbul-sultanahmet', country: 'Turkey', countryCode: 'tr', city: 'Istanbul', region: 'Middle East', lat: 41.0082, lng: 28.9784, searchRadiusM: 500 },
  { slug: 'ankara-centre', country: 'Turkey', countryCode: 'tr', city: 'Ankara', region: 'Middle East', lat: 39.9334, lng: 32.8597, searchRadiusM: 600 },
  { slug: 'izmir-konak', country: 'Turkey', countryCode: 'tr', city: 'Izmir', region: 'Middle East', lat: 38.4192, lng: 27.1287, searchRadiusM: 600 },

  // --- Asia -----------------------------------------------------------------
  { slug: 'tokyo-shibuya', country: 'Japan', countryCode: 'jp', city: 'Tokyo', region: 'Asia', lat: 35.6595, lng: 139.7004, searchRadiusM: 400 },
  { slug: 'osaka-namba', country: 'Japan', countryCode: 'jp', city: 'Osaka', region: 'Asia', lat: 34.6687, lng: 135.5017, searchRadiusM: 400 },
  { slug: 'kyoto-gion', country: 'Japan', countryCode: 'jp', city: 'Kyoto', region: 'Asia', lat: 35.0037, lng: 135.7788, searchRadiusM: 500 },
  { slug: 'seoul-myeongdong', country: 'South Korea', countryCode: 'kr', city: 'Seoul', region: 'Asia', lat: 37.5636, lng: 126.9827, searchRadiusM: 500 },
  { slug: 'busan-centre', country: 'South Korea', countryCode: 'kr', city: 'Busan', region: 'Asia', lat: 35.1796, lng: 129.0756, searchRadiusM: 600 },
  { slug: 'taipei-ximending', country: 'Taiwan', countryCode: 'tw', city: 'Taipei', region: 'Asia', lat: 25.0421, lng: 121.5075, searchRadiusM: 500 },
  { slug: 'hong-kong-central', country: 'Hong Kong', countryCode: 'hk', city: 'Hong Kong', region: 'Asia', lat: 22.2819, lng: 114.1585, searchRadiusM: 500 },
  { slug: 'singapore-marina', country: 'Singapore', countryCode: 'sg', city: 'Singapore', region: 'Asia', lat: 1.2838, lng: 103.8591, searchRadiusM: 500 },
  { slug: 'bangkok-sukhumvit', country: 'Thailand', countryCode: 'th', city: 'Bangkok', region: 'Asia', lat: 13.7379, lng: 100.5601, searchRadiusM: 600 },
  { slug: 'chiang-mai-old-city', country: 'Thailand', countryCode: 'th', city: 'Chiang Mai', region: 'Asia', lat: 18.7883, lng: 98.9853, searchRadiusM: 700 },
  { slug: 'kuala-lumpur-bukit-bintang', country: 'Malaysia', countryCode: 'my', city: 'Kuala Lumpur', region: 'Asia', lat: 3.1466, lng: 101.7113, searchRadiusM: 600 },
  { slug: 'jakarta-centre', country: 'Indonesia', countryCode: 'id', city: 'Jakarta', region: 'Asia', lat: -6.1944, lng: 106.8229, searchRadiusM: 700 },
  { slug: 'bali-ubud', country: 'Indonesia', countryCode: 'id', city: 'Ubud', region: 'Asia', lat: -8.5069, lng: 115.2625, searchRadiusM: 800 },
  { slug: 'manila-intramuros', country: 'Philippines', countryCode: 'ph', city: 'Manila', region: 'Asia', lat: 14.5896, lng: 120.9748, searchRadiusM: 700 },
  { slug: 'hanoi-old-quarter', country: 'Vietnam', countryCode: 'vn', city: 'Hanoi', region: 'Asia', lat: 21.0333, lng: 105.8500, searchRadiusM: 600 },
  { slug: 'ho-chi-minh-district-1', country: 'Vietnam', countryCode: 'vn', city: 'Ho Chi Minh City', region: 'Asia', lat: 10.7769, lng: 106.7009, searchRadiusM: 600 },
  { slug: 'phnom-penh-riverside', country: 'Cambodia', countryCode: 'kh', city: 'Phnom Penh', region: 'Asia', lat: 11.5621, lng: 104.9310, searchRadiusM: 800 },
  { slug: 'delhi-connaught', country: 'India', countryCode: 'in', city: 'New Delhi', region: 'Asia', lat: 28.6315, lng: 77.2167, searchRadiusM: 700 },
  { slug: 'mumbai-colaba', country: 'India', countryCode: 'in', city: 'Mumbai', region: 'Asia', lat: 18.9220, lng: 72.8347, searchRadiusM: 700 },
  { slug: 'bengaluru-centre', country: 'India', countryCode: 'in', city: 'Bengaluru', region: 'Asia', lat: 12.9716, lng: 77.5946, searchRadiusM: 700 },
  { slug: 'kathmandu-thamel', country: 'Nepal', countryCode: 'np', city: 'Kathmandu', region: 'Asia', lat: 27.7154, lng: 85.3123, searchRadiusM: 800 },
  { slug: 'colombo-fort', country: 'Sri Lanka', countryCode: 'lk', city: 'Colombo', region: 'Asia', lat: 6.9344, lng: 79.8428, searchRadiusM: 800 },
  { slug: 'dhaka-centre', country: 'Bangladesh', countryCode: 'bd', city: 'Dhaka', region: 'Asia', lat: 23.8103, lng: 90.4125, searchRadiusM: 900 },
  { slug: 'lahore-centre', country: 'Pakistan', countryCode: 'pk', city: 'Lahore', region: 'Asia', lat: 31.5497, lng: 74.3436, searchRadiusM: 900 },
  { slug: 'almaty-centre', country: 'Kazakhstan', countryCode: 'kz', city: 'Almaty', region: 'Asia', lat: 43.2220, lng: 76.8512, searchRadiusM: 800 },
  { slug: 'tbilisi-old-town', country: 'Georgia', countryCode: 'ge', city: 'Tbilisi', region: 'Asia', lat: 41.6938, lng: 44.8015, searchRadiusM: 700 },
  { slug: 'yerevan-centre', country: 'Armenia', countryCode: 'am', city: 'Yerevan', region: 'Asia', lat: 40.1792, lng: 44.4991, searchRadiusM: 700 },
  { slug: 'baku-old-city', country: 'Azerbaijan', countryCode: 'az', city: 'Baku', region: 'Asia', lat: 40.3667, lng: 49.8352, searchRadiusM: 700 },
  { slug: 'ulaanbaatar-centre', country: 'Mongolia', countryCode: 'mn', city: 'Ulaanbaatar', region: 'Asia', lat: 47.9186, lng: 106.9176, searchRadiusM: 900 },

  // --- Africa ---------------------------------------------------------------
  { slug: 'cairo-downtown', country: 'Egypt', countryCode: 'eg', city: 'Cairo', region: 'Africa', lat: 30.0444, lng: 31.2357, searchRadiusM: 900 },
  { slug: 'alexandria-corniche', country: 'Egypt', countryCode: 'eg', city: 'Alexandria', region: 'Africa', lat: 31.2001, lng: 29.9187, searchRadiusM: 900 },
  { slug: 'marrakesh-medina', country: 'Morocco', countryCode: 'ma', city: 'Marrakesh', region: 'Africa', lat: 31.6295, lng: -7.9811, searchRadiusM: 800 },
  { slug: 'casablanca-centre', country: 'Morocco', countryCode: 'ma', city: 'Casablanca', region: 'Africa', lat: 33.5731, lng: -7.5898, searchRadiusM: 800 },
  { slug: 'tunis-medina', country: 'Tunisia', countryCode: 'tn', city: 'Tunis', region: 'Africa', lat: 36.7992, lng: 10.1706, searchRadiusM: 800 },
  { slug: 'algiers-centre', country: 'Algeria', countryCode: 'dz', city: 'Algiers', region: 'Africa', lat: 36.7538, lng: 3.0588, searchRadiusM: 900 },
  { slug: 'nairobi-cbd', country: 'Kenya', countryCode: 'ke', city: 'Nairobi', region: 'Africa', lat: -1.2864, lng: 36.8172, searchRadiusM: 900 },
  { slug: 'kampala-centre', country: 'Uganda', countryCode: 'ug', city: 'Kampala', region: 'Africa', lat: 0.3476, lng: 32.5825, searchRadiusM: 1000 },
  { slug: 'kigali-centre', country: 'Rwanda', countryCode: 'rw', city: 'Kigali', region: 'Africa', lat: -1.9441, lng: 30.0619, searchRadiusM: 1000 },
  { slug: 'dar-es-salaam-centre', country: 'Tanzania', countryCode: 'tz', city: 'Dar es Salaam', region: 'Africa', lat: -6.7924, lng: 39.2083, searchRadiusM: 1000 },
  { slug: 'addis-ababa-centre', country: 'Ethiopia', countryCode: 'et', city: 'Addis Ababa', region: 'Africa', lat: 9.0192, lng: 38.7525, searchRadiusM: 1000 },
  { slug: 'accra-centre', country: 'Ghana', countryCode: 'gh', city: 'Accra', region: 'Africa', lat: 5.6037, lng: -0.1870, searchRadiusM: 1000 },
  { slug: 'lagos-island', country: 'Nigeria', countryCode: 'ng', city: 'Lagos', region: 'Africa', lat: 6.4541, lng: 3.3947, searchRadiusM: 1000 },
  { slug: 'dakar-centre', country: 'Senegal', countryCode: 'sn', city: 'Dakar', region: 'Africa', lat: 14.7167, lng: -17.4677, searchRadiusM: 1000 },
  { slug: 'cape-town-cbd', country: 'South Africa', countryCode: 'za', city: 'Cape Town', region: 'Africa', lat: -33.9249, lng: 18.4241, searchRadiusM: 700 },
  { slug: 'johannesburg-centre', country: 'South Africa', countryCode: 'za', city: 'Johannesburg', region: 'Africa', lat: -26.2041, lng: 28.0473, searchRadiusM: 800 },
  { slug: 'durban-beachfront', country: 'South Africa', countryCode: 'za', city: 'Durban', region: 'Africa', lat: -29.8587, lng: 31.0218, searchRadiusM: 800 },
  { slug: 'windhoek-centre', country: 'Namibia', countryCode: 'na', city: 'Windhoek', region: 'Africa', lat: -22.5609, lng: 17.0658, searchRadiusM: 1000 },
  { slug: 'gaborone-centre', country: 'Botswana', countryCode: 'bw', city: 'Gaborone', region: 'Africa', lat: -24.6282, lng: 25.9231, searchRadiusM: 1000 },
  { slug: 'antananarivo-centre', country: 'Madagascar', countryCode: 'mg', city: 'Antananarivo', region: 'Africa', lat: -18.8792, lng: 47.5079, searchRadiusM: 1000 },
  { slug: 'port-louis-centre', country: 'Mauritius', countryCode: 'mu', city: 'Port Louis', region: 'Africa', lat: -20.1609, lng: 57.5012, searchRadiusM: 900 },

  // --- North America --------------------------------------------------------
  { slug: 'new-york-midtown', country: 'United States', countryCode: 'us', city: 'New York', region: 'North America', lat: 40.7549, lng: -73.984, searchRadiusM: 400 },
  { slug: 'san-francisco-mission', country: 'United States', countryCode: 'us', city: 'San Francisco', region: 'North America', lat: 37.7599, lng: -122.4148, searchRadiusM: 400 },
  { slug: 'chicago-loop', country: 'United States', countryCode: 'us', city: 'Chicago', region: 'North America', lat: 41.8827, lng: -87.6233, searchRadiusM: 400 },
  { slug: 'seattle-downtown', country: 'United States', countryCode: 'us', city: 'Seattle', region: 'North America', lat: 47.6062, lng: -122.3321, searchRadiusM: 500 },
  { slug: 'austin-downtown', country: 'United States', countryCode: 'us', city: 'Austin', region: 'North America', lat: 30.2672, lng: -97.7431, searchRadiusM: 500 },
  { slug: 'miami-beach', country: 'United States', countryCode: 'us', city: 'Miami', region: 'North America', lat: 25.7907, lng: -80.13, searchRadiusM: 500 },
  { slug: 'denver-downtown', country: 'United States', countryCode: 'us', city: 'Denver', region: 'North America', lat: 39.7392, lng: -104.9903, searchRadiusM: 500 },
  { slug: 'new-orleans-french-quarter', country: 'United States', countryCode: 'us', city: 'New Orleans', region: 'North America', lat: 29.9584, lng: -90.0644, searchRadiusM: 500 },
  { slug: 'toronto-downtown', country: 'Canada', countryCode: 'ca', city: 'Toronto', region: 'North America', lat: 43.6532, lng: -79.3832, searchRadiusM: 500 },
  { slug: 'montreal-vieux', country: 'Canada', countryCode: 'ca', city: 'Montreal', region: 'North America', lat: 45.5019, lng: -73.5674, searchRadiusM: 500 },
  { slug: 'vancouver-downtown', country: 'Canada', countryCode: 'ca', city: 'Vancouver', region: 'North America', lat: 49.2827, lng: -123.1207, searchRadiusM: 500 },
  { slug: 'quebec-city-old', country: 'Canada', countryCode: 'ca', city: 'Quebec City', region: 'North America', lat: 46.8139, lng: -71.208, searchRadiusM: 500 },
  { slug: 'mexico-city-centro', country: 'Mexico', countryCode: 'mx', city: 'Mexico City', region: 'North America', lat: 19.4326, lng: -99.1332, searchRadiusM: 600 },
  { slug: 'guadalajara-centro', country: 'Mexico', countryCode: 'mx', city: 'Guadalajara', region: 'North America', lat: 20.6597, lng: -103.3496, searchRadiusM: 700 },
  { slug: 'merida-centro', country: 'Mexico', countryCode: 'mx', city: 'Merida', region: 'North America', lat: 20.9674, lng: -89.5926, searchRadiusM: 700 },
  { slug: 'guatemala-city-centro', country: 'Guatemala', countryCode: 'gt', city: 'Guatemala City', region: 'North America', lat: 14.6349, lng: -90.5069, searchRadiusM: 900 },
  { slug: 'san-jose-centro', country: 'Costa Rica', countryCode: 'cr', city: 'San Jose', region: 'North America', lat: 9.9281, lng: -84.0907, searchRadiusM: 900 },
  { slug: 'panama-city-centre', country: 'Panama', countryCode: 'pa', city: 'Panama City', region: 'North America', lat: 8.9824, lng: -79.5199, searchRadiusM: 900 },
  { slug: 'havana-vieja', country: 'Cuba', countryCode: 'cu', city: 'Havana', region: 'North America', lat: 23.1367, lng: -82.3589, searchRadiusM: 900 },
  { slug: 'santo-domingo-zona', country: 'Dominican Republic', countryCode: 'do', city: 'Santo Domingo', region: 'North America', lat: 18.4734, lng: -69.8845, searchRadiusM: 900 },

  // --- South America --------------------------------------------------------
  { slug: 'sao-paulo-centro', country: 'Brazil', countryCode: 'br', city: 'Sao Paulo', region: 'South America', lat: -23.5505, lng: -46.6333, searchRadiusM: 600 },
  { slug: 'rio-copacabana', country: 'Brazil', countryCode: 'br', city: 'Rio de Janeiro', region: 'South America', lat: -22.9711, lng: -43.1822, searchRadiusM: 600 },
  { slug: 'brasilia-centre', country: 'Brazil', countryCode: 'br', city: 'Brasilia', region: 'South America', lat: -15.7942, lng: -47.8822, searchRadiusM: 800 },
  { slug: 'salvador-pelourinho', country: 'Brazil', countryCode: 'br', city: 'Salvador', region: 'South America', lat: -12.9714, lng: -38.5014, searchRadiusM: 800 },
  { slug: 'buenos-aires-palermo', country: 'Argentina', countryCode: 'ar', city: 'Buenos Aires', region: 'South America', lat: -34.5885, lng: -58.4257, searchRadiusM: 600 },
  { slug: 'cordoba-centro', country: 'Argentina', countryCode: 'ar', city: 'Cordoba', region: 'South America', lat: -31.4201, lng: -64.1888, searchRadiusM: 800 },
  { slug: 'santiago-centro', country: 'Chile', countryCode: 'cl', city: 'Santiago', region: 'South America', lat: -33.4489, lng: -70.6693, searchRadiusM: 700 },
  { slug: 'valparaiso-centre', country: 'Chile', countryCode: 'cl', city: 'Valparaiso', region: 'South America', lat: -33.0472, lng: -71.6127, searchRadiusM: 800 },
  { slug: 'lima-miraflores', country: 'Peru', countryCode: 'pe', city: 'Lima', region: 'South America', lat: -12.1211, lng: -77.03, searchRadiusM: 700 },
  { slug: 'cusco-centro', country: 'Peru', countryCode: 'pe', city: 'Cusco', region: 'South America', lat: -13.5183, lng: -71.9781, searchRadiusM: 800 },
  { slug: 'bogota-candelaria', country: 'Colombia', countryCode: 'co', city: 'Bogota', region: 'South America', lat: 4.5981, lng: -74.0758, searchRadiusM: 700 },
  { slug: 'medellin-centro', country: 'Colombia', countryCode: 'co', city: 'Medellin', region: 'South America', lat: 6.2442, lng: -75.5812, searchRadiusM: 800 },
  { slug: 'quito-centro', country: 'Ecuador', countryCode: 'ec', city: 'Quito', region: 'South America', lat: -0.1807, lng: -78.4678, searchRadiusM: 800 },
  { slug: 'montevideo-centro', country: 'Uruguay', countryCode: 'uy', city: 'Montevideo', region: 'South America', lat: -34.9011, lng: -56.1645, searchRadiusM: 800 },
  { slug: 'la-paz-centre', country: 'Bolivia', countryCode: 'bo', city: 'La Paz', region: 'South America', lat: -16.4897, lng: -68.1193, searchRadiusM: 900 },
  { slug: 'asuncion-centre', country: 'Paraguay', countryCode: 'py', city: 'Asuncion', region: 'South America', lat: -25.2637, lng: -57.5759, searchRadiusM: 900 },

  // --- Oceania --------------------------------------------------------------
  { slug: 'sydney-cbd', country: 'Australia', countryCode: 'au', city: 'Sydney', region: 'Oceania', lat: -33.8688, lng: 151.2093, searchRadiusM: 500 },
  { slug: 'melbourne-cbd', country: 'Australia', countryCode: 'au', city: 'Melbourne', region: 'Oceania', lat: -37.8136, lng: 144.9631, searchRadiusM: 500 },
  { slug: 'brisbane-cbd', country: 'Australia', countryCode: 'au', city: 'Brisbane', region: 'Oceania', lat: -27.4698, lng: 153.0251, searchRadiusM: 600 },
  { slug: 'perth-cbd', country: 'Australia', countryCode: 'au', city: 'Perth', region: 'Oceania', lat: -31.9523, lng: 115.8613, searchRadiusM: 600 },
  { slug: 'adelaide-cbd', country: 'Australia', countryCode: 'au', city: 'Adelaide', region: 'Oceania', lat: -34.9285, lng: 138.6007, searchRadiusM: 600 },
  { slug: 'auckland-cbd', country: 'New Zealand', countryCode: 'nz', city: 'Auckland', region: 'Oceania', lat: -36.8485, lng: 174.7633, searchRadiusM: 600 },
  { slug: 'wellington-cbd', country: 'New Zealand', countryCode: 'nz', city: 'Wellington', region: 'Oceania', lat: -41.2866, lng: 174.7756, searchRadiusM: 600 },
  { slug: 'christchurch-centre', country: 'New Zealand', countryCode: 'nz', city: 'Christchurch', region: 'Oceania', lat: -43.5321, lng: 172.6362, searchRadiusM: 600 },
  { slug: 'suva-centre', country: 'Fiji', countryCode: 'fj', city: 'Suva', region: 'Oceania', lat: -18.1416, lng: 178.4419, searchRadiusM: 1000 },
  { slug: 'port-moresby-centre', country: 'Papua New Guinea', countryCode: 'pg', city: 'Port Moresby', region: 'Oceania', lat: -9.4438, lng: 147.1803, searchRadiusM: 1000 },
  { slug: 'noumea-centre', country: 'New Caledonia', countryCode: 'nc', city: 'Noumea', region: 'Oceania', lat: -22.2758, lng: 166.458, searchRadiusM: 1000 },
] as const;

/** Rough coverage report, used by the seeding script's summary output. */
export function seedCountsByRegion(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const seed of STREET_LOCATION_SEEDS) {
    counts[seed.region] = (counts[seed.region] ?? 0) + 1;
  }
  return counts;
}
