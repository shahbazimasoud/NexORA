import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useLanguage } from '../../i18n';
import { buildEarthTextures } from './globe/earthTextures';
import {
  createAtmosphereHaloMaterial,
  createCloudsMaterial,
  createEarthMaterial,
  createStarfield,
  getGlobePalette,
} from './globe/earthShaders';
import { buildSatelliteModel, SatelliteKind } from './globe/satelliteFactory';

export type GlobeThemeType =
  | 'obsidian'
  | 'emerald'
  | 'cobalt'
  | 'rose'
  | 'amber'
  | 'light'
  | 'google-dark';

interface NetworkNode {
  id: string;
  name: string;
  nameFa: string;
  lat: number;
  lon: number;
  type: 'core' | 'gateway' | 'edge';
}

interface SatelliteSpec {
  id: string;
  name: string;
  nameFa: string;
  kind: SatelliteKind;
  orbitRadius: number;
  inclination: number;
  raan: number;
  speed: number;
  phase: number;
  beaconHex: string;
}

const EARTH_RADIUS = 1.65;

const GLOBAL_NODES: NetworkNode[] = [
  { id: 'thr', name: 'Tehran Core', nameFa: 'تهران', lat: 35.6892, lon: 51.389, type: 'core' },
  { id: 'dxb', name: 'Dubai GW', nameFa: 'دوبی', lat: 25.2048, lon: 55.2708, type: 'gateway' },
  { id: 'fra', name: 'Frankfurt IX', nameFa: 'فرانکفورت', lat: 50.1109, lon: 8.6821, type: 'core' },
  { id: 'lon', name: 'London BB', nameFa: 'لندن', lat: 51.5074, lon: -0.1278, type: 'core' },
  { id: 'ams', name: 'Amsterdam', nameFa: 'آمستردام', lat: 52.3676, lon: 4.9041, type: 'gateway' },
  { id: 'nyc', name: 'New York Hub', nameFa: 'نیویورک', lat: 40.7128, lon: -74.006, type: 'core' },
  { id: 'sfo', name: 'San Francisco', nameFa: 'سن‌فرانسیسکو', lat: 37.7749, lon: -122.4194, type: 'core' },
  { id: 'tyo', name: 'Tokyo IX', nameFa: 'توکیو', lat: 35.6762, lon: 139.6503, type: 'core' },
  { id: 'sin', name: 'Singapore', nameFa: 'سنگاپور', lat: 1.3521, lon: 103.8198, type: 'gateway' },
  { id: 'syd', name: 'Sydney', nameFa: 'سیدنی', lat: -33.8688, lon: 151.2093, type: 'edge' },
  { id: 'gru', name: 'Sao Paulo', nameFa: 'سائوپائولو', lat: -23.5505, lon: -46.6333, type: 'edge' },
  { id: 'jnb', name: 'Johannesburg', nameFa: 'ژوهانسبورگ', lat: -26.2041, lon: 28.0473, type: 'edge' },
  { id: 'bom', name: 'Mumbai', nameFa: 'بمبئی', lat: 19.076, lon: 72.8777, type: 'gateway' },
  { id: 'sto', name: 'Stockholm', nameFa: 'استکهلم', lat: 59.3293, lon: 18.0686, type: 'edge' },
  { id: 'ist', name: 'Istanbul', nameFa: 'استانبول', lat: 41.0082, lon: 28.9784, type: 'gateway' },
];

const ARC_PAIRS: Array<[number, number]> = [
  [0, 1],   // Tehran -> Dubai
  [0, 14],  // Tehran -> Istanbul
  [0, 2],   // Tehran -> Frankfurt
  [0, 12],  // Tehran -> Mumbai
  [1, 12],  // Dubai -> Mumbai
  [1, 11],  // Dubai -> Johannesburg
  [14, 2],  // Istanbul -> Frankfurt
  [2, 3],   // Frankfurt -> London
  [2, 4],   // Frankfurt -> Amsterdam
  [2, 13],  // Frankfurt -> Stockholm
  [3, 5],   // London -> New York
  [4, 5],   // Amsterdam -> New York
  [5, 6],   // New York -> San Francisco
  [5, 10],  // New York -> Sao Paulo
  [6, 7],   // San Francisco -> Tokyo
  [12, 8],  // Mumbai -> Singapore
  [8, 7],   // Singapore -> Tokyo
  [8, 9],   // Singapore -> Sydney
  [11, 10], // Johannesburg -> Sao Paulo
  [13, 3],  // Stockholm -> London
];

