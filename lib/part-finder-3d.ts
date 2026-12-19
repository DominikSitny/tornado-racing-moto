import type { Locale } from './types';

/**
 * 3D-Teilefinder (Speedway-Motorrad mit GM-500-Motor).
 * Das Modell (public/models/gm500-teilefinder.glb) enthält jedes Teil als eigenes, benanntes Objekt.
 * Hier steht, welche Katalog-Teile (IDs aus der Datenbank) zu welchem 3D-Teil gehören.
 * Quelle: tornado-3d-teilefinder/teile-mapping.json – Anleitung zum Ändern: assets-3d/README.md
 */

export const FINDER_CATEGORY = 'speedway';
export const FINDER_MODEL = 'gm-500';
export const FINDER_MODEL_URL = '/models/gm500-teilefinder.glb';

/** 3D-Teil → Katalog-Teile (Teil-IDs im Modell GM 500) */
export const PRODUCTS_BY_PART: Record<string, string[]> = {
  einlassventile: ['4-5-einlassventile-stahl-nitriert', '4-7-titan-einlassventil-35-6-mm'],
  auslassventile: ['4-6-auslassventile-stahl-nitriert', '4-8-titan-auslassventil-30-6-mm'],
  ventilfedern: ['4-2-ventilfedern-kaufmann', '4-3-ventilfedern-hqs2-hqs2-plus', '4-4-ventilfedern-hqs1'],
  federteller: ['4-14-federteller-5-mm-fuer-hqs1-hqs2', '4-15-federteller-6-mm', '4-16-titan-federteller'],
  ventilkeile: ['4-13-ventilkeile-5-6-mm'],
  federunterlegscheiben: ['4-17-federunterlegscheiben-4-5-5-0-5-5-mm', '4-12-ventil-unterlegscheibe-5-mm'],
  ventilfuehrungen: ['4-18-ventilfuehrung-5-mm'],
  ventilschaftdichtungen: ['4-19-ventilschaftdichtung-5-6-mm'],
  ventilsitzringe: ['4-21-ventilsitzring-einlass', '4-22-ventilsitzring-auslass'],
  ventiltrieb: ['4-9-ventiltrieb-satz-5-mm'],
  nockenwelle: ['4-10-tornado-nockenwellen'],
  steuerkette: ['4-11-verstaerkte-steuerkette-124l-128l'],
  kolben: ['4-23-cp-kolben-komplett-mit-bodenbeschichtung', '4-24-woessner-kolben-komplett'],
  kolbenbolzen: ['4-20-titan-kolbenbolzen'],
  zylinderdichtung: ['4-25-zylinderdichtung'],
  zylinder: ['4-26-zylinderueberholung-nikasil'],
  pleuel: ['4-27-carrillo-pleuel'],
  lager: ['4-28-versilbertes-lager-tornado'],
  hubzapfen: ['4-29-hubzapfen-tornado-massiv'],
  kurbelwangen: ['4-31-kurbelwangen'],
  kupplungsscheiben: ['4-30-kupplungsscheiben'],
  zuendung: ['4-32-pvl-digitalzuendung-2-kennfelder', '4-33-pvl-analogzuendung'],
  zuendkerze: ['4-34-zuendkerze-ngk'],
  vergaser: ['4-35-vergaser-blixt'],
  oeldeckel: ['4-36-motoroel-olfino'],
  kurbelgehaeuse: ['4-1-tuning-kit-gm-500'],
};

/** Umgekehrt: Katalog-Teil → 3D-Teil (für „In 3D ansehen“ auf der Teileseite) */
export function partKeyForProduct(categoryId: string, modelId: string, partId: string): string | null {
  if (categoryId !== FINDER_CATEGORY || modelId !== FINDER_MODEL) return null;
  for (const [key, ids] of Object.entries(PRODUCTS_BY_PART)) if (ids.includes(partId)) return key;
  return null;
}

export type PartGroup = 'innen' | 'gehaeuse' | 'anbau' | 'antrieb' | 'fahrwerk';
export const GROUP_ORDER: PartGroup[] = ['innen', 'gehaeuse', 'anbau', 'antrieb', 'fahrwerk'];

