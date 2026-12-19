'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  EXPLODE,
  FINDER_MODEL_URL,
  GHOST,
  GROUP_ORDER,
  PART_LABELS,
  type FinderProduct,
  type PartGroup,
} from '@/lib/part-finder-3d';
import type { Locale } from '@/lib/types';

/** Interaktiver 3D-Teilefinder: Motorrad drehen, Motor öffnen, Teile auseinanderziehen und anklicken. */

const TEXT = {
  de: {
    loading: '3D-Modell wird geladen …',
    failed: 'Das 3D-Modell konnte nicht geladen werden.',
    noWebgl: 'Dein Browser kann keine 3D-Grafik anzeigen.',
    hint: 'Klick auf ein Teil, um passende Produkte zu sehen',
    openEngine: 'Motor öffnen',
    closeEngine: 'Motor schließen',
    explode: 'Explosion',
    overview: 'Gesamtansicht',
    front: 'Von vorne',
    engineView: 'Motor',
    noneTag: 'Kein Teil gewählt',
    noneTitle: 'Speedway-Motorrad GM 500',
    noneText: 'Dreh das Motorrad mit der Maus oder dem Finger. „Motor öffnen“ macht das Gehäuse durchsichtig, der Regler „Explosion“ zieht die Teile auseinander.',
    toProduct: 'Zum Produkt',
    notInRange: 'Dieses Teil führen wir nicht im Sortiment. Fragen? Schreib uns gern.',
    contact: 'Kontakt',
    products: (n: number) => `${n} ${n === 1 ? 'Produkt' : 'Produkte'}`,
    groups: { innen: 'Motor – Innenteile', gehaeuse: 'Motor – Gehäuse', anbau: 'Anbauteile', antrieb: 'Antrieb', fahrwerk: 'Fahrwerk' },
  },
  en: {
    loading: 'Loading 3D model …',
    failed: 'The 3D model could not be loaded.',
    noWebgl: 'Your browser cannot display 3D graphics.',
    hint: 'Click a part to see matching products',
    openEngine: 'Open engine',
    closeEngine: 'Close engine',
    explode: 'Exploded view',
    overview: 'Overview',
    front: 'Front view',
    engineView: 'Engine',
    noneTag: 'No part selected',
    noneTitle: 'Speedway bike GM 500',
    noneText: 'Rotate the bike with your mouse or finger. “Open engine” makes the casing transparent, the “Exploded view” slider pulls the parts apart.',
    toProduct: 'View product',
    notInRange: 'We do not stock this part. Questions? Feel free to contact us.',
    contact: 'Contact',
    products: (n: number) => `${n} ${n === 1 ? 'product' : 'products'}`,
    groups: { innen: 'Engine – internals', gehaeuse: 'Engine – casing', anbau: 'Ancillaries', antrieb: 'Drivetrain', fahrwerk: 'Chassis' },
  },
  pl: {
    loading: 'Ładowanie modelu 3D …',
    failed: 'Nie udało się załadować modelu 3D.',
    noWebgl: 'Twoja przeglądarka nie obsługuje grafiki 3D.',
    hint: 'Kliknij część, aby zobaczyć pasujące produkty',
    openEngine: 'Otwórz silnik',
    closeEngine: 'Zamknij silnik',
    explode: 'Rozstrzelenie',
    overview: 'Widok ogólny',
    front: 'Z przodu',
    engineView: 'Silnik',
    noneTag: 'Nie wybrano części',
    noneTitle: 'Motocykl żużlowy GM 500',
    noneText: 'Obracaj motocykl myszką lub palcem. „Otwórz silnik” sprawia, że obudowa staje się przezroczysta, a suwak „Rozstrzelenie” rozsuwa części.',
    toProduct: 'Do produktu',
    notInRange: 'Tej części nie mamy w ofercie. Pytania? Napisz do nas.',
    contact: 'Kontakt',
    products: (n: number) => `${n} ${n === 1 ? 'produkt' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'produkty' : 'produktów'}`,
    groups: { innen: 'Silnik – wnętrze', gehaeuse: 'Silnik – obudowa', anbau: 'Osprzęt', antrieb: 'Napęd', fahrwerk: 'Podwozie' },
  },
} satisfies Record<Locale, unknown>;

