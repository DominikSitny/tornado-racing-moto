'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FINDER_MODEL_URL } from '@/lib/part-finder-3d';

/** Zeigt ein einzelnes Teil aus dem GM-500-Modell freigestellt und langsam drehend. */
export default function Part3DViewer({ partKey, texts }: { partKey: string; texts: { loading: string; failed: string } }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    const box = ref.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      queueMicrotask(() => setState('failed')); // kein WebGL
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.82;
    renderer.domElement.className = 'block w-full h-full touch-none cursor-grab';
    box.prepend(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(2, 3, 2);
    scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x5a6070, 0.5));

    const camera = new THREE.PerspectiveCamera(30, 1, 0.001, 50);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    controls.autoRotateSpeed = 1.6;
    controls.addEventListener('start', () => (controls.autoRotate = false));

    const resize = () => {
      renderer.setSize(box.clientWidth, box.clientHeight, false);
      camera.aspect = box.clientWidth / Math.max(box.clientHeight, 1);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    resize();

    let disposed = false;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(
      FINDER_MODEL_URL,
      (gltf) => {
        if (disposed) return;
        gltf.scene.updateMatrixWorld(true);
        const part = gltf.scene.getObjectByName(partKey);
        if (!part) return setState('failed');
        scene.attach(part); // nur dieses Teil, an seiner Stelle im Motorrad
        const b = new THREE.Box3().setFromObject(part);
        const center = b.getCenter(new THREE.Vector3());
        const radius = b.getBoundingSphere(new THREE.Sphere()).radius;
        const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.78;
        controls.target.copy(center);
        camera.position.copy(center).add(new THREE.Vector3(0.9, 0.55, 1).normalize().multiplyScalar(dist));
        camera.near = dist / 100;
        camera.far = dist * 10;
        camera.updateProjectionMatrix();
        controls.minDistance = dist * 0.4;
        controls.maxDistance = dist * 2.5;
        setState('ready');
      },
      undefined,
      () => !disposed && setState('failed')
    );

    renderer.setAnimationLoop(() => {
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
    };
  }, [partKey]);

  return (
    <div ref={ref} className="absolute inset-0" style={{ background: 'radial-gradient(90% 80% at 50% 40%, #f4f5f7 0%, #d9dce1 100%)' }}>
      {state !== 'ready' && (
        <p className="absolute inset-0 grid place-content-center text-sm text-secondary/50">
          {state === 'failed' ? texts.failed : texts.loading}
        </p>
      )}
    </div>
  );
}