/** Namen der 3D-Teile – Deutsch steht auch im Modell, Englisch/Polnisch hier */
export const PART_LABELS: Record<string, Record<Locale, string>> = {
  auslassventile: { de: 'Auslassventile', en: 'Exhaust valves', pl: 'Zawory wydechowe' },
  auspuff: { de: 'Schalldämpfer / Endrohr', en: 'Silencer / tailpipe', pl: 'Tłumik / końcówka' },
  auspuffkruemmer: { de: 'Auspuffkrümmer', en: 'Exhaust header', pl: 'Kolektor wydechowy' },
  einlassventile: { de: 'Einlassventile', en: 'Inlet valves', pl: 'Zawory ssące' },
  federteller: { de: 'Federteller', en: 'Spring retainers', pl: 'Talerzyki sprężyn' },
  federunterlegscheiben: { de: 'Federunterlegscheiben', en: 'Spring shims', pl: 'Podkładki sprężyn' },
  fussrasten: { de: 'Fußraste (rechts)', en: 'Footrest (right)', pl: 'Podnóżek (prawy)' },
  gabel: { de: 'Vorderradgabel (Leading Link)', en: 'Front fork (leading link)', pl: 'Widelec przedni (leading link)' },
  hinterrad: { de: 'Hinterrad (Felge & Nabe)', en: 'Rear wheel (rim & hub)', pl: 'Koło tylne (obręcz i piasta)' },
  hubzapfen: { de: 'Hubzapfen', en: 'Crank pin', pl: 'Czop korbowy' },
  kette: { de: 'Antriebskette', en: 'Drive chain', pl: 'Łańcuch napędowy' },
  kettenrad: { de: 'Kettenrad', en: 'Rear sprocket', pl: 'Zębatka tylna' },
  kolben: { de: 'Kolben (CP / Wössner)', en: 'Piston (CP / Wössner)', pl: 'Tłok (CP / Wössner)' },
  kolbenbolzen: { de: 'Kolbenbolzen (Titan)', en: 'Piston pin (titanium)', pl: 'Sworzeń tłokowy (tytan)' },
  kotfluegel_hinten: { de: 'Kotflügel hinten / Heck', en: 'Rear mudguard / tail', pl: 'Błotnik tylny / tył' },
  kotfluegel_vorne: { de: 'Kotflügel vorne', en: 'Front mudguard', pl: 'Błotnik przedni' },
  kupplung: { de: 'Kupplung (Korb & Druckplatte)', en: 'Clutch (basket & pressure plate)', pl: 'Sprzęgło (kosz i docisk)' },
  kupplungsscheiben: { de: 'Kupplungsscheiben', en: 'Clutch plates', pl: 'Tarcze sprzęgła' },
  kurbelgehaeuse: { de: 'Kurbelgehäuse', en: 'Crankcase', pl: 'Skrzynia korbowa' },
  kurbelwangen: { de: 'Kurbelwangen (Kurbelwelle)', en: 'Flywheels (crankshaft)', pl: 'Koła zamachowe (wał korbowy)' },
  lager: { de: 'Lager (Pleuel- & Hauptlager)', en: 'Bearings (big-end & main)', pl: 'Łożyska (korbowodu i główne)' },
  lenker: { de: 'Lenker', en: 'Handlebar', pl: 'Kierownica' },
  luftfilter: { de: 'Luftfilter', en: 'Air filter', pl: 'Filtr powietrza' },
  nockenwelle: { de: 'Nockenwelle', en: 'Camshaft', pl: 'Wałek rozrządu' },
  oeldeckel: { de: 'Öldeckel', en: 'Oil cap', pl: 'Korek wlewu oleju' },
  pleuel: { de: 'Pleuel (H-Schaft)', en: 'Connecting rod (H-beam)', pl: 'Korbowód (H)' },
  primaerkette: { de: 'Primärkette', en: 'Primary chain', pl: 'Łańcuch pierwotny' },
  rahmen: { de: 'Rahmen', en: 'Frame', pl: 'Rama' },
  reifen_hinten: { de: 'Hinterreifen', en: 'Rear tyre', pl: 'Opona tylna' },
  reifen_vorne: { de: 'Vorderreifen', en: 'Front tyre', pl: 'Opona przednia' },
  ritzel: { de: 'Ritzel', en: 'Front sprocket', pl: 'Zębatka przednia' },
  sitz: { de: 'Sitzbank', en: 'Seat', pl: 'Siedzenie' },
  startnummer: { de: 'Startnummern', en: 'Race numbers', pl: 'Numery startowe' },
  steuerkette: { de: 'Steuerkette (verstärkt)', en: 'Timing chain (reinforced)', pl: 'Łańcuch rozrządu (wzmocniony)' },
  tank: { de: 'Tank / Verkleidung', en: 'Tank / cover', pl: 'Zbiornik / osłona' },
  ventildeckel: { de: 'Ventildeckel', en: 'Rocker cover', pl: 'Pokrywa zaworów' },
  ventilfedern: { de: 'Ventilfedern', en: 'Valve springs', pl: 'Sprężyny zaworowe' },
  ventilfuehrungen: { de: 'Ventilführungen', en: 'Valve guides', pl: 'Prowadnice zaworów' },
  ventilkeile: { de: 'Ventilkeile', en: 'Valve collets', pl: 'Klinki zaworowe' },
  ventilschaftdichtungen: { de: 'Ventilschaftdichtungen', en: 'Valve stem seals', pl: 'Uszczelniacze zaworów' },
  ventilsitzringe: { de: 'Ventilsitzringe', en: 'Valve seat rings', pl: 'Gniazda zaworowe' },
  ventiltrieb: { de: 'Ventiltrieb (Kipphebel)', en: 'Valve train (rocker arms)', pl: 'Rozrząd (dźwigienki)' },
  vergaser: { de: 'Vergaser (BLIXT)', en: 'Carburettor (BLIXT)', pl: 'Gaźnik (BLIXT)' },
  vorderrad: { de: 'Vorderrad (Felge & Nabe)', en: 'Front wheel (rim & hub)', pl: 'Koło przednie (obręcz i piasta)' },
  zuendkerze: { de: 'Zündkerze (NGK)', en: 'Spark plug (NGK)', pl: 'Świeca zapłonowa (NGK)' },
  zuendung: { de: 'Zündung (PVL)', en: 'Ignition (PVL)', pl: 'Zapłon (PVL)' },
  zuendungsdeckel: { de: 'Zündungsdeckel', en: 'Ignition cover', pl: 'Pokrywa zapłonu' },
  zylinder: { de: 'Zylinder (Nikasil)', en: 'Cylinder (Nikasil)', pl: 'Cylinder (Nikasil)' },
  zylinderdichtung: { de: 'Zylinderdichtung', en: 'Cylinder gasket', pl: 'Uszczelka cylindra' },
  zylinderkopf: { de: 'Zylinderkopf', en: 'Cylinder head', pl: 'Głowica cylindra' },
};

