/**
 * Country dataset for Stage 1.
 *
 * This is the single source of truth. `npm run gen:seed` reads this file and
 * emits the SQL seed migration, so the database and the client can never
 * disagree about which countries exist.
 *
 * Coordinates are approximate population-weighted centroids rather than pure
 * geometric centroids. That matters for scoring fairness: the geometric centre
 * of Norway sits in an empty valley, while everyone thinks of Oslo. Guessing
 * "where the country is" should reward pointing at where the country's mass
 * actually is.
 *
 * `difficulty` drives the fair-selection weighting:
 *   1 = widely recognised   2 = moderately known   3 = obscure
 *
 * Storing this locally rather than calling a countries API is deliberate: it
 * is static data, it costs nothing, it works offline, and it never rate-limits
 * a match mid-round.
 */

export type Region =
  | 'Africa'
  | 'Asia'
  | 'Europe'
  | 'North America'
  | 'South America'
  | 'Oceania'
  | 'Middle East';

export interface Country {
  /** ISO 3166-1 alpha-2, lowercase - matches the flag sprite naming. */
  code: string;
  name: string;
  lat: number;
  lng: number;
  region: Region;
  difficulty: 1 | 2 | 3;
}

export const COUNTRIES: readonly Country[] = [
  // --- Europe ---------------------------------------------------------------
  { code: 'gb', name: 'United Kingdom', lat: 52.5, lng: -1.5, region: 'Europe', difficulty: 1 },
  { code: 'ie', name: 'Ireland', lat: 53.2, lng: -7.8, region: 'Europe', difficulty: 1 },
  { code: 'fr', name: 'France', lat: 46.6, lng: 2.4, region: 'Europe', difficulty: 1 },
  { code: 'es', name: 'Spain', lat: 40.3, lng: -3.7, region: 'Europe', difficulty: 1 },
  { code: 'pt', name: 'Portugal', lat: 39.6, lng: -8.4, region: 'Europe', difficulty: 1 },
  { code: 'de', name: 'Germany', lat: 51.1, lng: 10.2, region: 'Europe', difficulty: 1 },
  { code: 'it', name: 'Italy', lat: 42.8, lng: 12.6, region: 'Europe', difficulty: 1 },
  { code: 'nl', name: 'Netherlands', lat: 52.2, lng: 5.4, region: 'Europe', difficulty: 1 },
  { code: 'be', name: 'Belgium', lat: 50.7, lng: 4.6, region: 'Europe', difficulty: 1 },
  { code: 'lu', name: 'Luxembourg', lat: 49.8, lng: 6.1, region: 'Europe', difficulty: 2 },
  { code: 'ch', name: 'Switzerland', lat: 46.8, lng: 8.2, region: 'Europe', difficulty: 1 },
  { code: 'at', name: 'Austria', lat: 47.6, lng: 14.1, region: 'Europe', difficulty: 1 },
  { code: 'pl', name: 'Poland', lat: 52.1, lng: 19.4, region: 'Europe', difficulty: 1 },
  { code: 'cz', name: 'Czechia', lat: 49.8, lng: 15.3, region: 'Europe', difficulty: 2 },
  { code: 'sk', name: 'Slovakia', lat: 48.7, lng: 19.5, region: 'Europe', difficulty: 2 },
  { code: 'hu', name: 'Hungary', lat: 47.2, lng: 19.4, region: 'Europe', difficulty: 2 },
  { code: 'ro', name: 'Romania', lat: 45.9, lng: 25.0, region: 'Europe', difficulty: 2 },
  { code: 'bg', name: 'Bulgaria', lat: 42.7, lng: 25.3, region: 'Europe', difficulty: 2 },
  { code: 'gr', name: 'Greece', lat: 39.1, lng: 22.5, region: 'Europe', difficulty: 1 },
  { code: 'hr', name: 'Croatia', lat: 45.3, lng: 16.4, region: 'Europe', difficulty: 2 },
  { code: 'si', name: 'Slovenia', lat: 46.1, lng: 14.8, region: 'Europe', difficulty: 2 },
  { code: 'ba', name: 'Bosnia and Herzegovina', lat: 44.0, lng: 17.9, region: 'Europe', difficulty: 2 },
  { code: 'rs', name: 'Serbia', lat: 44.1, lng: 20.8, region: 'Europe', difficulty: 2 },
  { code: 'me', name: 'Montenegro', lat: 42.8, lng: 19.3, region: 'Europe', difficulty: 3 },
  { code: 'mk', name: 'North Macedonia', lat: 41.6, lng: 21.7, region: 'Europe', difficulty: 3 },
  { code: 'al', name: 'Albania', lat: 41.1, lng: 20.1, region: 'Europe', difficulty: 2 },
  { code: 'xk', name: 'Kosovo', lat: 42.6, lng: 20.9, region: 'Europe', difficulty: 3 },
  { code: 'dk', name: 'Denmark', lat: 55.9, lng: 10.0, region: 'Europe', difficulty: 1 },
  { code: 'se', name: 'Sweden', lat: 60.0, lng: 15.5, region: 'Europe', difficulty: 1 },
  { code: 'no', name: 'Norway', lat: 61.0, lng: 9.5, region: 'Europe', difficulty: 1 },
  { code: 'fi', name: 'Finland', lat: 62.5, lng: 25.5, region: 'Europe', difficulty: 1 },
  { code: 'is', name: 'Iceland', lat: 64.9, lng: -18.6, region: 'Europe', difficulty: 1 },
  { code: 'ee', name: 'Estonia', lat: 58.7, lng: 25.5, region: 'Europe', difficulty: 2 },
  { code: 'lv', name: 'Latvia', lat: 56.9, lng: 24.9, region: 'Europe', difficulty: 2 },
  { code: 'lt', name: 'Lithuania', lat: 55.2, lng: 23.9, region: 'Europe', difficulty: 2 },
  { code: 'by', name: 'Belarus', lat: 53.7, lng: 27.9, region: 'Europe', difficulty: 2 },
  { code: 'ua', name: 'Ukraine', lat: 49.3, lng: 31.4, region: 'Europe', difficulty: 1 },
  { code: 'md', name: 'Moldova', lat: 47.2, lng: 28.5, region: 'Europe', difficulty: 3 },
  { code: 'ru', name: 'Russia', lat: 55.8, lng: 44.0, region: 'Europe', difficulty: 1 },
  { code: 'mt', name: 'Malta', lat: 35.9, lng: 14.4, region: 'Europe', difficulty: 2 },
  { code: 'cy', name: 'Cyprus', lat: 35.1, lng: 33.3, region: 'Europe', difficulty: 2 },
  { code: 'ad', name: 'Andorra', lat: 42.5, lng: 1.6, region: 'Europe', difficulty: 3 },
  // Monaco is deliberately excluded. Its flag is a red-over-white bicolour
  // that renders identically to Indonesia's at any size the game displays -
  // the only differences are a hair of red hue and an aspect ratio we
  // normalise away. The two are ~11,000km apart, so the round becomes a coin
  // flip that costs a team the match. Re-add it here (and flip is_active in
  // 0006_data_fixes.sql) if you would rather keep the country and accept that.
  { code: 'sm', name: 'San Marino', lat: 43.9, lng: 12.5, region: 'Europe', difficulty: 3 },
  { code: 'li', name: 'Liechtenstein', lat: 47.2, lng: 9.6, region: 'Europe', difficulty: 3 },
  { code: 'va', name: 'Vatican City', lat: 41.9, lng: 12.5, region: 'Europe', difficulty: 3 },

  // --- Middle East ----------------------------------------------------------
  { code: 'jo', name: 'Jordan', lat: 31.6, lng: 36.2, region: 'Middle East', difficulty: 2 },
  { code: 'il', name: 'Israel', lat: 31.5, lng: 34.9, region: 'Middle East', difficulty: 1 },
  { code: 'ps', name: 'Palestine', lat: 31.9, lng: 35.2, region: 'Middle East', difficulty: 2 },
  { code: 'lb', name: 'Lebanon', lat: 33.9, lng: 35.9, region: 'Middle East', difficulty: 2 },
  { code: 'sy', name: 'Syria', lat: 34.8, lng: 38.0, region: 'Middle East', difficulty: 2 },
  { code: 'iq', name: 'Iraq', lat: 33.2, lng: 43.7, region: 'Middle East', difficulty: 1 },
  { code: 'ir', name: 'Iran', lat: 32.4, lng: 53.7, region: 'Middle East', difficulty: 1 },
  { code: 'sa', name: 'Saudi Arabia', lat: 24.1, lng: 45.1, region: 'Middle East', difficulty: 1 },
  { code: 'ae', name: 'United Arab Emirates', lat: 24.4, lng: 54.4, region: 'Middle East', difficulty: 1 },
  { code: 'qa', name: 'Qatar', lat: 25.3, lng: 51.2, region: 'Middle East', difficulty: 2 },
  { code: 'bh', name: 'Bahrain', lat: 26.1, lng: 50.6, region: 'Middle East', difficulty: 3 },
  { code: 'kw', name: 'Kuwait', lat: 29.4, lng: 47.6, region: 'Middle East', difficulty: 2 },
  { code: 'om', name: 'Oman', lat: 22.0, lng: 57.3, region: 'Middle East', difficulty: 2 },
  { code: 'ye', name: 'Yemen', lat: 15.4, lng: 45.5, region: 'Middle East', difficulty: 2 },
  { code: 'tr', name: 'Turkey', lat: 39.2, lng: 33.5, region: 'Middle East', difficulty: 1 },

  // --- Asia -----------------------------------------------------------------
  { code: 'cn', name: 'China', lat: 34.5, lng: 108.5, region: 'Asia', difficulty: 1 },
  { code: 'jp', name: 'Japan', lat: 36.0, lng: 138.3, region: 'Asia', difficulty: 1 },
  { code: 'kr', name: 'South Korea', lat: 36.6, lng: 127.9, region: 'Asia', difficulty: 1 },
  { code: 'kp', name: 'North Korea', lat: 39.5, lng: 126.9, region: 'Asia', difficulty: 2 },
  { code: 'mn', name: 'Mongolia', lat: 46.9, lng: 104.5, region: 'Asia', difficulty: 2 },
  { code: 'tw', name: 'Taiwan', lat: 23.8, lng: 121.0, region: 'Asia', difficulty: 2 },
  { code: 'hk', name: 'Hong Kong', lat: 22.3, lng: 114.2, region: 'Asia', difficulty: 2 },
  { code: 'in', name: 'India', lat: 22.4, lng: 78.9, region: 'Asia', difficulty: 1 },
  { code: 'pk', name: 'Pakistan', lat: 30.4, lng: 70.5, region: 'Asia', difficulty: 1 },
  { code: 'bd', name: 'Bangladesh', lat: 23.8, lng: 90.3, region: 'Asia', difficulty: 2 },
  { code: 'lk', name: 'Sri Lanka', lat: 7.5, lng: 80.7, region: 'Asia', difficulty: 2 },
  { code: 'np', name: 'Nepal', lat: 28.2, lng: 84.3, region: 'Asia', difficulty: 2 },
  { code: 'bt', name: 'Bhutan', lat: 27.4, lng: 90.4, region: 'Asia', difficulty: 3 },
  { code: 'mv', name: 'Maldives', lat: 3.2, lng: 73.2, region: 'Asia', difficulty: 3 },
  { code: 'af', name: 'Afghanistan', lat: 34.0, lng: 66.5, region: 'Asia', difficulty: 2 },
  { code: 'kz', name: 'Kazakhstan', lat: 48.5, lng: 68.5, region: 'Asia', difficulty: 2 },
  { code: 'uz', name: 'Uzbekistan', lat: 41.3, lng: 64.6, region: 'Asia', difficulty: 2 },
  { code: 'tm', name: 'Turkmenistan', lat: 39.0, lng: 59.0, region: 'Asia', difficulty: 3 },
  { code: 'kg', name: 'Kyrgyzstan', lat: 41.4, lng: 74.6, region: 'Asia', difficulty: 3 },
  { code: 'tj', name: 'Tajikistan', lat: 38.7, lng: 70.0, region: 'Asia', difficulty: 3 },
  { code: 'az', name: 'Azerbaijan', lat: 40.3, lng: 48.0, region: 'Asia', difficulty: 2 },
  { code: 'am', name: 'Armenia', lat: 40.2, lng: 44.9, region: 'Asia', difficulty: 2 },
  { code: 'ge', name: 'Georgia', lat: 42.0, lng: 43.6, region: 'Asia', difficulty: 2 },
  { code: 'th', name: 'Thailand', lat: 14.5, lng: 101.0, region: 'Asia', difficulty: 1 },
  { code: 'vn', name: 'Vietnam', lat: 16.5, lng: 106.9, region: 'Asia', difficulty: 1 },
  { code: 'kh', name: 'Cambodia', lat: 12.6, lng: 104.9, region: 'Asia', difficulty: 2 },
  { code: 'la', name: 'Laos', lat: 19.0, lng: 102.6, region: 'Asia', difficulty: 3 },
  { code: 'mm', name: 'Myanmar', lat: 20.5, lng: 96.3, region: 'Asia', difficulty: 2 },
  { code: 'my', name: 'Malaysia', lat: 3.9, lng: 102.3, region: 'Asia', difficulty: 1 },
  { code: 'sg', name: 'Singapore', lat: 1.35, lng: 103.8, region: 'Asia', difficulty: 1 },
  { code: 'id', name: 'Indonesia', lat: -6.5, lng: 110.0, region: 'Asia', difficulty: 1 },
  { code: 'bn', name: 'Brunei', lat: 4.5, lng: 114.7, region: 'Asia', difficulty: 3 },
  { code: 'ph', name: 'Philippines', lat: 13.5, lng: 122.4, region: 'Asia', difficulty: 1 },
  { code: 'tl', name: 'Timor-Leste', lat: -8.8, lng: 125.9, region: 'Asia', difficulty: 3 },

  // --- Africa ---------------------------------------------------------------
  { code: 'eg', name: 'Egypt', lat: 27.5, lng: 30.8, region: 'Africa', difficulty: 1 },
  { code: 'ly', name: 'Libya', lat: 27.5, lng: 17.5, region: 'Africa', difficulty: 2 },
  { code: 'tn', name: 'Tunisia', lat: 35.5, lng: 9.8, region: 'Africa', difficulty: 2 },
  { code: 'dz', name: 'Algeria', lat: 30.5, lng: 2.9, region: 'Africa', difficulty: 2 },
  { code: 'ma', name: 'Morocco', lat: 32.2, lng: -6.5, region: 'Africa', difficulty: 1 },
  { code: 'mr', name: 'Mauritania', lat: 19.5, lng: -11.5, region: 'Africa', difficulty: 3 },
  { code: 'ml', name: 'Mali', lat: 16.5, lng: -3.5, region: 'Africa', difficulty: 2 },
  { code: 'ne', name: 'Niger', lat: 16.5, lng: 9.0, region: 'Africa', difficulty: 3 },
  { code: 'td', name: 'Chad', lat: 14.5, lng: 18.5, region: 'Africa', difficulty: 3 },
  { code: 'sd', name: 'Sudan', lat: 14.5, lng: 30.5, region: 'Africa', difficulty: 2 },
  { code: 'ss', name: 'South Sudan', lat: 7.3, lng: 30.3, region: 'Africa', difficulty: 3 },
  { code: 'er', name: 'Eritrea', lat: 15.4, lng: 39.0, region: 'Africa', difficulty: 3 },
  { code: 'dj', name: 'Djibouti', lat: 11.7, lng: 42.8, region: 'Africa', difficulty: 3 },
  { code: 'et', name: 'Ethiopia', lat: 9.5, lng: 39.5, region: 'Africa', difficulty: 2 },
  { code: 'so', name: 'Somalia', lat: 5.5, lng: 46.0, region: 'Africa', difficulty: 2 },
  { code: 'ke', name: 'Kenya', lat: -0.4, lng: 37.5, region: 'Africa', difficulty: 1 },
  { code: 'ug', name: 'Uganda', lat: 1.2, lng: 32.4, region: 'Africa', difficulty: 2 },
  { code: 'rw', name: 'Rwanda', lat: -1.9, lng: 29.9, region: 'Africa', difficulty: 2 },
  { code: 'bi', name: 'Burundi', lat: -3.4, lng: 29.9, region: 'Africa', difficulty: 3 },
  { code: 'tz', name: 'Tanzania', lat: -6.4, lng: 35.2, region: 'Africa', difficulty: 2 },
  { code: 'cd', name: 'DR Congo', lat: -3.4, lng: 23.6, region: 'Africa', difficulty: 2 },
  { code: 'cg', name: 'Republic of the Congo', lat: -1.5, lng: 15.5, region: 'Africa', difficulty: 3 },
  { code: 'cf', name: 'Central African Republic', lat: 6.6, lng: 20.5, region: 'Africa', difficulty: 3 },
  { code: 'cm', name: 'Cameroon', lat: 5.7, lng: 12.0, region: 'Africa', difficulty: 2 },
  { code: 'ng', name: 'Nigeria', lat: 9.1, lng: 8.0, region: 'Africa', difficulty: 1 },
  { code: 'gh', name: 'Ghana', lat: 7.9, lng: -1.1, region: 'Africa', difficulty: 2 },
  { code: 'ci', name: "Cote d'Ivoire", lat: 7.0, lng: -5.5, region: 'Africa', difficulty: 2 },
  { code: 'bf', name: 'Burkina Faso', lat: 12.3, lng: -1.6, region: 'Africa', difficulty: 3 },
  { code: 'tg', name: 'Togo', lat: 8.6, lng: 1.0, region: 'Africa', difficulty: 3 },
  { code: 'bj', name: 'Benin', lat: 9.4, lng: 2.4, region: 'Africa', difficulty: 3 },
  { code: 'sn', name: 'Senegal', lat: 14.5, lng: -14.5, region: 'Africa', difficulty: 2 },
  { code: 'gm', name: 'Gambia', lat: 13.4, lng: -15.4, region: 'Africa', difficulty: 3 },
  { code: 'gn', name: 'Guinea', lat: 10.4, lng: -11.0, region: 'Africa', difficulty: 3 },
  { code: 'gw', name: 'Guinea-Bissau', lat: 12.0, lng: -15.0, region: 'Africa', difficulty: 3 },
  { code: 'sl', name: 'Sierra Leone', lat: 8.5, lng: -11.8, region: 'Africa', difficulty: 3 },
  { code: 'lr', name: 'Liberia', lat: 6.5, lng: -9.4, region: 'Africa', difficulty: 3 },
  { code: 'ga', name: 'Gabon', lat: -0.8, lng: 11.6, region: 'Africa', difficulty: 3 },
  { code: 'gq', name: 'Equatorial Guinea', lat: 1.6, lng: 10.5, region: 'Africa', difficulty: 3 },
  { code: 'ao', name: 'Angola', lat: -12.3, lng: 17.9, region: 'Africa', difficulty: 2 },
  { code: 'zm', name: 'Zambia', lat: -14.4, lng: 27.9, region: 'Africa', difficulty: 2 },
  { code: 'mw', name: 'Malawi', lat: -13.5, lng: 34.0, region: 'Africa', difficulty: 3 },
  { code: 'mz', name: 'Mozambique', lat: -18.0, lng: 35.0, region: 'Africa', difficulty: 2 },
  { code: 'zw', name: 'Zimbabwe', lat: -19.0, lng: 29.9, region: 'Africa', difficulty: 2 },
  { code: 'bw', name: 'Botswana', lat: -22.2, lng: 24.7, region: 'Africa', difficulty: 2 },
  { code: 'na', name: 'Namibia', lat: -22.5, lng: 17.5, region: 'Africa', difficulty: 2 },
  { code: 'za', name: 'South Africa', lat: -29.0, lng: 25.1, region: 'Africa', difficulty: 1 },
  { code: 'ls', name: 'Lesotho', lat: -29.6, lng: 28.2, region: 'Africa', difficulty: 3 },
  { code: 'sz', name: 'Eswatini', lat: -26.5, lng: 31.5, region: 'Africa', difficulty: 3 },
  { code: 'mg', name: 'Madagascar', lat: -19.4, lng: 46.9, region: 'Africa', difficulty: 2 },
  { code: 'mu', name: 'Mauritius', lat: -20.3, lng: 57.6, region: 'Africa', difficulty: 3 },
  { code: 'cv', name: 'Cabo Verde', lat: 15.1, lng: -23.6, region: 'Africa', difficulty: 3 },

  // --- North America --------------------------------------------------------
  { code: 'us', name: 'United States', lat: 39.0, lng: -95.7, region: 'North America', difficulty: 1 },
  { code: 'ca', name: 'Canada', lat: 52.0, lng: -95.0, region: 'North America', difficulty: 1 },
  { code: 'mx', name: 'Mexico', lat: 22.5, lng: -101.5, region: 'North America', difficulty: 1 },
  { code: 'gt', name: 'Guatemala', lat: 15.0, lng: -90.3, region: 'North America', difficulty: 2 },
  { code: 'bz', name: 'Belize', lat: 17.2, lng: -88.7, region: 'North America', difficulty: 3 },
  { code: 'sv', name: 'El Salvador', lat: 13.8, lng: -88.9, region: 'North America', difficulty: 3 },
  { code: 'hn', name: 'Honduras', lat: 14.8, lng: -86.8, region: 'North America', difficulty: 3 },
  { code: 'ni', name: 'Nicaragua', lat: 12.9, lng: -85.2, region: 'North America', difficulty: 3 },
  { code: 'cr', name: 'Costa Rica', lat: 9.9, lng: -84.0, region: 'North America', difficulty: 2 },
  { code: 'pa', name: 'Panama', lat: 8.6, lng: -80.1, region: 'North America', difficulty: 2 },
  { code: 'cu', name: 'Cuba', lat: 21.8, lng: -78.9, region: 'North America', difficulty: 1 },
  { code: 'jm', name: 'Jamaica', lat: 18.1, lng: -77.3, region: 'North America', difficulty: 2 },
  { code: 'ht', name: 'Haiti', lat: 19.0, lng: -72.6, region: 'North America', difficulty: 2 },
  { code: 'do', name: 'Dominican Republic', lat: 18.8, lng: -70.4, region: 'North America', difficulty: 2 },
  { code: 'bs', name: 'Bahamas', lat: 24.5, lng: -77.5, region: 'North America', difficulty: 3 },
  { code: 'tt', name: 'Trinidad and Tobago', lat: 10.5, lng: -61.3, region: 'North America', difficulty: 3 },
  { code: 'bb', name: 'Barbados', lat: 13.2, lng: -59.5, region: 'North America', difficulty: 3 },

  // --- South America --------------------------------------------------------
  { code: 'br', name: 'Brazil', lat: -12.5, lng: -47.0, region: 'South America', difficulty: 1 },
  { code: 'ar', name: 'Argentina', lat: -34.0, lng: -63.6, region: 'South America', difficulty: 1 },
  { code: 'cl', name: 'Chile', lat: -34.5, lng: -71.2, region: 'South America', difficulty: 1 },
  { code: 'pe', name: 'Peru', lat: -11.0, lng: -76.0, region: 'South America', difficulty: 1 },
  { code: 'co', name: 'Colombia', lat: 4.6, lng: -74.3, region: 'South America', difficulty: 1 },
  { code: 've', name: 'Venezuela', lat: 8.5, lng: -66.6, region: 'South America', difficulty: 2 },
  { code: 'ec', name: 'Ecuador', lat: -1.5, lng: -78.5, region: 'South America', difficulty: 2 },
  { code: 'bo', name: 'Bolivia', lat: -17.0, lng: -65.0, region: 'South America', difficulty: 2 },
  { code: 'py', name: 'Paraguay', lat: -24.5, lng: -57.5, region: 'South America', difficulty: 2 },
  { code: 'uy', name: 'Uruguay', lat: -33.0, lng: -56.0, region: 'South America', difficulty: 2 },
  { code: 'gy', name: 'Guyana', lat: 6.0, lng: -58.6, region: 'South America', difficulty: 3 },
  { code: 'sr', name: 'Suriname', lat: 5.0, lng: -55.5, region: 'South America', difficulty: 3 },

  // --- Oceania --------------------------------------------------------------
  { code: 'au', name: 'Australia', lat: -28.0, lng: 141.0, region: 'Oceania', difficulty: 1 },
  { code: 'nz', name: 'New Zealand', lat: -41.0, lng: 173.5, region: 'Oceania', difficulty: 1 },
  { code: 'pg', name: 'Papua New Guinea', lat: -6.5, lng: 146.0, region: 'Oceania', difficulty: 2 },
  { code: 'fj', name: 'Fiji', lat: -17.8, lng: 178.0, region: 'Oceania', difficulty: 2 },
  { code: 'sb', name: 'Solomon Islands', lat: -9.6, lng: 160.2, region: 'Oceania', difficulty: 3 },
  { code: 'vu', name: 'Vanuatu', lat: -16.5, lng: 168.2, region: 'Oceania', difficulty: 3 },
  { code: 'ws', name: 'Samoa', lat: -13.8, lng: -172.1, region: 'Oceania', difficulty: 3 },
  { code: 'to', name: 'Tonga', lat: -21.2, lng: -175.2, region: 'Oceania', difficulty: 3 },
  { code: 'pw', name: 'Palau', lat: 7.5, lng: 134.6, region: 'Oceania', difficulty: 3 },
  { code: 'nc', name: 'New Caledonia', lat: -21.3, lng: 165.6, region: 'Oceania', difficulty: 3 },
] as const;

/** Fast lookup by ISO code. */
export const COUNTRY_BY_CODE: ReadonlyMap<string, Country> = new Map(
  COUNTRIES.map((c) => [c.code, c]),
);

export function getCountry(code: string): Country | undefined {
  return COUNTRY_BY_CODE.get(code.toLowerCase());
}

export const REGIONS: readonly Region[] = [
  'Africa',
  'Asia',
  'Europe',
  'Middle East',
  'North America',
  'South America',
  'Oceania',
];

/**
 * Turn an ISO 3166-1 alpha-2 code into its flag emoji by mapping each letter
 * to its regional indicator symbol.
 *
 * Used only as a fallback and for text contexts (page titles, share text).
 * The actual in-game flag is an SVG, because Windows browsers famously refuse
 * to render flag emoji and would show "JO" instead of Jordan's flag.
 */
export function flagEmoji(code: string): string {
  const upper = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '🏳️';
  const A = 0x1f1e6;
  return String.fromCodePoint(
    A + (upper.charCodeAt(0) - 65),
    A + (upper.charCodeAt(1) - 65),
  );
}
