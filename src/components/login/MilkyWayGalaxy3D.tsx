import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useLanguage } from '../../i18n';
import { GlobeThemeType } from './NetworkGlobe3D';
import { Sparkles, ZoomIn, ZoomOut, Sun, Orbit, RotateCcw } from 'lucide-react';
import { buildSpaceTextures } from './galaxy/spaceTextures';
import {
  createDeepStarfield,
  createMilkyWaySystem,
  createPlanetAtmosphereMaterial,
  createSunCoronaMaterial,
  createSunPhotosphereMaterial,
  getGalaxyPalette,
} from './galaxy/galaxyShaders';

interface MilkyWayGalaxy3DProps {
  theme?: GlobeThemeType;
}

interface PlanetSpec {
  id: string;
  nameEn: string;
  nameFa: string;
  orbitRadius: number;
  radius: number;
  speed: number;
  spinSpeed: number;
  tiltDeg: number;
  inclinationDeg: number;
  eccentricity: number;
  initialAngle: number;
  roughness: number;
  atmosphere?: { color: string; power: number; strength: number; scale: number };
  ring?: { innerScale: number; outerScale: number; kind: 'saturn' | 'uranus' };
  hasClouds?: boolean;
  moon?: { radius: number; distance: number; speed: number; color: string; inclination: number };
}

const SOLAR_PLANETS: PlanetSpec[] = [
  {
    id: 'mercury',
    nameEn: 'Mercury',
    nameFa: 'عطارد',
    orbitRadius: 4.9,
    radius: 0.23,
    speed: 0.42,
    spinSpeed: 0.14,
    tiltDeg: 0.03,
    inclinationDeg: 3.4,
    eccentricity: 0.08,
    initialAngle: 0.65,
    roughness: 0.94,
  },
  {
    id: 'venus',
    nameEn: 'Venus',
    nameFa: 'زهره',
    orbitRadius: 7.0,
    radius: 0.42,
    speed: 0.3,
    spinSpeed: -0.06,
    tiltDeg: 177.3,
    inclinationDeg: 1.8,
    eccentricity: 0.01,
    initialAngle: 2.35,
    roughness: 0.82,
    atmosphere: { color: '#f6d294', power: 2.9, strength: 0.62, scale: 1.09 },
  },
  {
    id: 'earth',
    nameEn: 'Earth',
    nameFa: 'زمین',
    orbitRadius: 9.7,
    radius: 0.48,
    speed: 0.23,
    spinSpeed: 0.55,
    tiltDeg: 23.4,
    inclinationDeg: 0,
    eccentricity: 0.015,
    initialAngle: 4.05,
    roughness: 0.72,
    hasClouds: true,
    atmosphere: { color: '#58b4ff', power: 3.1, strength: 0.82, scale: 1.08 },
    moon: { radius: 0.125, distance: 1.08, speed: 1.45, color: '#cbd5e1', inclination: 0.12 },
  },
  {
    id: 'mars',
    nameEn: 'Mars',
    nameFa: 'مریخ',
    orbitRadius: 12.6,
    radius: 0.33,
    speed: 0.175,
    spinSpeed: 0.52,
    tiltDeg: 25.2,
    inclinationDeg: 1.4,
    eccentricity: 0.05,
    initialAngle: 5.2,
    roughness: 0.9,
    atmosphere: { color: '#e89068', power: 3.5, strength: 0.3, scale: 1.06 },
  },
  {
    id: 'jupiter',
    nameEn: 'Jupiter',
    nameFa: 'مشتری',
    orbitRadius: 17.8,
    radius: 1.24,
    speed: 0.1,
    spinSpeed: 0.95,
    tiltDeg: 3.1,
    inclinationDeg: 1.1,
    eccentricity: 0.025,
    initialAngle: 1.18,
    roughness: 0.78,
  },
  {
    id: 'saturn',
    nameEn: 'Saturn',
    nameFa: 'زحل',
    orbitRadius: 23.2,
    radius: 1.02,
    speed: 0.072,
    spinSpeed: 0.88,
    tiltDeg: 26.7,
    inclinationDeg: 2.1,
    eccentricity: 0.03,
    initialAngle: 3.35,
    roughness: 0.8,
    ring: { innerScale: 1.32, outerScale: 2.48, kind: 'saturn' },
    moon: { radius: 0.11, distance: 3.1, speed: 0.8, color: '#e6c594', inclination: 0.15 },
  },
  {
    id: 'uranus',
    nameEn: 'Uranus',
    nameFa: 'اورانوس',
    orbitRadius: 28.4,
    radius: 0.66,
    speed: 0.048,
    spinSpeed: -0.62,
    tiltDeg: 97.8,
    inclinationDeg: 0.8,
    eccentricity: 0.02,
    initialAngle: 5.75,
    roughness: 0.74,
    ring: { innerScale: 1.38, outerScale: 1.88, kind: 'uranus' },
    atmosphere: { color: '#7ee6f2', power: 3.2, strength: 0.45, scale: 1.07 },
  },
  {
    id: 'neptune',
    nameEn: 'Neptune',
    nameFa: 'نپتون',
    orbitRadius: 32.8,
    radius: 0.63,
    speed: 0.036,
    spinSpeed: 0.68,
    tiltDeg: 28.3,
    inclinationDeg: 1.6,
    eccentricity: 0.01,
    initialAngle: 2.55,
    roughness: 0.72,
    atmosphere: { color: '#4d8dff', power: 3.0, strength: 0.6, scale: 1.075 },
  },
];

