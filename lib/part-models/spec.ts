import type { Item, Mat, ModelSpec } from './types';

/**
 * Ordnet einem Katalogteil sein 3D-Modell zu – aus Teile-ID, deutschem Namen und deutscher Beschreibung.
 * Maße (Ventil 35 × 6, Kolben 89,93 mm, Pleuel-Mittenabstand …) werden aus dem Text gelesen,
 * fehlende Werte kommen aus typischen Werten des jeweiligen Motors.
 */

interface EngineDefaults {
  bore: number;
  stem: number;
  inlet: number;
  exhaust: number;
  cc: number;
  small: number;
  big: number;
  cylinders?: number;
  speedway?: boolean;
  pockets?: number;
  dohc?: boolean;
}

const BASE: EngineDefaults = { bore: 90, stem: 6, inlet: 35, exhaust: 30, cc: 130, small: 20, big: 38 };
const ENGINES: Record<string, Partial<EngineDefaults>> = {
  'gm-500': { bore: 90, cc: 150.3, small: 20, big: 42, speedway: true },
  'jawa-500': { bore: 90, cc: 150, small: 20, big: 42, speedway: true },
  gm250: { bore: 79, stem: 5, inlet: 32.5, exhaust: 26, cc: 120.6, small: 18, big: 38, speedway: true },
  jawa250: { bore: 77, stem: 5, inlet: 31, exhaust: 26, cc: 120, small: 18, big: 38, speedway: true },
  'husqvarna-te-tc-610': { bore: 98, cc: 132.2, small: 22, big: 38 },
  'husqvarna-te-tc-410-510': { bore: 86, cc: 132.2, small: 20, big: 38 },
  'husqvarna-te-tc-450-510-2006-2010': { bore: 97, stem: 5.5, cc: 120, dohc: true },
  'husqvarna-250': { bore: 76, stem: 4.5, inlet: 30, exhaust: 25, cc: 105, small: 16, big: 34, dohc: true },
  'ktm-lc4': { bore: 101, inlet: 36, exhaust: 30, cc: 140, small: 22, big: 42 },
  'yamaha-xt500': { bore: 87, stem: 8, inlet: 45, exhaust: 38, cc: 133, small: 20, big: 40, pockets: 2 },
  'honda-crf450x': { bore: 96, stem: 5.5, inlet: 35, exhaust: 30, cc: 120, dohc: false },
  'husaberg-fe-570': { bore: 100, cc: 125, dohc: false },
  'yamaha-yz250f': { bore: 77, stem: 4.5, inlet: 22, exhaust: 21, cc: 105, small: 16, big: 34, dohc: true },
  'aprilia-sxv-550': { bore: 80, stem: 5, cc: 110, cylinders: 2, dohc: true },
  'yamaha-r1': { bore: 78, stem: 4, cylinders: 4, dohc: true },
  'yamaha-r6': { bore: 67, stem: 4, cylinders: 4, dohc: true },
  'honda-cbr1000': { bore: 76, stem: 4.5, cylinders: 4, dohc: true },
  'bmw-s-1000-r': { bore: 80, stem: 5, cylinders: 4, dohc: true },
  'gilera-saturno': { bore: 92, cylinders: 1, dohc: true },
};

/**
 * Teile mit eigenem, fertig modelliertem 3D-Modell (Meter, +Y oben) – haben Vorrang vor dem gebauten Modell.
 * Neue Datei: nach public/models/teile/ legen und hier die Teile-ID eintragen.
 */
const PART_FILES: Record<string, string> = {
  '2-3-tornado-nockenwelle-s25-2': '/models/teile/nockenwelle-gm250.glb',
  '2-5-ventilfedern-tornado': '/models/teile/ventilfedern-gm250.glb',
  '3-13-ventilschaftdichtungen-5-6-mm': '/models/teile/ventilschaftdichtung-jawa.glb',
};

const num = (s: string) => parseFloat(s.replace(',', '.'));
const allNums = (s: string) => [...s.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => num(m[0]));
const pick = (re: RegExp, s: string) => {
  const m = re.exec(s);
  return m ? num(m[1]) : undefined;
};