const VIEWS = {
  home: { pos: new THREE.Vector3(2.9, 1.25, 3.1), tgt: new THREE.Vector3(0.62, 0.5, 0) },
  engine: { pos: new THREE.Vector3(1.6, 1.05, 1.65), tgt: new THREE.Vector3(0.74, 0.58, 0) },
  front: { pos: new THREE.Vector3(4.4, 0.95, 0.35), tgt: new THREE.Vector3(0.62, 0.55, 0) },
};

interface PartEntry {
  obj: THREE.Object3D;
  group: PartGroup;
  base: THREE.Vector3;
  meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[];
}

interface Engine {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  parts: Map<string, PartEntry>;
  pick: THREE.Mesh[];
  fly: { p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3; s: number; d: number } | null;
}

export default function PartFinder3D({
  locale,
  products,
  initialPart,
}: {
  locale: Locale;
  products: Record<string, FinderProduct[]>;
  initialPart?: string | null;
}) {
  const t = TEXT[locale];
  const stageRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const eng = useRef<Engine | null>(null);
  const state = useRef({ selected: null as string | null, engineOpen: false, explode: 0 });

  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [partKeys, setPartKeys] = useState<{ key: string; group: PartGroup }[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [engineOpen, setEngineOpen] = useState(false);
  const [explode, setExplode] = useState(0);

  const label = useCallback((key: string) => PART_LABELS[key]?.[locale] ?? key, [locale]);

  // Darstellung an den Zustand anpassen (Explosion, Durchsichtigkeit, Hervorhebung)
  const apply = useCallback(() => {
    const e = eng.current;
    if (!e) return;
    const { selected: sel, engineOpen: open, explode: ex } = state.current;
    for (const [key, p] of e.parts) {
      const v = EXPLODE[key];
      p.obj.position.copy(p.base);
      if (v) p.obj.position.add(new THREE.Vector3(v[0], v[1], v[2]).multiplyScalar(ex));
      const ghost = (open || ex > 0) && key in GHOST;
      p.obj.visible = !(ghost && GHOST[key] === 0);
      for (const m of p.meshes) {
        const mt = m.material;
        mt.transparent = ghost;
        mt.opacity = ghost ? GHOST[key] : (mt.userData.op as number);
        mt.depthWrite = !ghost;
        mt.emissive.set(sel === key ? 0xe3262b : 0x000000);
        mt.emissiveIntensity = sel === key ? 0.55 : 0;
        m.castShadow = !ghost;
      }
    }
  }, []);

  const flyTo = useCallback((pos: THREE.Vector3, tgt: THREE.Vector3) => {
    const e = eng.current;
    if (!e) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    e.fly = { p0: e.camera.position.clone(), t0: e.controls.target.clone(), p1: pos, t1: tgt, s: performance.now(), d: reduce ? 1 : 900 };
  }, []);

  const setEngine = useCallback(
    (open: boolean, move = true) => {
      state.current.engineOpen = open;
      setEngineOpen(open);
      apply();
      if (open && move) flyTo(VIEWS.engine.pos.clone(), VIEWS.engine.tgt.clone());
    },
    [apply, flyTo]
  );

  const focusPart = useCallback(
    (key: string) => {
      const e = eng.current;
      const p = e?.parts.get(key);
      if (!e || !p) return;
      const box = new THREE.Box3().setFromObject(p.obj);
      const c = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3()).length();
      const dist = Math.min(Math.max(size * 2.8, 0.5), 3.5);
      const dir = e.camera.position.clone().sub(e.controls.target).normalize();
      flyTo(c.clone().add(dir.multiplyScalar(dist)), c);
    },
    [flyTo]
  );

  const select = useCallback(
    (key: string | null, fly = true) => {
      const e = eng.current;
      if (!e || (key && !e.parts.has(key))) return;
      state.current.selected = key;
      setSelected(key);
      if (key && e.parts.get(key)!.group === 'innen' && !state.current.engineOpen) setEngine(true, false);
      apply();
      if (key && fly) focusPart(key);
      // Adresse teilbar machen: …/teilefinder?teil=nockenwelle
      const url = new URL(window.location.href);
      if (key) url.searchParams.set('teil', key);
      else url.searchParams.delete('teil');
      window.history.replaceState(null, '', url);
    },
    [apply, focusPart, setEngine]
  );

  // aktuelle Funktionen für die Ereignisse im 3D-Bereich
  const selectRef = useRef(select);
  const labelRef = useRef(label);
  useEffect(() => {
    selectRef.current = select;
    labelRef.current = label;
  }, [select, label]);

  // Szene einmalig aufbauen
  useEffect(() => {
    const stage = stageRef.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setError(t.noWebgl);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'block w-full h-full touch-none';
    stage.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.9;

    const camera = new THREE.PerspectiveCamera(32, 1, 0.02, 50);
    camera.position.copy(VIEWS.home.pos);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(VIEWS.home.tgt);
    controls.enableDamping = true;
    controls.minDistance = 0.12;
    controls.maxDistance = 7;
    controls.maxPolarAngle = Math.PI * 0.53;

    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(1.8, 3.2, 2.0);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 8 });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 6;
    sun.shadow.bias = -0.0004;
    scene.add(sun, new THREE.HemisphereLight(0xdfe6ff, 0x202020, 0.6));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.35 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const e: Engine = { renderer, camera, controls, parts: new Map(), pick: [], fly: null };
    eng.current = e;

    const resize = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    resize();

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    let disposed = false;
    loader.load(
      FINDER_MODEL_URL,
      (gltf) => {
        if (disposed) return;
        scene.add(gltf.scene);
        gltf.scene.traverse((o) => {
          if (o.userData?.label && !e.parts.has(o.name)) {
            e.parts.set(o.name, { obj: o, group: (o.userData.group as PartGroup) || 'fahrwerk', base: o.position.clone(), meshes: [] });
          }
        });
        for (const [key, p] of e.parts) {
          p.obj.traverse((m) => {
            if (!(m instanceof THREE.Mesh)) return;
            m.castShadow = true;
            m.receiveShadow = true;
            const mat = (m.material as THREE.MeshStandardMaterial).clone();
            mat.userData.op = mat.opacity;
            m.material = mat;
            m.userData.part = key;
            p.meshes.push(m as PartEntry['meshes'][number]);
            e.pick.push(m);
          });
        }
        setPartKeys([...e.parts.entries()].map(([key, p]) => ({ key, group: p.group })));
        apply();
        setReady(true);
      },
      (ev) => ev.total && setProgress(ev.loaded / ev.total),
      () => !disposed && setError(t.failed)
    );

    // Anklicken und Tooltip
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    const hit = (ev: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const { engineOpen: open, explode: ex } = state.current;
      const candidates = e.pick.filter((m) => !((open || ex > 0) && (m.userData.part as string) in GHOST));
      return (ray.intersectObjects(candidates, false)[0]?.object.userData.part as string | undefined) ?? null;
    };
    let down: [number, number] | null = null;
    const onDown = (ev: PointerEvent) => (down = [ev.clientX, ev.clientY]);
    const onUp = (ev: PointerEvent) => {
      if (!down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 5) return;
      const k = hit(ev);
      if (k) selectRef.current(k, true);
    };
    const onMove = (ev: PointerEvent) => {
      const tip = tipRef.current!;
      if (ev.pointerType !== 'mouse' || ev.buttons) {
        tip.style.display = 'none';
        return;
      }
      const k = hit(ev);
      renderer.domElement.style.cursor = k ? 'pointer' : 'grab';
      if (k) {
        const r = stage.getBoundingClientRect();
        tip.textContent = labelRef.current(k);
        tip.style.left = `${ev.clientX - r.left}px`;
        tip.style.top = `${ev.clientY - r.top}px`;
        tip.style.display = 'block';
      } else tip.style.display = 'none';
    };
    const onLeave = () => (tipRef.current!.style.display = 'none');
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerleave', onLeave);
    controls.addEventListener('start', () => (e.fly = null));

    const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    renderer.setAnimationLoop(() => {
      if (e.fly) {
        const k = Math.min(1, (performance.now() - e.fly.s) / e.fly.d);
        camera.position.lerpVectors(e.fly.p0, e.fly.p1, ease(k));
        controls.target.lerpVectors(e.fly.t0, e.fly.t1, ease(k));
        if (k >= 1) e.fly = null;
      }
      controls.update();
      renderer.render(scene, camera);
    });

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      ro.disconnect();
      controls.dispose();
      pmrem.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      eng.current = null;
    };
    // Szene nur einmal aufbauen; Texte/Funktionen über Refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Teil aus der Adresse (?teil=…) anspringen, sobald das Modell geladen ist
  const jumped = useRef(false);
  useEffect(() => {
    if (!ready || jumped.current) return;
    jumped.current = true;
    if (initialPart && eng.current?.parts.has(initialPart)) {
      setTimeout(() => select(initialPart, true), 300);
    }
  }, [ready, initialPart, select]);

  // gewähltes Teil in der Liste sichtbar machen
  useEffect(() => {
    if (!selected) return;
    // nur innerhalb der Liste scrollen (auf dem Handy hat die Liste keinen eigenen Scrollbereich – dann nichts tun,
    // damit die Seite beim 3D-Modell bleibt)
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>(`[data-k="${selected}"]`);
    if (!list || !item || list.scrollHeight <= list.clientHeight) return;
    const top = item.offsetTop - list.offsetTop;
    if (top < list.scrollTop || top + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTo({ top: top - list.clientHeight / 2, behavior: 'smooth' });
    }
  }, [selected]);

  const onExplode = (value: number) => {
    const before = state.current.explode;
    state.current.explode = value;
    setExplode(value);
    if (before === 0 && value > 0 && !state.current.engineOpen) setEngine(true);
    else apply();
  };

  const reset = (view: 'home' | 'front') => {
    state.current.explode = 0;
    setExplode(0);
    setEngine(false, false);
    select(null, false);
    flyTo(VIEWS[view].pos.clone(), VIEWS[view].tgt.clone());
  };

  const grouped = useMemo(
    () =>
      GROUP_ORDER.map((g) => ({
        group: g,
        keys: partKeys
          .filter((p) => p.group === g)
          .map((p) => p.key)
          .sort((a, b) => label(a).localeCompare(label(b), locale)),
      })).filter((g) => g.keys.length),
    [partKeys, label, locale]
  );

  const selProducts = selected ? products[selected] ?? [] : [];
  const selGroup = selected ? partKeys.find((p) => p.key === selected)?.group : undefined;

  const btn =
    'min-h-11 px-4 rounded-lg border border-white/15 bg-[#1f2226cc] backdrop-blur text-sm font-semibold text-white hover:border-white/40 transition-colors';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] bg-[#121315] text-[#eef0f2] lg:h-[calc(100dvh-80px)] lg:min-h-[620px]">
      {/* 3D-Bühne */}
      <section
        ref={stageRef}
        className="relative overflow-hidden h-[62dvh] lg:h-full"
        style={{ background: 'radial-gradient(120% 90% at 50% 35%, #34383e 0%, #1a1c1f 55%, #0e0f10 100%)' }}
      >
        {!ready && (
          <div className="absolute inset-0 grid place-content-center gap-3 text-center text-[#9aa1a9]">
            <p>{error ?? t.loading}</p>
            {!error && (
              <div className="w-56 h-1 bg-[#2c2f34] rounded overflow-hidden mx-auto">
                <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
            )}
          </div>
        )}
        <div className="absolute top-4 left-4 right-4 pointer-events-none">
          <p className="font-display font-bold uppercase text-3xl md:text-4xl leading-none tracking-tight">
            Tornado <span className="text-[#ff4b4f]">GM 500</span>
          </p>
          <p className="text-sm text-[#9aa1a9] mt-1">{t.hint}</p>
        </div>
        <div
          ref={tipRef}
          className="absolute pointer-events-none bg-black/80 text-white text-sm px-2 py-1 rounded whitespace-nowrap -translate-y-[130%] translate-x-3 hidden"
        />
        {ready && (
          <div className="absolute left-4 right-4 bottom-4 flex flex-wrap gap-2 items-center">
            <button type="button" className={`${btn} ${engineOpen ? '!bg-primary !border-primary' : ''}`} onClick={() => setEngine(!engineOpen)}>
              {engineOpen ? t.closeEngine : t.openEngine}
            </button>
            <label className={`${btn} flex items-center gap-3 cursor-pointer`}>
              {t.explode}
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(explode * 100)}
                onChange={(ev) => onExplode(Number(ev.target.value) / 100)}
                className="w-28 md:w-40 accent-primary"
              />
            </label>
            <button type="button" className={btn} onClick={() => reset('home')}>
              {t.overview}
            </button>
            <button type="button" className={btn} onClick={() => reset('front')}>
              {t.front}
            </button>
          </div>
        )}
      </section>

      {/* Seitenleiste */}
      <aside className="bg-[#1b1d20] border-t lg:border-t-0 lg:border-l border-[#2c2f34] flex flex-col lg:overflow-hidden">
        <div className="p-5 border-b border-[#2c2f34]">
          {selected ? (
            <>
              <span className="text-xs font-semibold text-[#9aa1a9]">{selGroup ? t.groups[selGroup] : ''}</span>
              <h2 className="font-display font-bold uppercase text-3xl leading-tight mt-1">{label(selected)}</h2>
              {selProducts.length ? (
                <ul className="mt-4 grid gap-2">
                  {selProducts.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={p.href}
                        className="flex justify-between items-center gap-3 bg-[#24272b] border border-[#33373c] hover:border-primary rounded-lg px-3 py-2.5 font-medium transition-colors"
                      >
                        <span className="min-w-0">
                          {p.code && <span className="font-mono text-xs text-[#9aa1a9] mr-2">{p.code}</span>}
                          {p.name}
                        </span>
                        <span className="text-[#ff4b4f] font-bold text-sm shrink-0">{t.toProduct} →</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[#9aa1a9] mt-3 text-sm">
                  {t.notInRange}{' '}
                  <Link href={`/${locale}/contact`} className="underline hover:text-white">
                    {t.contact}
                  </Link>
                </p>
              )}
            </>
          ) : (
            <>
              <span className="text-xs font-semibold text-[#9aa1a9]">{t.noneTag}</span>
              <h2 className="font-display font-bold uppercase text-3xl leading-tight mt-1">{t.noneTitle}</h2>
              <p className="text-[#9aa1a9] mt-3 text-sm">{t.noneText}</p>
            </>
          )}
        </div>
        <nav ref={listRef} className="flex-1 lg:overflow-y-auto pb-5">
          {grouped.map(({ group, keys }) => (
            <div key={group}>
              <h3 className="font-display font-bold uppercase text-lg text-[#9aa1a9] px-5 pt-4 pb-1">{t.groups[group]}</h3>
              {keys.map((k) => {
                const n = products[k]?.length ?? 0;
                return (
                  <button
                    key={k}
                    type="button"
                    data-k={k}
                    onClick={() => select(k, true)}
                    className={`flex w-full justify-between items-center gap-3 px-5 min-h-10 text-left text-sm font-medium hover:bg-[#24272b] ${
                      selected === k ? 'bg-[#2a1416] text-white shadow-[inset_3px_0_0_#e3262b]' : ''
                    }`}
                  >
                    <span>{label(k)}</span>
                    {n > 0 && <span className="text-xs font-bold text-[#ff4b4f] shrink-0">{t.products(n)}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
    </div>
  );
}