/** Explosionsansicht: Verschiebung je Teil (Modell-Einheiten, x = vorne, y = oben, z = rechts) */
export const EXPLODE: Record<string, [number, number, number]> = {
  ventildeckel: [0, 0.36, 0],
  nockenwelle: [0, 0.29, 0],
  ventiltrieb: [0, 0.235, 0],
  ventilkeile: [0, 0.2, 0],
  federteller: [0, 0.175, 0],
  ventilfedern: [0, 0.145, 0],
  federunterlegscheiben: [0, 0.115, 0],
  ventilschaftdichtungen: [0, 0.095, 0],
  ventilfuehrungen: [0, 0.07, 0],
  ventilsitzringe: [0, 0.03, 0],
  einlassventile: [-0.1, 0, 0],
  auslassventile: [0.1, 0, 0],
  zuendkerze: [0, 0.03, 0.17],
  steuerkette: [0, 0, -0.18],
  kolben: [0, -0.02, 0],
  kolbenbolzen: [0, -0.02, 0.17],
  pleuel: [0, -0.1, 0],
  zylinderdichtung: [0, -0.05, 0],
  kurbelwangen: [0, -0.25, 0],
  hubzapfen: [0, -0.25, 0.13],
  lager: [0, -0.25, -0.13],
  kupplungsscheiben: [0, 0, -0.17],
  zuendungsdeckel: [0, 0, 0.12],
  oeldeckel: [0, 0.09, 0],
  vergaser: [-0.09, 0, 0],
  luftfilter: [-0.16, 0, 0],
};

/** Durchsichtigkeit bei geöffnetem Motor (0 = ausgeblendet) */
export const GHOST: Record<string, number> = {
  kurbelgehaeuse: 0.12,
  zylinder: 0.12,
  zylinderkopf: 0.12,
  ventildeckel: 0.12,
  zuendungsdeckel: 0.12,
  oeldeckel: 0.12,
  rahmen: 0.16,
  tank: 0,
};

/** Produkt im Teilefinder (vom Server aus dem Katalog in der jeweiligen Sprache) */
export interface FinderProduct {
  id: string;
  code?: string;
  name: string;
  href: string;
}