/** Motorteile aus dem Blender-Modell, die einen kompletten Motor ergeben */
const ENGINE_NODES = [
  'kurbelgehaeuse',
  'zylinder',
  'zylinderkopf',
  'ventildeckel',
  'oeldeckel',
  'zuendungsdeckel',
  'auspuffkruemmer',
  'zylinderdichtung',
];

export function partModelSpec(modelId: string, part: { id: string; name: string; description?: string }): ModelSpec | null {
  const file = PART_FILES[part.id];
  if (file) return { kind: 'file', url: file };
  const e: EngineDefaults = { ...BASE, ...ENGINES[modelId] };
  const id = part.id.toLowerCase();
  const name = part.name.toLowerCase();
  const desc = (part.description ?? '').toLowerCase();
  const text = `${name} ${desc}`;
  const has = (...w: string[]) => w.some((x) => id.includes(x));
  const proc = (...items: Item[]): ModelSpec => ({ kind: 'proc', items });

  // Kolbenmaß: erste Zahl zwischen 60 und 110 mm aus Name, sonst Beschreibung
  const bore = () => allNums(name).find((n) => n >= 60 && n <= 110) ?? allNums(desc).find((n) => n >= 60 && n <= 110) ?? e.bore;
  const stemFrom = (s: string) => allNums(s).find((n) => n >= 4 && n <= 8 && n !== 4.2) ?? e.stem;

  const valveItem = (kind: 'in' | 'ex', count = 1, override?: { head?: number; stem?: number; mat?: Mat }): Item => {
    const dims = /(\d+(?:,\d+)?)\s*[×x]\s*(\d+(?:,\d+)?)(?:\s*[×x]\s*(\d+(?:,\d+)?))?/.exec(text);
    let head = override?.head ?? (dims ? num(dims[1]) : allNums(name).find((n) => n >= 20 && n <= 50));
    head ??= kind === 'in' ? e.inlet : e.exhaust;
    const stem = override?.stem ?? (dims ? num(dims[2]) : e.stem);
    const len = dims?.[3] ? num(dims[3]) : Math.min(112, Math.max(96, head * 2.8));
    const mat: Mat = override?.mat ?? (/titan/.test(text) ? 'titan' : /nitriert/.test(text) ? 'nitrid' : 'steel');
    return { t: 'valve', head, stem, len, mat, count };
  };
  const springItem = (count = 2): Item => {
    const h = pick(/höhe ca\.?\s*(\d+(?:,\d+)?)/, desc) ?? 40;
    const outer = pick(/au(?:ß|ss)en(?:feder)?\s*(\d+(?:,\d+)?)/, desc) ?? 3.3;
    const mid = pick(/mitte(?:lfeder)?\s*(\d+(?:,\d+)?)/, desc) ?? 2.4;
    return { t: 'spring', h, od: 31, wires: [outer, mid], count };
  };
  const pistonItem = (b = bore()): Item => {
    const pinText = pick(/kolbenbolzen:?\s*(\d+(?:,\d+)?)/, desc);
    const pin = pinText && pinText >= 10 ? pinText : b >= 85 ? 20 : b >= 75 ? 16 : 15;
    const rings = /drei ring/.test(text) ? 3 : /zwei ring/.test(text) ? 2 : e.speedway ? 2 : 3;
    return {
      t: 'piston',
      bore: b,
      pin,
      rings,
      crownCoat: /bodenbeschichtung|hcs/.test(text),
      skirtCoat: true,
      pockets: e.pockets ?? 4,
    };
  };
  const rodItem = (withPin: boolean): Item => {
    const cc =
      pick(/mittenabstand\s*(\d+(?:,\d+)?)/, desc) ??
      allNums(name).find((n) => n >= 100 && n <= 180) ??
      allNums(desc).find((n) => n >= 100 && n <= 180) ??
      e.cc;
    return {
      t: 'rod',
      cc,
      small: pick(/kleines pleuelauge\s*(\d+(?:,\d+)?)/, desc) ?? e.small,
      big: pick(/großes pleuelauge\s*(\d+(?:,\d+)?)/, desc) ?? e.big,
      withPin,
      eccentric: has('exzentr'),
    };
  };
  const camItem = (): Item => {
    const multi = (e.cylinders ?? 1) > 1;
    const plural = has('nockenwellen') && !e.speedway;
    return {
      t: 'cam',
      lobes: multi ? (e.cylinders ?? 1) * 2 : 2,
      count: plural && (e.dohc || multi) ? 2 : 1,
      sprocket: !!e.speedway,
    };
  };

  // ── komplette Motoren & Bearbeitungen am Kopf/Zylinder: Teile aus dem Blender-Modell
  if (has('motor-jawa', 'motor-gm')) return { kind: 'glb', nodes: ENGINE_NODES };
  if (has('zylinderkopf-tuning', 'cnc-bearbeitung-zylinderkopf')) return { kind: 'glb', nodes: ['zylinderkopf', 'ventildeckel'] };
  if (has('zylinderueberholung')) return { kind: 'glb', nodes: ['zylinder'] };

  // ── Sätze
  if (has('kibblewhite-satz'))
    return proc(
      valveItem('in', 2, { head: 35, stem: 5.5, mat: 'steel' }),
      { ...springItem(2) },
      { t: 'retainer', d: 30, stem: 5.5, mat: 'titan', count: 2 },
      { t: 'shim', od: 30, id: 13, th: 1.2, mat: 'steel', count: 2 }
    );
  if (has('ventiltrieb-satz'))
    return proc(
      valveItem('in', 2, { head: 34, stem: 5, mat: 'nitrid' }),
      valveItem('ex', 2, { head: 30, stem: 5, mat: 'nitrid' }),
      springItem(2),
      { t: 'retainer', d: 30, stem: 5, mat: 'steel', count: 2 },
      { t: 'keepers', stem: 5 }
    );
  if (has('tuning-kit-gm-500'))
    return proc(rodItem(true), pistonItem(e.bore), valveItem('in', 1, { head: 35, stem: 6, mat: 'nitrid' }), valveItem('ex', 1, { head: 30, stem: 6, mat: 'nitrid' }), springItem(1), { t: 'retainer', d: 30, stem: 6, mat: 'titan' });
  if (has('tuning-kit-jawa-500'))
    return proc({ t: 'flywheels', d: 170, stroke: 78 }, rodItem(true), pistonItem(e.bore), springItem(1), valveItem('in', 1, { head: 35, stem: 6, mat: 'nitrid' }), camItem());
  if (has('tuning-kit-ktm'))
    return proc(camItem(), valveItem('in', 1, { head: e.inlet, stem: e.stem, mat: 'steel' }), valveItem('ex', 1, { head: e.exhaust, stem: e.stem, mat: 'steel' }), springItem(1), { t: 'retainer', d: 30, stem: e.stem, mat: 'titan' });
  if (has('tuning-kit')) return proc(camItem(), pistonItem(bore()), { t: 'pin', d: e.bore >= 85 ? 20 : 16, len: e.bore * 0.8, mat: 'steel' });
  if (has('ventilfedern-und-federteller')) return proc(springItem(1), { t: 'retainer', d: 30, stem: e.stem, mat: 'titan' });

  // ── Nockenwellen & Steuerung
  if (has('steuerkettenspanner')) return proc({ t: 'tensioner' });
  if (has('steuerkette')) return proc({ t: 'chain', links: allNums(name).find((n) => n > 80) ?? 124 });
  if (has('nockenwelle')) return proc(camItem());

  // ── Ventiltrieb
  if (has('kupplungsfedern')) return proc({ t: 'clutchSprings', springs: 6 });
  if (has('ventilfedern')) return proc(springItem(2));
  if (has('federunterlegscheiben')) return proc({ t: 'shim', od: 32, id: 14, th: 1, mat: 'steel', count: 3 });
  if (has('federteller'))
    return proc({ t: 'retainer', d: 30, stem: stemFrom(name), mat: /titan|kibblewhite/.test(text) ? 'titan' : 'steel', count: 2 });
  if (has('ventil-unterlegscheibe')) return proc({ t: 'shim', od: 13, id: 5.2, th: 1.2, mat: 'steel', count: 2 });
  if (has('ventilkeile')) return proc({ t: 'keepers', stem: 5 }, { t: 'keepers', stem: 6 });
  if (has('ventilfuehrung'))
    return proc({ t: 'guide', stem: stemFrom(name), mat: 'bronze', count: has('einlass-auslass', 'fuehrungen', '5-6') ? 2 : 1 });
  if (has('ventilschaftdichtung')) return proc({ t: 'seal', stem: 5 }, ...(has('5-6') ? [{ t: 'seal', stem: 6 } as Item] : []));
  if (has('ventilsitzring')) {
    const inlet = has('einlass');
    return proc({ t: 'seat', d: inlet ? e.inlet : e.exhaust, mat: inlet ? 'bronze' : 'nitrid' });
  }
  if (has('titanventil')) return proc(valveItem('in', 1, { head: e.inlet, stem: e.stem, mat: 'titan' }));
  if (has('einlassventil', 'auslassventil')) return proc(valveItem(has('einlass') ? 'in' : 'ex', /ventile\b/.test(name) ? 2 : 1));

  // ── Kolben & Kurbeltrieb
  if (has('kolbenbolzen')) return proc({ t: 'pin', d: 20, len: 62, mat: 'titan' });
  if (has('kolben')) return proc(pistonItem());
  if (has('pleuel')) return proc(rodItem(has('hubzapfen', 'exzentr') || (has('satz') && /hubzapfen|lager/.test(desc))));
  if (has('hubzapfen')) return proc({ t: 'crankpin', d: 35, len: 72 });
  if (has('lager')) return proc({ t: 'bearing', id: 35, od: 42, w: 20 });
  if (has('kurbelwangen')) return proc({ t: 'flywheels', d: 170, stroke: allNums(desc).find((n) => n >= 70 && n <= 90) ?? 78.3 });

  // ── Kupplung
  if (has('anti-hopping')) return proc({ t: 'clutchHub', d: 110 });
  if (has('kupplungssatz')) return proc({ t: 'clutchPlates', d: 110, plates: 6 }, { t: 'clutchSprings', springs: 6 });
  if (has('kupplungsscheiben')) return proc({ t: 'clutchPlates', d: 120, plates: 6 });

  // ── Zündung, Vergaser
  if (has('zuendung') && !has('zuendungsdeckel')) return proc({ t: 'ignition', parts: ['stator', 'rotor', 'coil'] });
  if (has('zuendkerze')) return proc({ t: 'plug' });
  if (has('vergaser')) return proc({ t: 'carb', bore: 34 });

  // ── Dichtungen, Gehäuse, Sonstiges
  if (has('zylinderkopfdichtung')) return proc({ t: 'gasket', d: bore(), th: 1, mat: 'alu' });
  if (has('zylinder-und-kopfdichtung')) return proc({ t: 'gasket', d: bore(), th: 1, mat: 'alu' }, { t: 'gasket', d: bore(), th: 0.8, mat: 'black', holes: 4 });
  if (has('zylinderdichtung')) return proc({ t: 'gasket', d: e.bore, th: 0.8, mat: 'copper', holes: 4 });
  if (has('dichtungssatz')) return proc({ t: 'gasketSet', d: e.bore, full: !has('topend') });
  if (has('zylinderlaufbuchse')) return proc({ t: 'liner', bore: bore() });
  if (has('oeldeckel')) return proc({ t: 'oilcap' });
  if (has('zuendungsdeckel')) return proc({ t: 'ignCover' });
  if (has('auspuffkruemmer')) return proc({ t: 'header' });
  if (has('motoroel')) return proc({ t: 'oil' });
  return null;
}