const SATELLITE_SPECS: SatelliteSpec[] = [
  {
    id: 'sat-horizon',
    name: 'HORIZON-1 (ISS)',
    nameFa: 'ایستگاه هورایزن ۱',
    kind: 'iss',
    orbitRadius: EARTH_RADIUS * 1.24,
    inclination: 0.56,
    raan: 0.45,
    speed: 0.19,
    phase: 0.35,
    beaconHex: '#38bdf8',
  },
  {
    id: 'sat-relay',
    name: 'ATLAS-RELAY',
    nameFa: 'رله اطلس ۲',
    kind: 'relay',
    orbitRadius: EARTH_RADIUS * 1.35,
    inclination: -0.78,
    raan: 2.15,
    speed: 0.145,
    phase: 2.1,
    beaconHex: '#34d399',
  },
  {
    id: 'sat-sentinel',
    name: 'SENTINEL-LEO',
    nameFa: 'ماهواره سنتینل ۳',
    kind: 'sentinel',
    orbitRadius: EARTH_RADIUS * 1.29,
    inclination: 1.08,
    raan: -1.15,
    speed: 0.165,
    phase: 4.2,
    beaconHex: '#f59e0b',
  },
];

// Exact match with Three.js SphereGeometry UV mapping (u=(lon+180)/360, v=(lat+90)/180)
function latLonToVector3(latDeg: number, lonDeg: number, radius: number): THREE.Vector3 {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  const cosLat = Math.cos(lat);
  return new THREE.Vector3(
    radius * cosLat * Math.cos(lon),
    radius * Math.sin(lat),
    -radius * cosLat * Math.sin(lon)
  );
}

// Compute 3D position along an inclined circular orbital plane
function computeOrbitPoint(
  radius: number,
  inclination: number,
  raan: number,
  angle: number,
  target: THREE.Vector3
): THREE.Vector3 {
  const x0 = Math.cos(angle) * radius;
  const z0 = Math.sin(angle) * radius;
  // Tilt by inclination around X axis
  const y1 = -z0 * Math.sin(inclination);
  const z1 = z0 * Math.cos(inclination);
  // Rotate by RAAN around Y axis
  const x2 = x0 * Math.cos(raan) + z1 * Math.sin(raan);
  const z2 = -x0 * Math.sin(raan) + z1 * Math.cos(raan);
  return target.set(x2, y1, z2);
}

// Create subtle soft radial sprite texture for glowing packet heads
function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.28, 'rgba(255,255,255,0.8)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.2)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

// Build smooth spherical great-circle elevated arc curve between two surface points
function buildArcCurve(p1: THREE.Vector3, p2: THREE.Vector3): THREE.CatmullRomCurve3 {
  const a = p1.clone().normalize();
  const b = p2.clone().normalize();
  const dist = a.distanceTo(b);
  const apexHeight = EARTH_RADIUS + Math.min(0.68, Math.max(0.14, dist * 0.34));
  const steps = 40;
  const pts: THREE.Vector3[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const dir = new THREE.Vector3().lerpVectors(a, b, t).normalize();
    const arcLift = Math.sin(t * Math.PI) * (apexHeight - EARTH_RADIUS);
    pts.push(dir.multiplyScalar(EARTH_RADIUS + arcLift + 0.008));
  }
  return new THREE.CatmullRomCurve3(pts);
}

interface NetworkGlobe3DProps {
  theme?: GlobeThemeType;
}

