/** Beschreibung eines 3D-Teilemodells (ohne three.js, damit sie überall leicht importiert werden kann). Maße in mm. */

export type Mat =
  | 'steel'
  | 'nitrid'
  | 'titan'
  | 'alu'
  | 'silver'
  | 'bronze'
  | 'copper'
  | 'black'
  | 'rubber'
  | 'friction'
  | 'spring'
  | 'ceramic'
  | 'coat'
  | 'red'
  | 'brass';

export type Item =
  | { t: 'valve'; head: number; stem: number; len: number; mat: Mat; count?: number }
  | { t: 'spring'; h: number; od: number; wires: number[]; mat?: Mat; count?: number }
  | { t: 'retainer'; d: number; stem: number; mat: Mat; count?: number }
  | { t: 'keepers'; stem: number; count?: number }
  | { t: 'shim'; od: number; id: number; th: number; mat: Mat; count?: number }
  | { t: 'guide'; stem: number; mat: Mat; count?: number }
  | { t: 'seal'; stem: number; count?: number }
  | { t: 'seat'; d: number; mat: Mat; count?: number }
  | { t: 'piston'; bore: number; pin: number; rings: number; crownCoat?: boolean; skirtCoat?: boolean; pockets?: number }
  | { t: 'pin'; d: number; len: number; mat: Mat }
  | { t: 'rod'; cc: number; small: number; big: number; withPin?: boolean; mat?: Mat; count?: number; eccentric?: boolean }
  | { t: 'crankpin'; d: number; len: number }
  | { t: 'bearing'; id: number; od: number; w: number }
  | { t: 'flywheels'; d: number; stroke: number }
  | { t: 'cam'; lobes: number; count?: number; sprocket?: boolean; len?: number }
  | { t: 'chain'; links: number }
  | { t: 'clutchPlates'; d: number; plates?: number }
  | { t: 'clutchSprings'; springs: number }
  | { t: 'clutchHub'; d: number }
  | { t: 'ignition'; parts: ('stator' | 'rotor' | 'coil')[] }
  | { t: 'plug' }
  | { t: 'carb'; bore: number }
  | { t: 'gasket'; d: number; th: number; mat: Mat; holes?: number }
  | { t: 'gasketSet'; d: number; full: boolean }
  | { t: 'liner'; bore: number }
  | { t: 'oilcap' }
  | { t: 'ignCover' }
  | { t: 'header' }
  | { t: 'oil' }
  | { t: 'tensioner' };

export type ModelSpec =
  | { kind: 'proc'; items: Item[] }
  /** Teile aus dem Blender-Modell des GM 500 (Motor, Zylinderkopf, Zylinder …) */
  | { kind: 'glb'; nodes: string[] }
  /** eigenes, fertig modelliertes 3D-Modell eines einzelnen Teils (Datei in public/models/teile/) */
  | { kind: 'file'; url: string };
