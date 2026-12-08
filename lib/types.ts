export interface Part {
  id: string;
  /** Fortlaufende Nummer innerhalb des Modells, z. B. 10 */
  number?: number;
  /** Vollständige Teilenummer, z. B. "3.10" */
  code?: string;
  name: string;
  name_en?: string;
  name_pl?: string;
  description: string;
  description_en?: string;
  description_pl?: string;
  image: string;
  price?: string;
}

export interface Model {
  id: string;
  /** Feste Modellnummer, z. B. 3 */
  number?: number;
  brand: string;
  designation: string;
  description: string;
  description_en?: string;
  description_pl?: string;
  parts: Part[];
}

export interface Category {
  id: string;
  name: string;
  name_en?: string;
  name_pl?: string;
  description: string;
  description_en?: string;
  description_pl?: string;
  models: Model[];
}

export interface Catalog {
  categories: Category[];
}

export interface ContactFormData {
  name: string;
  email: string;
  message: string;
}

// Helper type for locale
export type Locale = 'de' | 'en' | 'pl';
