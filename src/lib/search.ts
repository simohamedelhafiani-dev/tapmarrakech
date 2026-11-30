/**
 * Builds a value usable inside a PostgREST `.or()` ilike filter.
 * The value is double-quoted so spaces, commas, dots and parentheses typed by the user
 * do not break the filter syntax (an unquoted space or comma made the whole search fail).
 */
export function ilikePattern(query: string): string {
  const cleaned = query
    .replace(/["\\]/g, ' ')
    .replace(/[%_*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `"%${cleaned}%"`;
}

export type SearchLabels = {
  establishment: string;
  customer: string;
  loyaltyCustomer: string;
  review: string;
  searching: string;
  empty: string;
};

export function getSearchLabels(language: 'fr' | 'en' | 'ar'): SearchLabels {
  if (language === 'en') {
    return { establishment: 'Establishment', customer: 'Customer', loyaltyCustomer: 'Loyalty customer', review: 'Customer review', searching: 'Searching…', empty: 'No results.' };
  }
  if (language === 'ar') {
    return { establishment: 'مؤسسة', customer: 'عميل', loyaltyCustomer: 'عميل الولاء', review: 'تقييم عميل', searching: 'جارٍ البحث…', empty: 'لا توجد نتائج.' };
  }
  return { establishment: 'Établissement', customer: 'Client', loyaltyCustomer: 'Client fidélité', review: 'Avis client', searching: 'Recherche…', empty: 'Aucun résultat.' };
}