export const NetworkGlobe3D: React.FC<NetworkGlobe3DProps> = ({ theme = 'obsidian' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const labelLayerRef = useRef<HTMLDivElement | null>(null);
  const { isEn } = useLanguage();
  const [webglError, setWebglError] = useState(false);

  const palette = getGlobePalette(theme === 'light' ? 'obsidian' : theme);

  const [metrics, setMetrics] = useState({
    throughput: '894.2 Gbps',
    activeLinks: ARC_PAIRS.length,
    latency: '14.2 ms',
  });

  useEffect(() => {
    const interval = setInterval(() => {
      const tp = (862 + Math.random() * 68).toFixed(1);
      const lat = (13.4 + Math.random() * 1.9).toFixed(1);
      setMetrics({
        throughput: `${tp} Gbps`,
        activeLinks: ARC_PAIRS.length,
        latency: `${lat} ms`,
      });
    }, 2800);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    const host = canvasHostRef.current;
    const labelLayer = labelLayerRef.current;
    if (!container || !host) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

    setWebglError(false);
    const activePalette = getGlobePalette(theme === 'light' ? 'obsidian' : theme);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    renderer.setSize(width, height, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 120);
    camera.position.set(0, 0, 5.85);

    // Sun lighting from upper-right-front to sweep a dramatic terminator across Europe/Middle East/Asia
    const sunDir = new THREE.Vector3(1.15, 0.38, 0.55).normalize();

    const ambientLight = new THREE.AmbientLight(0x8bb4f7, 0.45);
    scene.add(ambientLight);
    const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.35);
    sunLight.position.copy(sunDir).multiplyScalar(12);
    scene.add(sunLight);
    const rimLight = new THREE.DirectionalLight(activePalette.atmosphere, 0.9);
    rimLight.position.set(-8, -3, -6);
    scene.add(rimLight);

    // Root globe group (user drags rotate this smoothly with inertia)
    const globeRoot = new THREE.Group();
    // Initial framing: center on Iran / Middle East / Europe / Africa with glowing night-to-day terminator
    globeRoot.rotation.y = -2.42;
    globeRoot.rotation.x = 0.38;
    scene.add(globeRoot);

    // 1. Real 3D Spectral Starfield with subtle Milky Way band
    const starfield = createStarfield(2800);
    scene.add(starfield.points);

    // 2. Real Natural Earth Procedural Textures + Custom GLSL Surface Shader
    const textures = buildEarthTextures();
    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 96, 64);
    const earthMat = createEarthMaterial(
      textures.dayMap,
      textures.nightMap,
      textures.surfaceDataMap,
      sunDir,
      activePalette
    );
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    globeRoot.add(earthMesh);

    // 3. Swirling Volumetric Cloud Layer
    const cloudGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.014, 72, 48);
    const cloudMat = createCloudsMaterial(textures.cloudMap, sunDir);
    const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
    globeRoot.add(cloudMesh);

    // 4. Subtle Atmospheric Scattering Outer Halo
    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.13, 64, 48);
    const atmoMat = createAtmosphereHaloMaterial(sunDir, activePalette);
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    scene.add(atmoMesh);

    // 5. Ultra-fine Enterprise Latitude/Longitude Graticule hovering faintly above surface
    const graticulePositions: number[] = [];
    const gratR = EARTH_RADIUS * 1.005;
    for (let lat = -60; lat <= 60; lat += 30) {
      for (let lon = -180; lon < 180; lon += 4) {
        const a = latLonToVector3(lat, lon, gratR);
        const b = latLonToVector3(lat, lon + 4, gratR);
        graticulePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
    for (let lon = -180; lon < 180; lon += 30) {
      for (let lat = -80; lat < 80; lat += 4) {
        const a = latLonToVector3(lat, lon, gratR);
        const b = latLonToVector3(lat + 4, lon, gratR);
        graticulePositions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
    const gratGeo = new THREE.BufferGeometry();
    gratGeo.setAttribute('position', new THREE.Float32BufferAttribute(graticulePositions, 3));
    const gratMat = new THREE.LineBasicMaterial({
      color: activePalette.rim,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
    });
    const graticule = new THREE.LineSegments(gratGeo, gratMat);
    globeRoot.add(graticule);

    // 6. Ground Datacenter Nodes (Flush beacon pillars + expanding pulse rings)
    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTex: THREE.Texture[] = [];
    const glowTex = createGlowSpriteTexture();
    disposableTex.push(glowTex);

    const nodeLocalPositions = GLOBAL_NODES.map((n) =>
      latLonToVector3(n.lat, n.lon, EARTH_RADIUS * 1.004)
    );

    const nodeRingGeo = new THREE.RingGeometry(0.018, 0.026, 28);
    const nodeCoreGeo = new THREE.SphereGeometry(0.016, 12, 10);
    const nodePillarGeo = new THREE.CylinderGeometry(0.0022, 0.0055, 1, 8);
    nodePillarGeo.translate(0, 0.5, 0);
    disposableGeos.push(nodeRingGeo, nodeCoreGeo, nodePillarGeo);

    interface NodeAnim {
      node: NetworkNode;
      localPos: THREE.Vector3;
      normal: THREE.Vector3;
      pulseRing: THREE.Mesh;
      ringMat: THREE.MeshBasicMaterial;
      phase: number;
    }
    const nodeAnims: NodeAnim[] = [];
    const upAxis = new THREE.Vector3(0, 1, 0);
    const zAxis = new THREE.Vector3(0, 0, 1);

    GLOBAL_NODES.forEach((node, idx) => {
      const pos = nodeLocalPositions[idx];
      const normal = pos.clone().normalize();
      const color =
        node.type === 'core'
          ? activePalette.arcPrimary
          : node.type === 'gateway'
          ? activePalette.satBeam
          : activePalette.arcSecondary;

      const coreMat = new THREE.MeshBasicMaterial({ color });
      disposableMats.push(coreMat);
      const coreMesh = new THREE.Mesh(nodeCoreGeo, coreMat);
      coreMesh.position.copy(pos);
      if (node.type === 'core') coreMesh.scale.setScalar(1.25);
      else if (node.type === 'edge') coreMesh.scale.setScalar(0.85);
      globeRoot.add(coreMesh);

      const pillarHeight = node.type === 'core' ? 0.095 : node.type === 'gateway' ? 0.068 : 0.048;
      const pillarMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposableMats.push(pillarMat);
      const pillar = new THREE.Mesh(nodePillarGeo, pillarMat);
      pillar.position.copy(pos);
      pillar.quaternion.setFromUnitVectors(upAxis, normal);
      pillar.scale.set(1, pillarHeight, 1);
      globeRoot.add(pillar);

      // Soft halo dot at tip
      const haloMat = new THREE.SpriteMaterial({
        map: glowTex,
        color,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposableMats.push(haloMat);
      const halo = new THREE.Sprite(haloMat);
      halo.position.copy(normal.clone().multiplyScalar(EARTH_RADIUS * 1.004 + pillarHeight));
      halo.scale.setScalar(node.type === 'core' ? 0.13 : 0.085);
      globeRoot.add(halo);

      // Expanding surface pulse ring
      const ringMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposableMats.push(ringMat);
      const pulseRing = new THREE.Mesh(nodeRingGeo, ringMat);
      pulseRing.position.copy(normal.clone().multiplyScalar(EARTH_RADIUS * 1.008));
      pulseRing.quaternion.setFromUnitVectors(zAxis, normal);
      globeRoot.add(pulseRing);

      nodeAnims.push({
        node,
        localPos: pos,
        normal,
        pulseRing,
        ringMat,
        phase: idx * 0.55,
      });
    });

    // 7. Great-Circle Fiber Arcs & Animated Glowing Packet Comets
    interface PacketAnim {
      curve: THREE.CatmullRomCurve3;
      head: THREE.Sprite;
      tailLine: THREE.Line;
      tailPositions: Float32Array;
      progress: number;
      speed: number;
      dir: 1 | -1;
    }
    const packets: PacketAnim[] = [];
    const TAIL_SEGMENTS = 14;

    ARC_PAIRS.forEach(([sIdx, tIdx], idx) => {
      const curve = buildArcCurve(nodeLocalPositions[sIdx], nodeLocalPositions[tIdx]);
      const pts = curve.getPoints(48);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const isPrimary = idx % 2 === 0;
      const arcColor = isPrimary ? activePalette.arcPrimary : activePalette.arcSecondary;
      const lineMat = new THREE.LineBasicMaterial({
        color: arcColor,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposableGeos.push(lineGeo);
      disposableMats.push(lineMat);
      globeRoot.add(new THREE.Line(lineGeo, lineMat));

      // Create 1-2 animated packet comets traveling smoothly along this fiber arc
      const pktCount = idx % 3 === 0 ? 2 : 1;
      for (let p = 0; p < pktCount; p++) {
        const spriteMat = new THREE.SpriteMaterial({
          map: glowTex,
          color: arcColor,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposableMats.push(spriteMat);
        const head = new THREE.Sprite(spriteMat);
        head.scale.setScalar(0.075);
        globeRoot.add(head);

        const tailPositions = new Float32Array(TAIL_SEGMENTS * 3);
        const tailColors = new Float32Array(TAIL_SEGMENTS * 3);
        for (let k = 0; k < TAIL_SEGMENTS; k++) {
          const fade = 1 - k / (TAIL_SEGMENTS - 1);
          tailColors[k * 3] = arcColor.r * fade;
          tailColors[k * 3 + 1] = arcColor.g * fade;
          tailColors[k * 3 + 2] = arcColor.b * fade;
        }
        const tailGeo = new THREE.BufferGeometry();
        tailGeo.setAttribute('position', new THREE.BufferAttribute(tailPositions, 3));
        tailGeo.setAttribute('color', new THREE.BufferAttribute(tailColors, 3));
        const tailMat = new THREE.LineBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposableGeos.push(tailGeo);
        disposableMats.push(tailMat);
        const tailLine = new THREE.Line(tailGeo, tailMat);
        globeRoot.add(tailLine);

        packets.push({
          curve,
          head,
          tailLine,
          tailPositions,
          progress: (idx * 0.19 + p * 0.52) % 1,
          speed: 0.16 + (idx % 5) * 0.032,
          dir: p % 2 === 0 ? 1 : -1,
        });
      }
    });

    // 8. Composite Multi-Part 3D Orbital Satellites & Translucent Orbit Rings
    interface SatelliteRuntime {
      spec: SatelliteSpec;
      built: ReturnType<typeof buildSatelliteModel>;
      angle: number;
      pos: THREE.Vector3;
    }
    const satellites: SatelliteRuntime[] = [];

    SATELLITE_SPECS.forEach((spec) => {
      // Orbit ring path
      const orbitPts: THREE.Vector3[] = [];
      const segs = 128;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        orbitPts.push(computeOrbitPoint(spec.orbitRadius, spec.inclination, spec.raan, a, new THREE.Vector3()));
      }
      const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
      const orbitMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(spec.beaconHex),
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposableGeos.push(orbitGeo);
      disposableMats.push(orbitMat);
      globeRoot.add(new THREE.Line(orbitGeo, orbitMat));

      const built = buildSatelliteModel(spec.kind, spec.beaconHex);
      globeRoot.add(built.group);
      satellites.push({
        spec,
        built,
        angle: spec.phase,
        pos: new THREE.Vector3(),
      });
    });

    // 9. Dynamic Satellite-to-Ground Downlink Beams & Inter-Satellite Laser Links (ISL)
    const maxLinks = 6;
    const linkLines: Array<{
      line: THREE.Line;
      positions: Float32Array;
      mat: THREE.LineBasicMaterial;
    }> = [];
    for (let i = 0; i < maxLinks; i++) {
      const positions = new Float32Array(6);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const m = new THREE.LineBasicMaterial({
        color: i < 3 ? activePalette.satBeam : new THREE.Color('#e2f7ff'),
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposableGeos.push(g);
      disposableMats.push(m);
      const l = new THREE.Line(g, m);
      globeRoot.add(l);
      linkLines.push({ line: l, positions, mat: m });
    }

    // 10. Floating Crisp HTML Labels Layer (front hemisphere only, zero overlap soup)
    const nodeLabelEls: HTMLDivElement[] = [];
    const satLabelEls: HTMLDivElement[] = [];
    if (labelLayer) {
      labelLayer.innerHTML = '';
      GLOBAL_NODES.forEach((node) => {
        if (node.type === 'edge') return; // Keep labels clean & uncrowded: core + key gateways
        const el = document.createElement('div');
        el.style.position = 'absolute';
        el.style.top = '0';
        el.style.left = '0';
        el.style.pointerEvents = 'none';
        el.style.willChange = 'transform, opacity';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.gap = '5px';
        el.style.fontSize = node.type === 'core' ? '10px' : '9px';
        el.style.fontFamily = isEn
          ? '"JetBrains Mono", ui-monospace, monospace'
          : '"Vazirmatn", sans-serif';
        el.style.letterSpacing = isEn ? '0.04em' : '0';
        el.style.color = node.type === 'core' ? 'rgba(241,245,249,0.92)' : 'rgba(203,213,225,0.78)';
        el.style.textShadow = '0 1px 6px rgba(2,6,23,0.95)';
        el.style.whiteSpace = 'nowrap';
        el.innerHTML = `<span style="width:4px;height:4px;border-radius:9999px;background:${activePalette.accentHex};box-shadow:0 0 6px ${activePalette.accentHex};display:inline-block;"></span><span>${isEn ? node.name : node.nameFa}</span>`;
        el.dataset.nodeId = node.id;
        labelLayer.appendChild(el);
        nodeLabelEls.push(el);
      });

      SATELLITE_SPECS.forEach((spec) => {
        const el = document.createElement('div');
        el.style.position = 'absolute';
        el.style.top = '0';
        el.style.left = '0';
        el.style.pointerEvents = 'none';
        el.style.willChange = 'transform, opacity';
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.gap = '5px';
        el.style.fontSize = '9.5px';
        el.style.fontWeight = '600';
        el.style.fontFamily = isEn
          ? '"JetBrains Mono", ui-monospace, monospace'
          : '"Vazirmatn", sans-serif';
        el.style.color = 'rgba(226,232,240,0.92)';
        el.style.textShadow = '0 1px 6px rgba(2,6,23,0.95)';
        el.style.whiteSpace = 'nowrap';
        el.innerHTML = `<span style="width:5px;height:5px;border-radius:9999px;background:${spec.beaconHex};box-shadow:0 0 8px ${spec.beaconHex};display:inline-block;"></span><span>${isEn ? spec.name : spec.nameFa}</span>`;
        labelLayer.appendChild(el);
        satLabelEls.push(el);
      });
    }

    // 11. Smooth Drag Inertia & Gentle Clamped Zoom Controls
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let velY = 0;
    let velX = 0;
    let targetZoom = 5.85;
    let currentZoom = 5.85;
    let idleTime = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      velX = 0;
      velY = 0;
      idleTime = 0;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      velY = dx * 0.0052;
      velX = dy * 0.0052;
      globeRoot.rotation.y += velY;
      globeRoot.rotation.x = Math.max(-1.15, Math.min(1.15, globeRoot.rotation.x + velX));
      idleTime = 0;
    };

    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      try {
        renderer.domElement.releasePointerCapture?.(e.pointerId);
      } catch {}
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetZoom = Math.max(3.85, Math.min(8.2, targetZoom + e.deltaY * 0.0022));
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    // Pre-allocated temp vectors for zero GC churn per frame
    const tempVec = new THREE.Vector3();
    const tempNormal = new THREE.Vector3();
    const tempToCam = new THREE.Vector3();
    const tempLook = new THREE.Vector3();
    const tmpNextPos = new THREE.Vector3();
    const worldMatrix = new THREE.Matrix4();
    const nodeWorldCache = GLOBAL_NODES.map(() => new THREE.Vector3());

    const clock = new THREE.Clock();
    let elapsed = 0;
    let rafId = 0;

    const projectToScreen = (
      worldPos: THREE.Vector3,
      w: number,
      h: number,
      out: { x: number; y: number; visible: boolean }
    ) => {
      tempVec.copy(worldPos).project(camera);
      out.visible = tempVec.z < 1 && tempVec.z > -1;
      out.x = (tempVec.x * 0.5 + 0.5) * w;
      out.y = (-tempVec.y * 0.5 + 0.5) * h;
    };

    const projOut = { x: 0, y: 0, visible: false };

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.05);
      elapsed += prefersReducedMotion ? delta * 0.15 : delta;

      // Smooth inertial damping & idle auto-rotation
      if (!isDragging) {
        globeRoot.rotation.y += velY;
        globeRoot.rotation.x = Math.max(-1.15, Math.min(1.15, globeRoot.rotation.x + velX));
        velY *= 0.94;
        velX *= 0.94;
        idleTime += delta;
        if (!prefersReducedMotion && idleTime > 1.2) {
          globeRoot.rotation.y += delta * 0.055;
        }
      }

      // Smooth zoom lerp
      currentZoom += (targetZoom - currentZoom) * 0.08;
      camera.position.z = currentZoom;

      // Gently drift cloud layer and starfield parallax
      cloudMat.uniforms.uOffset.value = (elapsed * 0.0042) % 1;
      earthMat.uniforms.uTime.value = elapsed;
      (starfield.points.material as THREE.ShaderMaterial).uniforms.uTime.value = elapsed;
      starfield.points.rotation.y = elapsed * 0.004;

      // Update expanding ground node pulse rings
      nodeAnims.forEach((na) => {
        const t = ((elapsed * 0.7 + na.phase) % 1.8) / 1.8;
        const scale = 0.65 + t * (na.node.type === 'core' ? 2.4 : 1.7);
        na.pulseRing.scale.setScalar(scale);
        na.ringMat.opacity = (1 - t) * (na.node.type === 'core' ? 0.58 : 0.38);
      });

      // Update glowing packet comets traveling along great-circle arcs
      packets.forEach((pkt) => {
        pkt.progress = (pkt.progress + delta * pkt.speed * pkt.dir + 1) % 1;
        pkt.curve.getPoint(pkt.progress, tempVec);
        pkt.head.position.copy(tempVec);

        const posArr = pkt.tailPositions;
        for (let k = 0; k < TAIL_SEGMENTS; k++) {
          const backT = pkt.progress - k * 0.009 * pkt.dir;
          const clampedT = Math.max(0, Math.min(1, backT));
          pkt.curve.getPoint(clampedT, tmpNextPos);
          posArr[k * 3] = tmpNextPos.x;
          posArr[k * 3 + 1] = tmpNextPos.y;
          posArr[k * 3 + 2] = tmpNextPos.z;
        }
        pkt.tailLine.geometry.attributes.position.needsUpdate = true;
      });

      // Update 3D orbital satellites (nadir attitude + wingtip beacon strobe)
      satellites.forEach((sat) => {
        sat.angle += delta * sat.spec.speed;
        computeOrbitPoint(
          sat.spec.orbitRadius,
          sat.spec.inclination,
          sat.spec.raan,
          sat.angle,
          sat.pos
        );
        sat.built.group.position.copy(sat.pos);
        // Tangent heading with nadir oriented cleanly toward Earth center
        computeOrbitPoint(
          sat.spec.orbitRadius,
          sat.spec.inclination,
          sat.spec.raan,
          sat.angle + 0.05,
          tmpNextPos
        );
        sat.built.group.up.copy(sat.pos).normalize();
        sat.built.group.lookAt(tmpNextPos);

        const strobe = Math.sin(elapsed * 4.5 + sat.spec.phase * 2) > 0.35;
        sat.built.beaconMaterial.color.set(strobe ? sat.spec.beaconHex : '#334155');
        sat.built.laserMaterial.color.set(strobe ? '#a5f3fc' : activePalette.satBeam);
      });

      // Update globe matrix before computing world positions for beams & labels
      globeRoot.updateMatrixWorld(true);
      worldMatrix.copy(globeRoot.matrixWorld);

      GLOBAL_NODES.forEach((_, idx) => {
        nodeWorldCache[idx].copy(nodeLocalPositions[idx]).applyMatrix4(worldMatrix);
      });

      // Dynamic live downlink beams (slots 0..2: satellite -> nearest ground hub)
      satellites.forEach((sat, sIdx) => {
        const slot = linkLines[sIdx];
        if (!slot) return;
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let nIdx = 0; nIdx < nodeLocalPositions.length; nIdx++) {
          const d = sat.pos.distanceTo(nodeLocalPositions[nIdx]);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = nIdx;
          }
        }
        if (bestIdx >= 0 && bestDist < 1.18) {
          const nPos = nodeLocalPositions[bestIdx];
          slot.positions[0] = sat.pos.x;
          slot.positions[1] = sat.pos.y;
          slot.positions[2] = sat.pos.z;
          slot.positions[3] = nPos.x;
          slot.positions[4] = nPos.y;
          slot.positions[5] = nPos.z;
          slot.line.geometry.attributes.position.needsUpdate = true;
          slot.mat.opacity = Math.max(0, (1.18 - bestDist) * 0.72);
        } else {
          slot.mat.opacity = 0;
        }
      });

      // Dynamic Inter-Satellite Laser Links (slots 3..5)
      const islPairs: Array<[number, number]> = [
        [0, 1],
        [1, 2],
        [0, 2],
      ];
      islPairs.forEach(([aIdx, bIdx], k) => {
        const slot = linkLines[3 + k];
        if (!slot) return;
        const a = satellites[aIdx].pos;
        const b = satellites[bIdx].pos;
        const dist = a.distanceTo(b);
        // Quick line-of-sight check so laser doesn't pierce through Earth core
        const mid = tempLook.copy(a).add(b).multiplyScalar(0.5);
        if (dist < 3.4 && mid.length() > EARTH_RADIUS * 0.94) {
          slot.positions[0] = a.x;
          slot.positions[1] = a.y;
          slot.positions[2] = a.z;
          slot.positions[3] = b.x;
          slot.positions[4] = b.y;
          slot.positions[5] = b.z;
          slot.line.geometry.attributes.position.needsUpdate = true;
          slot.mat.opacity = Math.max(0.08, (3.4 - dist) * 0.16);
        } else {
          slot.mat.opacity = 0;
        }
      });

      renderer.render(scene, camera);

      // Update projected crisp HTML labels (only on front hemisphere facing camera)
      const viewW = container.clientWidth;
      const viewH = container.clientHeight;
      if (labelLayer && viewW > 0 && viewH > 0) {
        let labelIdx = 0;
        GLOBAL_NODES.forEach((node, idx) => {
          if (node.type === 'edge') return;
          const el = nodeLabelEls[labelIdx++];
          if (!el) return;
          const wPos = nodeWorldCache[idx];
          tempNormal.copy(wPos).normalize();
          tempToCam.copy(camera.position).sub(wPos).normalize();
          const facing = tempNormal.dot(tempToCam);
          if (facing > 0.22) {
            projectToScreen(wPos, viewW, viewH, projOut);
            if (projOut.visible) {
              const alpha = Math.min(1, (facing - 0.22) / 0.35);
              el.style.opacity = alpha.toFixed(2);
              el.style.transform = `translate3d(${(projOut.x + 8).toFixed(1)}px, ${(projOut.y - 7).toFixed(1)}px, 0)`;
              return;
            }
          }
          el.style.opacity = '0';
        });

        satellites.forEach((sat, idx) => {
          const el = satLabelEls[idx];
          if (!el) return;
          tempLook.copy(sat.pos).applyMatrix4(worldMatrix);
          const behindEarth = tempLook.z < -0.25 && Math.hypot(tempLook.x, tempLook.y) < EARTH_RADIUS * 0.96;
          if (!behindEarth) {
            projectToScreen(tempLook, viewW, viewH, projOut);
            if (projOut.visible) {
              const alpha = tempLook.z > 0 ? 0.92 : 0.45;
              el.style.opacity = alpha.toFixed(2);
              el.style.transform = `translate3d(${(projOut.x + 14).toFixed(1)}px, ${(projOut.y - 10).toFixed(1)}px, 0)`;
              return;
            }
          }
          el.style.opacity = '0';
        });
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);

      textures.dispose();
      starfield.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      gratGeo.dispose();
      gratMat.dispose();
      satellites.forEach((s) => s.built.dispose());
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTex.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
      if (labelLayer) {
        labelLayer.innerHTML = '';
      }
    };
  }, [theme, isEn]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[480px] flex items-center justify-center overflow-hidden select-none text-slate-100"
      style={{
        background: `radial-gradient(circle at 52% 48%, ${palette.bgInner} 0%, ${palette.bgOuter} 70%, #010205 100%)`,
      }}
    >
      {/* Subtle ambient deep-space nebula glow behind the planet */}
      <div
        className="absolute inset-0 pointer-events-none opacity-35"
        style={{
          background: `radial-gradient(circle at 66% 32%, ${palette.accentHex}22 0%, transparent 45%), radial-gradient(circle at 28% 72%, rgba(99,102,241,0.16) 0%, transparent 48%)`,
        }}
      />

      {/* Three.js WebGL Mount */}
      <div
        ref={canvasHostRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing z-10"
      />

      {/* Projected Front-Hemisphere Labels Layer */}
      <div ref={labelLayerRef} className="absolute inset-0 overflow-hidden pointer-events-none z-20" />

      {webglError && (
        <div className="relative z-30 text-center px-6 text-slate-300 text-xs">
          {isEn
            ? '3D Earth view requires WebGL acceleration.'
            : 'نمایش سه‌بعدی کره زمین نیازمند پشتیبانی WebGL در مرورگر است.'}
        </div>
      )}

      {/* Minimalist Top Typography Header (Zero Pill Clutter) */}
      <div className="absolute top-7 left-7 right-7 flex items-start justify-between gap-4 z-30 pointer-events-none">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] uppercase text-slate-200/90">
            <span
              className="w-1.5 h-1.5 rounded-full animate-pulse"
              style={{ backgroundColor: palette.accentHex, boxShadow: `0 0 8px ${palette.accentHex}` }}
            />
            <span>
              {isEn ? 'Global Mesh & Orbital Network' : 'شبکه جهانی و منظومه ماهواره‌ای'}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-400/90 font-normal">
            {isEn
              ? 'Drag to rotate · Scroll to zoom'
              : 'برای چرخش بکشید · برای زوم اسکرول کنید'}
          </p>
        </div>

        <div className="hidden xl:flex items-center gap-3 text-[11px] font-mono text-slate-400/85">
          <span>{GLOBAL_NODES.length} {isEn ? 'hubs' : 'گره'}</span>
          <span aria-hidden="true">·</span>
          <span>{SATELLITE_SPECS.length} {isEn ? 'satellites' : 'ماهواره مداری'}</span>
        </div>
      </div>

      {/* Quiet Bottom Live Telemetry Strip */}
      <div className="absolute bottom-7 left-7 right-7 flex flex-wrap items-end justify-between gap-6 z-30 pointer-events-none border-t border-white/10 pt-3.5">
        <div className="flex items-center gap-8">
          <div>
            <div className="text-[10px] tracking-wider uppercase text-slate-400/80">
              {isEn ? 'Throughput' : 'پهنای باند'}
            </div>
            <div className="text-sm font-semibold font-mono text-slate-100 mt-0.5 tabular-nums">
              {metrics.throughput}
            </div>
          </div>
          <div className="w-px h-7 bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-[10px] tracking-wider uppercase text-slate-400/80">
              {isEn ? 'Latency' : 'تاخیر'}
            </div>
            <div className="text-sm font-semibold font-mono text-slate-100 mt-0.5 tabular-nums">
              {metrics.latency}
            </div>
          </div>
          <div className="w-px h-7 bg-white/10 hidden sm:block" aria-hidden="true" />
          <div className="hidden sm:block">
            <div className="text-[10px] tracking-wider uppercase text-slate-400/80">
              {isEn ? 'Fiber Trunks' : 'لینک‌های فعال'}
            </div>
            <div className="text-sm font-semibold font-mono text-slate-100 mt-0.5 tabular-nums">
              {metrics.activeLinks}
            </div>
          </div>
        </div>

        <div className="text-[10px] font-mono text-slate-500 hidden md:block">
          LEO · ISL · Natural Earth
        </div>
      </div>
    </div>
  );
};