interface GalaxyLabelDef {
  id: string;
  en: string;
  fa: string;
  localPos: THREE.Vector3;
  isPrimary?: boolean;
}

const GALAXY_LABELS: GalaxyLabelDef[] = [
  { id: 'core', en: 'Sagittarius A*', fa: 'مرکز کهکشان (Sagittarius A*)', localPos: new THREE.Vector3(0, 1.8, 0), isPrimary: true },
  { id: 'orion', en: 'Orion Arm · Solar System', fa: 'بازوی شکارچی · منظومه شمسی', localPos: new THREE.Vector3(0, 0, 0), isPrimary: true },
  { id: 'perseus', en: 'Perseus Arm', fa: 'بازوی برساووش', localPos: new THREE.Vector3(-12.5, 0.9, -11.5) },
  { id: 'scutum', en: 'Scutum–Centaurus Arm', fa: 'بازوی سپر–قنطورس', localPos: new THREE.Vector3(14.5, 0.9, 6.5) },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createRadialRingGeometry(innerR: number, outerR: number, segments = 96): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerR, outerR, segments, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const r = Math.sqrt(v.x * v.x + v.y * v.y);
    const u = Math.max(0, Math.min(1, (r - innerR) / (outerR - innerR)));
    uv.setXY(i, u, 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

function createOrbitLine(
  radius: number,
  eccentricity: number,
  inclinationDeg: number,
  color: string
): THREE.LineLoop {
  const segments = 160;
  const pts: THREE.Vector3[] = [];
  const a = radius;
  const b = radius * Math.sqrt(1 - eccentricity * eccentricity);
  const c = radius * eccentricity;
  for (let i = 0; i < segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(theta) * a - c, 0, Math.sin(theta) * b));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const line = new THREE.LineLoop(geo, mat);
  line.rotation.x = THREE.MathUtils.degToRad(inclinationDeg);
  return line;
}

export const MilkyWayGalaxy3D: React.FC<MilkyWayGalaxy3DProps> = ({ theme = 'obsidian' }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const targetZoomRef = useRef<number>(0);
  const resetViewRef = useRef<(() => void) | null>(null);
  const [zoomPercent, setZoomPercent] = useState<number>(0);
  const [webglError, setWebglError] = useState<boolean>(false);

  const handleSetZoomTarget = (val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    targetZoomRef.current = clamped;
    setZoomPercent(Math.round(clamped * 100));
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const palette = getGalaxyPalette(theme);
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600),
      0.1,
      500
    );

    // Procedural offline textures
    const textures = buildSpaceTextures();

    // Deep space background starfield
    const deepStars = createDeepStarfield(textures.starSprite);
    scene.add(deepStars.points);

    // --- GALAXY LAYER ---
    const galaxy = createMilkyWaySystem(palette, textures.softGlowSprite, textures.dustSprite);
    galaxy.group.rotation.x = 0.24;
    galaxy.group.rotation.z = -0.14;
    scene.add(galaxy.group);

    // --- SOLAR SYSTEM LAYER ---
    const solarGroup = new THREE.Group();
    scene.add(solarGroup);

    // Natural lighting inside Solar System: strong warm Sun point light + gentle starlight ambient
    const sunLight = new THREE.PointLight('#fff4de', 2.8, 120, 0.42);
    sunLight.position.set(0, 0, 0);
    solarGroup.add(sunLight);

    const fillAmbient = new THREE.AmbientLight('#8fb4e8', 0.26);
    solarGroup.add(fillAmbient);

    // Sun photosphere + corona + flare sprite
    const sunRadius = 2.45;
    const sunGeo = new THREE.SphereGeometry(sunRadius, 48, 48);
    const sunMat = createSunPhotosphereMaterial();
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    solarGroup.add(sunMesh);

    const coronaGeo = new THREE.SphereGeometry(sunRadius * 1.38, 36, 36);
    const coronaMat = createSunCoronaMaterial();
    const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
    solarGroup.add(coronaMesh);

    const sunFlareMat = new THREE.SpriteMaterial({
      map: textures.sunFlareSprite,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sunFlare = new THREE.Sprite(sunFlareMat);
    sunFlare.scale.set(sunRadius * 7.8, sunRadius * 7.8, 1);
    solarGroup.add(sunFlare);

    // Planets + Orbits + Atmospheres + Rings + Moons
    interface PlanetRuntime {
      spec: PlanetSpec;
      orbitPivot: THREE.Group;
      planetGroup: THREE.Group;
      mesh: THREE.Mesh;
      mat: THREE.MeshStandardMaterial;
      cloudMesh?: THREE.Mesh;
      cloudMat?: THREE.MeshStandardMaterial;
      atmoMat?: THREE.ShaderMaterial;
      ringMat?: THREE.MeshBasicMaterial;
      moonPivot?: THREE.Group;
      moonMat?: THREE.MeshStandardMaterial;
      orbitLine: THREE.LineLoop;
      angle: number;
    }

    const planetTextureMap: Record<string, THREE.CanvasTexture> = {
      mercury: textures.mercury,
      venus: textures.venus,
      earth: textures.earth,
      mars: textures.mars,
      jupiter: textures.jupiter,
      saturn: textures.saturn,
      uranus: textures.uranus,
      neptune: textures.neptune,
    };

    const sharedGeos: THREE.BufferGeometry[] = [sunGeo, coronaGeo];
    const sharedMats: THREE.Material[] = [sunMat, coronaMat, sunFlareMat];
    const planets: PlanetRuntime[] = [];

    for (const spec of SOLAR_PLANETS) {
      const orbitLine = createOrbitLine(spec.orbitRadius, spec.eccentricity, spec.inclinationDeg, palette.orbitLine);
      solarGroup.add(orbitLine);
      sharedGeos.push(orbitLine.geometry);
      sharedMats.push(orbitLine.material as THREE.Material);

      const orbitPivot = new THREE.Group();
      orbitPivot.rotation.x = THREE.MathUtils.degToRad(spec.inclinationDeg);
      solarGroup.add(orbitPivot);

      const planetGroup = new THREE.Group();
      planetGroup.rotation.z = THREE.MathUtils.degToRad(spec.tiltDeg);
      orbitPivot.add(planetGroup);

      const sphereGeo = new THREE.SphereGeometry(spec.radius, 40, 32);
      sharedGeos.push(sphereGeo);
      const mat = new THREE.MeshStandardMaterial({
        map: planetTextureMap[spec.id],
        roughness: spec.roughness,
        metalness: 0.04,
        transparent: true,
        opacity: 1,
      });
      sharedMats.push(mat);

      const mesh = new THREE.Mesh(sphereGeo, mat);
      planetGroup.add(mesh);

      let cloudMesh: THREE.Mesh | undefined;
      let cloudMat: THREE.MeshStandardMaterial | undefined;
      if (spec.hasClouds) {
        const cloudGeo = new THREE.SphereGeometry(spec.radius * 1.022, 36, 28);
        sharedGeos.push(cloudGeo);
        cloudMat = new THREE.MeshStandardMaterial({
          map: textures.earthClouds,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          roughness: 0.9,
        });
        sharedMats.push(cloudMat);
        cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
        planetGroup.add(cloudMesh);
      }

      let atmoMat: THREE.ShaderMaterial | undefined;
      if (spec.atmosphere) {
        const atmoGeo = new THREE.SphereGeometry(spec.radius * spec.atmosphere.scale, 32, 24);
        sharedGeos.push(atmoGeo);
        atmoMat = createPlanetAtmosphereMaterial(
          spec.atmosphere.color,
          spec.atmosphere.power,
          spec.atmosphere.strength
        );
        sharedMats.push(atmoMat);
        planetGroup.add(new THREE.Mesh(atmoGeo, atmoMat));
      }

      let ringMat: THREE.MeshBasicMaterial | undefined;
      if (spec.ring) {
        const ringGeo = createRadialRingGeometry(
          spec.radius * spec.ring.innerScale,
          spec.radius * spec.ring.outerScale,
          112
        );
        sharedGeos.push(ringGeo);
        ringMat = new THREE.MeshBasicMaterial({
          map: spec.ring.kind === 'saturn' ? textures.saturnRing : textures.uranusRing,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: spec.ring.kind === 'saturn' ? 0.92 : 0.65,
          depthWrite: false,
        });
        sharedMats.push(ringMat);
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2;
        planetGroup.add(ringMesh);
      }

      let moonPivot: THREE.Group | undefined;
      let moonMat: THREE.MeshStandardMaterial | undefined;
      if (spec.moon) {
        moonPivot = new THREE.Group();
        moonPivot.rotation.z = spec.moon.inclination;
        orbitPivot.add(moonPivot);
        const moonGeo = new THREE.SphereGeometry(spec.moon.radius, 20, 16);
        sharedGeos.push(moonGeo);
        moonMat = new THREE.MeshStandardMaterial({
          map: spec.id === 'earth' ? textures.moon : undefined,
          color: spec.id === 'earth' ? '#ffffff' : spec.moon.color,
          roughness: 0.95,
          metalness: 0.02,
          transparent: true,
          opacity: 1,
        });
        sharedMats.push(moonMat);
        const moonMesh = new THREE.Mesh(moonGeo, moonMat);
        moonMesh.position.set(spec.moon.distance, 0, 0);
        moonPivot.add(moonMesh);
      }

      planets.push({
        spec,
        orbitPivot,
        planetGroup,
        mesh,
        mat,
        cloudMesh,
        cloudMat,
        atmoMat,
        ringMat,
        moonPivot,
        moonMat,
        orbitLine,
        angle: spec.initialAngle,
      });
    }

    // Main Asteroid Belt (InstancedMesh between Mars & Jupiter)
    const asteroidCount = 720;
    const asteroidGeo = new THREE.DodecahedronGeometry(0.085, 0);
    const asteroidMat = new THREE.MeshStandardMaterial({
      color: '#a89f95',
      roughness: 0.96,
      metalness: 0.08,
      transparent: true,
      opacity: 0.82,
    });
    sharedGeos.push(asteroidGeo);
    sharedMats.push(asteroidMat);

    const asteroidBelt = new THREE.InstancedMesh(asteroidGeo, asteroidMat, asteroidCount);
    const dummy = new THREE.Object3D();
    let seed = 4219;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const beltColor = new THREE.Color();
    for (let i = 0; i < asteroidCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = 14.2 + rand() * 2.15 + (rand() - 0.5) * 0.45;
      const y = (rand() - 0.5) * 0.65;
      dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
      const s = 0.4 + Math.pow(rand(), 2.2) * 1.35;
      dummy.scale.set(s * (0.8 + rand() * 0.5), s * (0.65 + rand() * 0.45), s * (0.8 + rand() * 0.5));
      dummy.updateMatrix();
      asteroidBelt.setMatrixAt(i, dummy.matrix);
      const shade = 0.46 + rand() * 0.36;
      beltColor.setRGB(shade * 1.05, shade, shade * 0.92);
      asteroidBelt.setColorAt(i, beltColor);
    }
    asteroidBelt.instanceMatrix.needsUpdate = true;
    if (asteroidBelt.instanceColor) asteroidBelt.instanceColor.needsUpdate = true;
    solarGroup.add(asteroidBelt);

    // Subtle outer Kuiper Belt dust ring
    const kuiperCount = 900;
    const kuiperPos = new Float32Array(kuiperCount * 3);
    for (let i = 0; i < kuiperCount; i++) {
      const a = rand() * Math.PI * 2;
      const r = 35.5 + rand() * 11.5;
      kuiperPos[i * 3] = Math.cos(a) * r;
      kuiperPos[i * 3 + 1] = (rand() - 0.5) * 1.9;
      kuiperPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const kuiperGeo = new THREE.BufferGeometry();
    kuiperGeo.setAttribute('position', new THREE.BufferAttribute(kuiperPos, 3));
    const kuiperMat = new THREE.PointsMaterial({
      size: 0.22,
      map: textures.starSprite,
      color: '#a5b4fc',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    sharedGeos.push(kuiperGeo);
    sharedMats.push(kuiperMat);
    const kuiperPoints = new THREE.Points(kuiperGeo, kuiperMat);
    solarGroup.add(kuiperPoints);

    // --- Interactive Camera / Orbit State ---
    let currentZoom = targetZoomRef.current;
    let yaw = 0.38;
    let pitch = 0.56;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let pinchStartDist: number | null = null;
    let pinchStartZoom = 0;
    let lastUiZoomPct = Math.round(currentZoom * 100);

    resetViewRef.current = () => {
      targetYaw = 0.38;
      targetPitch = 0.56;
      handleSetZoomTarget(0);
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      targetYaw -= dx * 0.0052;
      targetPitch = Math.max(0.1, Math.min(1.42, targetPitch + dy * 0.0052));
    };
    const onPointerUp = () => {
      isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY * 0.00072;
      const next = Math.max(0, Math.min(1, targetZoomRef.current + delta));
      targetZoomRef.current = next;
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        isDragging = false;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDist = Math.hypot(dx, dy);
        pinchStartZoom = targetZoomRef.current;
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDist !== null) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const diff = (dist - pinchStartDist) / 260;
        targetZoomRef.current = Math.max(0, Math.min(1, pinchStartZoom + diff));
      }
    };
    const onTouchEnd = () => {
      pinchStartDist = null;
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: false });
    dom.addEventListener('touchend', onTouchEnd);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 800;
      const h = Math.max(1, container.clientHeight || 600);
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      galaxy.starMaterial.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
    });
    resizeObserver.observe(container);

    // Helper for crisp direct-DOM label projection (zero React re-renders per frame)
    const projVec = new THREE.Vector3();
    const orionWorld = new THREE.Vector3();
    const updateLabelDOM = (
      key: string,
      worldPos: THREE.Vector3,
      opacity: number,
      w: number,
      h: number,
      yOffset = -10
    ) => {
      const el = labelRefs.current[key];
      if (!el) return;
      if (opacity < 0.04) {
        el.style.opacity = '0';
        return;
      }
      projVec.copy(worldPos).project(camera);
      if (projVec.z < -1 || projVec.z > 1) {
        el.style.opacity = '0';
        return;
      }
      const x = (projVec.x * 0.5 + 0.5) * w;
      const y = (-projVec.y * 0.5 + 0.5) * h + yOffset;
      el.style.opacity = opacity.toFixed(3);
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    };

    const clock = new THREE.Clock();
    let elapsed = 0;
    let rafId = 0;
    const lookTarget = new THREE.Vector3();

    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      if (!reducedMotion) elapsed += dt;

      // Smooth zoom & camera orbit inertia
      currentZoom += (targetZoomRef.current - currentZoom) * Math.min(1, dt * 6.5);
      const roundedPct = Math.round(currentZoom * 100);
      if (roundedPct !== lastUiZoomPct) {
        lastUiZoomPct = roundedPct;
        setZoomPercent(roundedPct);
      }

      if (!isDragging && !reducedMotion) {
        targetYaw += dt * (currentZoom < 0.45 ? 0.022 : 0.015);
      }
      yaw += (targetYaw - yaw) * Math.min(1, dt * 6.0);
      pitch += (targetPitch - pitch) * Math.min(1, dt * 6.0);

      // Cross-fade curve between Milky Way Galaxy & Solar System
      const galaxyOpacity = 1 - smoothstep(0.24, 0.56, currentZoom);
      const solarOpacity = smoothstep(0.28, 0.62, currentZoom);

      galaxy.setOpacity(galaxyOpacity);
      galaxy.update(elapsed);

      // Gentle scale surge while diving into Orion Spur
      const diveT = smoothstep(0, 0.55, currentZoom);
      const galaxyScale = 1 + diveT * 2.1;
      galaxy.group.scale.setScalar(galaxyScale);
      orionWorld.copy(galaxy.orionLocalPos).applyMatrix4(galaxy.group.matrixWorld);

      // Solar system visibility & alpha
      solarGroup.visible = solarOpacity > 0.01;
      const solarScale = 0.35 + smoothstep(0.28, 0.85, currentZoom) * 0.65;
      solarGroup.scale.setScalar(solarScale);

      sunMat.uniforms.uTime.value = elapsed;
      sunMat.uniforms.uOpacity.value = solarOpacity;
      coronaMat.uniforms.uTime.value = elapsed;
      coronaMat.uniforms.uOpacity.value = solarOpacity;
      sunFlareMat.opacity = 0.9 * solarOpacity;
      sunLight.intensity = 2.9 * solarOpacity;
      asteroidMat.opacity = 0.82 * solarOpacity;
      kuiperMat.opacity = 0.34 * solarOpacity;
      asteroidBelt.rotation.y = elapsed * 0.022;
      kuiperPoints.rotation.y = elapsed * 0.006;

      // Update planets along elliptical orbits
      const planetWorldPositions: Record<string, THREE.Vector3> = {};
      for (const p of planets) {
        if (!reducedMotion) {
          p.angle += p.spec.speed * dt;
          p.mesh.rotation.y += p.spec.spinSpeed * dt;
          if (p.cloudMesh) p.cloudMesh.rotation.y += p.spec.spinSpeed * 1.18 * dt;
          if (p.moonPivot && p.spec.moon) p.moonPivot.rotation.y += p.spec.moon.speed * dt;
        }
        const a = p.spec.orbitRadius;
        const b = a * Math.sqrt(1 - p.spec.eccentricity * p.spec.eccentricity);
        const c = a * p.spec.eccentricity;
        const px = Math.cos(p.angle) * a - c;
        const pz = Math.sin(p.angle) * b;
        p.planetGroup.position.set(px, 0, pz);
        if (p.moonPivot) p.moonPivot.position.set(px, 0, pz);

        p.mat.opacity = solarOpacity;
        if (p.cloudMat) p.cloudMat.opacity = 0.72 * solarOpacity;
        if (p.atmoMat) p.atmoMat.uniforms.uOpacity.value = solarOpacity;
        if (p.ringMat) p.ringMat.opacity = (p.spec.ring?.kind === 'saturn' ? 0.92 : 0.65) * solarOpacity;
        if (p.moonMat) p.moonMat.opacity = solarOpacity;
        (p.orbitLine.material as THREE.LineBasicMaterial).opacity = 0.17 * solarOpacity;

        const wp = new THREE.Vector3();
        p.planetGroup.getWorldPosition(wp);
        planetWorldPositions[p.spec.id] = wp;
      }

      // Compute camera distance & look-at target smoothly across the full zoom spectrum
      const galaxyDist = THREE.MathUtils.lerp(56, 20, diveT);
      const solarZoomT = smoothstep(0.42, 1.0, currentZoom);
      const solarDist = THREE.MathUtils.lerp(72, 26, solarZoomT);
      const camDist = THREE.MathUtils.lerp(galaxyDist, solarDist, smoothstep(0.25, 0.55, currentZoom));

      // Focus moves from Galactic Core toward Orion Spur, then cleanly centers on the Sun
      if (currentZoom < 0.45) {
        lookTarget.copy(orionWorld).multiplyScalar(diveT * 0.42);
      } else {
        lookTarget.set(0, 0, 0);
      }

      const effPitch = THREE.MathUtils.lerp(pitch, Math.max(0.32, pitch * 0.86), solarZoomT);
      camera.position.set(
        lookTarget.x + camDist * Math.cos(effPitch) * Math.sin(yaw),
        lookTarget.y + camDist * Math.sin(effPitch),
        lookTarget.z + camDist * Math.cos(effPitch) * Math.cos(yaw)
      );
      camera.lookAt(lookTarget);

      // Slow parallax rotation on far background starfield
      deepStars.points.rotation.y = elapsed * 0.0025;

      renderer.render(scene, camera);

      // Update crisp DOM labels directly
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      const gLabelAlpha = galaxyOpacity * 0.92;
      for (const gl of GALAXY_LABELS) {
        const local = gl.id === 'orion' ? galaxy.orionLocalPos : gl.localPos;
        const wp = local.clone().applyMatrix4(galaxy.group.matrixWorld);
        updateLabelDOM(`gal-${gl.id}`, wp, gLabelAlpha, w, h, gl.id === 'orion' ? -18 : -12);
      }

      const sLabelAlpha = smoothstep(0.46, 0.72, currentZoom) * 0.88;
      updateLabelDOM('sun', new THREE.Vector3(0, sunRadius * solarScale + 1.1, 0), sLabelAlpha, w, h, -8);
      for (const p of planets) {
        const wp = planetWorldPositions[p.spec.id];
        wp.y += (p.spec.radius + 0.55) * solarScale;
        updateLabelDOM(`pl-${p.spec.id}`, wp, sLabelAlpha, w, h, -8);
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);
      dom.removeEventListener('touchend', onTouchEnd);

      deepStars.dispose();
      galaxy.dispose();
      textures.dispose();
      sharedGeos.forEach((g) => g.dispose());
      sharedMats.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [theme]);

  const palette = getGalaxyPalette(theme);
  const isSolarSystemView = zoomPercent >= 46;

  return (
    <div
      className="relative w-full h-full overflow-hidden select-none"
      style={{
        background: `radial-gradient(ellipse at 50% 42%, ${palette.bgBottom} 0%, ${palette.bgTop} 72%, #010206 100%)`,
      }}
    >
      {/* WebGL Scene Container */}
      <div
        ref={containerRef}
        className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
      />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/90 text-slate-300 text-sm px-6 text-center">
          {isEn
            ? '3D WebGL view is unavailable in this browser.'
            : 'نمایش سه‌بعدی WebGL در این مرورگر در دسترس نیست.'}
        </div>
      )}

      {/* Projected Minimal Astronomical Labels (zero React re-renders per frame) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {GALAXY_LABELS.map((gl) => (
          <div
            key={gl.id}
            ref={(el) => {
              labelRefs.current[`gal-${gl.id}`] = el;
            }}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className="absolute top-0 left-0 flex items-center gap-1.5 whitespace-nowrap"
          >
            {gl.id === 'orion' && (
              <span className="h-2 w-2 rounded-full bg-sky-300 shadow-[0_0_8px_#7dd3fc]" />
            )}
            <span
              className={`text-[11px] tracking-wide drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] ${
                gl.isPrimary ? 'text-slate-100 font-semibold' : 'text-slate-300/75 font-medium'
              }`}
            >
              {isEn ? gl.en : gl.fa}
            </span>
          </div>
        ))}

        <div
          ref={(el) => {
            labelRefs.current.sun = el;
          }}
          style={{ opacity: 0, willChange: 'transform, opacity' }}
          className="absolute top-0 left-0 whitespace-nowrap text-[11px] font-semibold text-amber-200 tracking-wide drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]"
        >
          {isEn ? 'Sun' : 'خورشید'}
        </div>

        {SOLAR_PLANETS.map((pl) => (
          <div
            key={pl.id}
            ref={(el) => {
              labelRefs.current[`pl-${pl.id}`] = el;
            }}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
            className="absolute top-0 left-0 whitespace-nowrap text-[10.5px] font-medium text-slate-200/90 tracking-wide drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]"
          >
            {isEn ? pl.nameEn : pl.nameFa}
          </div>
        ))}
      </div>

      {/* Top Overlay: Clean Unboxed Title & Scale Readout */}
      <div className="pointer-events-none absolute top-6 left-6 right-6 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-md">
          <div className="flex items-center gap-2 text-white/95">
            {isSolarSystemView ? (
              <Sun className="w-4 h-4 text-amber-300" />
            ) : (
              <Sparkles className="w-4 h-4 text-sky-300" />
            )}
            <h2 className="text-sm font-semibold tracking-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
              {isSolarSystemView
                ? isEn
                  ? 'Solar System · Orion Spur'
                  : 'منظومه شمسی · بازوی شکارچی'
                : isEn
                ? 'Milky Way Galaxy'
                : 'کهکشان راه شیری'}
            </h2>
          </div>
          <p className="mt-1 text-[11.5px] text-slate-300/75 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
            {isSolarSystemView
              ? isEn
                ? 'Drag to orbit · Scroll down to zoom out to the galaxy'
                : 'بکشید برای چرخش · اسکرول به پایین برای بازگشت به کهکشان'
              : isEn
              ? 'Drag to orbit · Scroll in to dive into the Solar System'
              : 'بکشید برای چرخش · اسکرول کنید تا وارد منظومه شمسی شوید'}
          </p>
        </div>

        <div className="text-[11px] font-mono text-slate-200/80 tracking-wide drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
          {zoomPercent < 28
            ? isEn
              ? '100,000 LY'
              : '۱۰۰,۰۰۰ سال نوری'
            : zoomPercent < 52
            ? isEn
              ? '26,000 LY · Orion Arm'
              : '۲۶,۰۰۰ سال نوری · بازوی شکارچی'
            : isEn
            ? '30 AU · Solar System'
            : '۳۰ واحد نجومی · منظومه شمسی'}
        </div>
      </div>

      {/* Bottom Minimal Interactive Scale Bar */}
      <div className="absolute bottom-6 left-6 right-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-full bg-slate-950/55 border border-white/10 backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleSetZoomTarget(0)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-medium transition cursor-pointer ${
              !isSolarSystemView
                ? 'bg-white/15 text-white'
                : 'text-slate-300/80 hover:text-white'
            }`}
          >
            <Orbit className="w-3.5 h-3.5" />
            <span>{isEn ? 'Milky Way' : 'راه شیری'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSetZoomTarget(0.84)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-medium transition cursor-pointer ${
              isSolarSystemView
                ? 'bg-amber-400/20 text-amber-200'
                : 'text-slate-300/80 hover:text-white'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>{isEn ? 'Solar System' : 'منظومه شمسی'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-950/55 border border-white/10 backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleSetZoomTarget(targetZoomRef.current - 0.18)}
            title={isEn ? 'Zoom Out' : 'دورنمایی'}
            className="p-1 text-slate-300/80 hover:text-white transition cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>

          <input
            type="range"
            min={0}
            max={100}
            value={zoomPercent}
            onChange={(e) => handleSetZoomTarget(Number(e.target.value) / 100)}
            className="w-24 sm:w-32 accent-sky-300 cursor-pointer h-1 bg-white/15 rounded-full"
          />

          <span className="text-[11px] font-mono text-slate-200/90 w-8 text-right">
            {zoomPercent}%
          </span>

          <button
            type="button"
            onClick={() => handleSetZoomTarget(targetZoomRef.current + 0.18)}
            title={isEn ? 'Zoom In' : 'نزدیک‌نمایی'}
            className="p-1 text-slate-300/80 hover:text-white transition cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => resetViewRef.current?.()}
            title={isEn ? 'Reset View' : 'بازنشانی نما'}
            className="p-1 pl-2 border-l border-white/10 text-slate-300/75 hover:text-white transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
