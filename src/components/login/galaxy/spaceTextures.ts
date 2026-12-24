import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import worldAtlas from 'world-atlas/countries-110m.json';

export interface SpaceTextureBundle {
  mercury: THREE.CanvasTexture;
  venus: THREE.CanvasTexture;
  earth: THREE.CanvasTexture;
  earthClouds: THREE.CanvasTexture;
  moon: THREE.CanvasTexture;
  mars: THREE.CanvasTexture;
  jupiter: THREE.CanvasTexture;
  saturn: THREE.CanvasTexture;
  saturnRing: THREE.CanvasTexture;
  uranus: THREE.CanvasTexture;
  uranusRing: THREE.CanvasTexture;
  neptune: THREE.CanvasTexture;
  starSprite: THREE.CanvasTexture;
  softGlowSprite: THREE.CanvasTexture;
  dustSprite: THREE.CanvasTexture;
  sunFlareSprite: THREE.CanvasTexture;
  dispose: () => void;
}

// Fast deterministic 3D value noise so spherical textures have zero seams at ±180° or poles
function hash3(x: number, y: number, z: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;
  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;
  return nxy0 + (nxy1 - nxy0) * uz;
}

function fbm3(x: number, y: number, z: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3(x * freq, y * freq, z * freq);
    freq *= 2.08;
    amp *= 0.5;
  }
  return value;
}

function clamp(v: number, min = 0, max = 1): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function mixRgb(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): [number, number, number] {
  const k = clamp(t);
  return [lerp(c1[0], c2[0], k), lerp(c1[1], c2[1], k), lerp(c1[2], c2[2], k)];
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finishTexture(
  canvas: HTMLCanvasElement,
  isColor = true,
  wrapX: THREE.Wrapping = THREE.RepeatWrapping
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrapX;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function sphereCoords(u: number, v: number): [number, number, number] {
  const phi = u * Math.PI * 2;
  const theta = v * Math.PI;
  const sinT = Math.sin(theta);
  return [sinT * Math.cos(phi), Math.cos(theta), sinT * Math.sin(phi)];
}

function paintEquirectangular(
  w: number,
  h: number,
  pixelFn: (x: number, y: number, z: number, lat: number, u: number, v: number) => [number, number, number, number]
): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const lat = 1 - Math.abs(v - 0.5) * 2; // 0 at poles, 1 at equator
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const [x, y, z] = sphereCoords(u, v);
      const [r, g, b, a] = pixelFn(x, y, z, lat, u, v);
      const idx = (py * w + px) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[idx + 3] = Math.max(0, Math.min(255, Math.round(a)));
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// Seeded crater helper for rocky moons/planets
function createCraters(seed: number, count: number): Array<{ x: number; y: number; z: number; r: number; depth: number }> {
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const craters = [];
  for (let i = 0; i < count; i++) {
    const z = rand() * 2 - 1;
    const phi = rand() * Math.PI * 2;
    const radXY = Math.sqrt(Math.max(0, 1 - z * z));
    craters.push({
      x: radXY * Math.cos(phi),
      y: z,
      z: radXY * Math.sin(phi),
      r: 0.045 + Math.pow(rand(), 2.2) * 0.24,
      depth: 0.35 + rand() * 0.65,
    });
  }
  return craters;
}

function traceRing(ctx: CanvasRenderingContext2D, ring: number[][], w: number, h: number) {
  if (!ring || ring.length < 2) return;
  let prevLon = ring[0][0];
  let started = false;
  for (let i = 0; i < ring.length; i++) {
    const [lon, lat] = ring[i];
    const x = ((lon + 180) / 360) * w;
    const y = ((90 - lat) / 180) * h;
    if (!started || Math.abs(lon - prevLon) > 180) {
      ctx.moveTo(x, y);
      started = true;
    } else {
      ctx.lineTo(x, y);
    }
    prevLon = lon;
  }
}

function buildEarthCanvas(): HTMLCanvasElement {
  const w = 1024;
  const h = 512;

  // Rasterize land mask using bundled world-atlas TopoJSON
  const [maskCanvas, maskCtx] = makeCanvas(w, h);
  maskCtx.fillStyle = '#000';
  maskCtx.fillRect(0, 0, w, h);
  maskCtx.fillStyle = '#fff';
  try {
    const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
    const countries = feature(topo, topo.objects.countries);
    const features = countries.type === 'FeatureCollection' ? countries.features : [countries];
    for (const f of features) {
      if (!('geometry' in f) || !f.geometry) continue;
      const geom = f.geometry;
      if (geom.type === 'Polygon') {
        maskCtx.beginPath();
        for (const ring of geom.coordinates) {
          traceRing(maskCtx, ring, w, h);
          maskCtx.closePath();
        }
        maskCtx.fill('evenodd');
      } else if (geom.type === 'MultiPolygon') {
        for (const poly of geom.coordinates) {
          maskCtx.beginPath();
          for (const ring of poly) {
            traceRing(maskCtx, ring, w, h);
            maskCtx.closePath();
          }
          maskCtx.fill('evenodd');
        }
      }
    }
  } catch {
    // Graceful fallback if atlas parsing fails
  }
  const maskData = maskCtx.getImageData(0, 0, w, h).data;

  const [canvas, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let py = 0; py < h; py++) {
    const v = (py + 0.5) / h;
    const absLat = Math.abs(v - 0.5) * 2; // 0 equator -> 1 poles
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / w;
      const [x, y, z] = sphereCoords(u, v);
      const idx = (py * w + px) * 4;
      const land = maskData[idx] / 255;

      const n = fbm3(x * 3.4, y * 3.4, z * 3.4, 4);
      const detail = fbm3(x * 9.5 + 4.1, y * 9.5, z * 9.5 - 2.3, 3);

      // Deep ocean vs turquoise coastal shelf
      const deepOcean: [number, number, number] = [9, 32, 74];
      const midOcean: [number, number, number] = [14, 62, 124];
      const oceanCol = mixRgb(deepOcean, midOcean, smoothstep(0.32, 0.78, n));

      // Land biomes: tropical forest, temperate green, arid desert, alpine rock, polar ice
      const forest: [number, number, number] = [34, 84, 50];
      const savanna: [number, number, number] = [88, 108, 60];
      const desert: [number, number, number] = [174, 146, 104];
      const mountain: [number, number, number] = [108, 98, 86];
      const ice: [number, number, number] = [232, 240, 248];

      const aridBelt = Math.exp(-Math.pow((absLat - 0.28) / 0.16, 2)) * smoothstep(0.35, 0.72, n);
      let landCol = mixRgb(forest, savanna, smoothstep(0.3, 0.75, detail));
      landCol = mixRgb(landCol, desert, aridBelt * 0.85);
      landCol = mixRgb(landCol, mountain, smoothstep(0.62, 0.88, detail) * 0.65);

      const iceFactor = smoothstep(0.76, 0.9, absLat + (n - 0.5) * 0.16);
      const finalLand = mixRgb(landCol, ice, iceFactor);
      const finalOcean = mixRgb(oceanCol, ice, smoothstep(0.86, 0.96, absLat + (n - 0.5) * 0.08));

      const rgb = mixRgb(finalOcean, finalLand, land);
      data[idx] = Math.round(rgb[0]);
      data[idx + 1] = Math.round(rgb[1]);
      data[idx + 2] = Math.round(rgb[2]);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function buildEarthCloudsCanvas(): HTMLCanvasElement {
  return paintEquirectangular(512, 256, (x, y, z) => {
    const warp = fbm3(x * 2.2 + 1.3, y * 2.6, z * 2.2 - 0.9, 3);
    const c = fbm3(x * 4.4 + warp * 1.4, y * 5.2, z * 4.4 - warp * 1.1, 4);
    const alpha = smoothstep(0.51, 0.79, c) * 0.88;
    return [246, 249, 255, alpha * 255];
  });
}

function buildRockyCanvas(
  w: number,
  h: number,
  seed: number,
  craterCount: number,
  baseLow: [number, number, number],
  baseHigh: [number, number, number],
  mariaCol: [number, number, number],
  mariaBias = 0.44
): HTMLCanvasElement {
  const craters = createCraters(seed, craterCount);
  return paintEquirectangular(w, h, (x, y, z) => {
    const n = fbm3(x * 3.1 + seed * 0.13, y * 3.1, z * 3.1 - seed * 0.07, 4);
    const fine = fbm3(x * 11.2, y * 11.2 + seed * 0.3, z * 11.2, 3);
    let rgb = mixRgb(baseLow, baseHigh, smoothstep(0.28, 0.76, n * 0.75 + fine * 0.25));
    const mariaMask = smoothstep(mariaBias + 0.08, mariaBias - 0.14, n);
    rgb = mixRgb(rgb, mariaCol, mariaMask * 0.65);

    let shade = 0;
    for (let i = 0; i < craters.length; i++) {
      const c = craters[i];
      const dx = x - c.x;
      const dy = y - c.y;
      const dz = z - c.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist < c.r * 1.25) {
        const nd = dist / c.r;
        if (nd < 0.82) {
          shade -= (1 - nd / 0.82) * 0.24 * c.depth;
        } else {
          const rim = 1 - Math.abs(nd - 0.98) / 0.27;
          shade += Math.max(0, rim) * 0.16 * c.depth;
        }
      }
    }
    return [rgb[0] * (1 + shade), rgb[1] * (1 + shade), rgb[2] * (1 + shade), 255];
  });
}

function buildVenusCanvas(): HTMLCanvasElement {
  return paintEquirectangular(512, 256, (x, y, z) => {
    const swirl = fbm3(x * 1.9, y * 4.5, z * 1.9, 3);
    const bands = Math.sin((y * 7.2 + swirl * 2.2) * Math.PI) * 0.5 + 0.5;
    const fine = fbm3(x * 4.2 + swirl * 1.6, y * 6.8, z * 4.2, 4);
    const c1: [number, number, number] = [174, 126, 72];
    const c2: [number, number, number] = [226, 194, 134];
    const c3: [number, number, number] = [243, 224, 180];
    let rgb = mixRgb(c1, c2, bands * 0.65 + fine * 0.35);
    rgb = mixRgb(rgb, c3, smoothstep(0.55, 0.9, fine) * 0.55);
    return [rgb[0], rgb[1], rgb[2], 255];
  });
}

function buildMarsCanvas(): HTMLCanvasElement {
  return paintEquirectangular(512, 256, (x, y, z, _lat, _u, v) => {
    const absLat = Math.abs(v - 0.5) * 2;
    const n = fbm3(x * 2.8 + 7.1, y * 2.8, z * 2.8 - 3.4, 4);
    const fine = fbm3(x * 9.0, y * 9.0, z * 9.0, 3);
    const canyon = Math.exp(-Math.pow((y + 0.1) / 0.08, 2)) * smoothstep(0.45, 0.78, Math.sin(x * 3.0 + z * 2.5) * 0.5 + 0.5);

    const rust: [number, number, number] = [184, 92, 54];
    const ochre: [number, number, number] = [212, 128, 82];
    const darkBasalt: [number, number, number] = [104, 54, 38];
    const polarCap: [number, number, number] = [238, 232, 224];

    let rgb = mixRgb(rust, ochre, smoothstep(0.32, 0.78, n * 0.7 + fine * 0.3));
    rgb = mixRgb(rgb, darkBasalt, smoothstep(0.52, 0.25, n) * 0.7 + canyon * 0.45);
    const cap = smoothstep(0.84, 0.94, absLat + (n - 0.5) * 0.1);
    rgb = mixRgb(rgb, polarCap, cap);
    return [rgb[0], rgb[1], rgb[2], 255];
  });
}

function buildJupiterCanvas(): HTMLCanvasElement {
  return paintEquirectangular(1024, 512, (x, y, z, _lat, u, v) => {
    const turb = fbm3(x * 2.6, y * 8.4, z * 2.6, 4);
    const fineTurb = fbm3(x * 6.5 + turb * 1.4, y * 16.0, z * 6.5 - turb, 3);
    const latCoord = y + (turb - 0.5) * 0.12 + (fineTurb - 0.5) * 0.04;

    // Alternating belts and zones
    const b1 = Math.sin(latCoord * 24.0) * 0.5 + 0.5;
    const b2 = Math.sin(latCoord * 11.5 + 1.1) * 0.5 + 0.5;
    const beltMix = b1 * 0.62 + b2 * 0.38;

    const cream: [number, number, number] = [232, 218, 194];
    const tan: [number, number, number] = [196, 154, 114];
    const rust: [number, number, number] = [166, 102, 68];
    const slate: [number, number, number] = [122, 108, 98];

    let rgb = mixRgb(cream, tan, smoothstep(0.28, 0.68, beltMix));
    rgb = mixRgb(rgb, rust, smoothstep(0.62, 0.94, b1) * 0.68);
    // Darken polar hoods
    const polar = smoothstep(0.72, 0.96, Math.abs(y));
    rgb = mixRgb(rgb, slate, polar * 0.72);

    // Great Red Spot around latitude -22°S (v ~ 0.62), longitude u ~ 0.36
    const du = (u - 0.36) * 2.0;
    const dv = (v - 0.62) * 3.8;
    const spotDist = Math.sqrt(du * du * 3.6 + dv * dv * 9.5);
    if (spotDist < 0.34) {
      const spotCore = smoothstep(0.34, 0.05, spotDist);
      const swirlRing = Math.sin(spotDist * 28.0 + turb * 3.0) * 0.5 + 0.5;
      const spotCol = mixRgb([188, 86, 56], [224, 128, 82], swirlRing * 0.55);
      rgb = mixRgb(rgb, spotCol, spotCore * 0.9);
    }

    return [rgb[0], rgb[1], rgb[2], 255];
  });
}

function buildSaturnCanvas(): HTMLCanvasElement {
  return paintEquirectangular(512, 256, (x, y, z) => {
    const turb = fbm3(x * 1.8, y * 7.2, z * 1.8, 3);
    const latCoord = y + (turb - 0.5) * 0.055;
    const b1 = Math.sin(latCoord * 26.0) * 0.5 + 0.5;
    const b2 = Math.sin(latCoord * 10.0 + 0.8) * 0.5 + 0.5;

    const paleGold: [number, number, number] = [234, 214, 174];
    const amber: [number, number, number] = [204, 176, 128];
    const olive: [number, number, number] = [154, 140, 112];

    let rgb = mixRgb(paleGold, amber, b1 * 0.62 + b2 * 0.38);
    rgb = mixRgb(rgb, olive, smoothstep(0.7, 0.98, Math.abs(y)) * 0.58);
    return [rgb[0], rgb[1], rgb[2], 255];
  });
}

function buildSaturnRingTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 32);
  const img = ctx.createImageData(512, 32);
  const data = img.data;

  for (let px = 0; px < 512; px++) {
    const t = px / 511; // 0 inner edge -> 1 outer edge
    let alpha = 0;
    let rgb: [number, number, number] = [218, 200, 168];

    // Inner C ring (faint dusky)
    if (t >= 0.04 && t < 0.22) {
      const k = smoothstep(0.04, 0.14, t);
      alpha = k * 0.26;
      rgb = [166, 152, 132];
    }
    // Bright dense B ring
    else if (t >= 0.22 && t < 0.59) {
      const fine = Math.sin(t * 210) * 0.1 + Math.sin(t * 480) * 0.05;
      alpha = clamp(0.78 + fine + smoothstep(0.22, 0.3, t) * 0.12, 0.55, 0.95);
      rgb = mixRgb([214, 194, 156], [244, 232, 206], Math.sin(t * 52) * 0.5 + 0.5);
    }
    // Cassini Division (sharp iconic dark gap!)
    else if (t >= 0.59 && t < 0.665) {
      alpha = 0.05;
      rgb = [120, 112, 102];
    }
    // Outer A ring with thin Encke gap
    else if (t >= 0.665 && t < 0.93) {
      const fine = Math.sin(t * 260) * 0.08;
      alpha = clamp(0.62 + fine, 0.38, 0.78);
      if (t > 0.855 && t < 0.875) alpha *= 0.12; // Encke gap
      rgb = mixRgb([196, 184, 160], [224, 212, 188], Math.cos(t * 95) * 0.5 + 0.5);
    }
    // Delicate outer F ring
    else if (t >= 0.955 && t < 0.98) {
      alpha = 0.28 * (1 - Math.abs(t - 0.9675) / 0.0125);
      rgb = [228, 218, 202];
    }

    for (let py = 0; py < 32; py++) {
      const idx = (py * 512 + px) * 4;
      data[idx] = Math.round(rgb[0]);
      data[idx + 1] = Math.round(rgb[1]);
      data[idx + 2] = Math.round(rgb[2]);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = finishTexture(canvas, true, THREE.ClampToEdgeWrapping);
  return tex;
}

function buildUranusCanvas(): HTMLCanvasElement {
  return paintEquirectangular(256, 128, (x, y, z) => {
    const n = fbm3(x * 2.1, y * 5.0, z * 2.1, 3);
    const band = Math.sin(y * 9.0) * 0.5 + 0.5;
    const base: [number, number, number] = [126, 204, 214];
    const pale: [number, number, number] = [174, 232, 238];
    const rgb = mixRgb(base, pale, band * 0.35 + n * 0.25 + smoothstep(0.45, 0.95, Math.abs(y)) * 0.3);
    return [rgb[0], rgb[1], rgb[2], 255];
  });
}

function buildUranusRingTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 16);
  const img = ctx.createImageData(256, 16);
  const data = img.data;
  for (let px = 0; px < 256; px++) {
    const t = px / 255;
    const r1 = Math.exp(-Math.pow((t - 0.28) / 0.03, 2)) * 0.24;
    const r2 = Math.exp(-Math.pow((t - 0.55) / 0.04, 2)) * 0.18;
    const r3 = Math.exp(-Math.pow((t - 0.84) / 0.028, 2)) * 0.34;
    const alpha = clamp(r1 + r2 + r3, 0, 0.42);
    for (let py = 0; py < 16; py++) {
      const idx = (py * 256 + px) * 4;
      data[idx] = 178;
      data[idx + 1] = 222;
      data[idx + 2] = 232;
      data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return finishTexture(canvas, true, THREE.ClampToEdgeWrapping);
}

function buildNeptuneCanvas(): HTMLCanvasElement {
  return paintEquirectangular(512, 256, (x, y, z, _lat, u, v) => {
    const turb = fbm3(x * 2.5, y * 7.8, z * 2.5, 3);
    const band = Math.sin((y + (turb - 0.5) * 0.09) * 18.0) * 0.5 + 0.5;
    const wisp = smoothstep(0.66, 0.88, fbm3(x * 5.0 + turb, y * 12.0, z * 5.0, 3));

    const deep: [number, number, number] = [30, 62, 168];
    const azure: [number, number, number] = [56, 108, 218];
    const cirrus: [number, number, number] = [168, 212, 250];

    let rgb = mixRgb(deep, azure, band * 0.72 + turb * 0.28);
    // Subtle dark vortex
    const du = (u - 0.58) * 2.2;
    const dv = (v - 0.56) * 4.2;
    const dSpot = Math.sqrt(du * du * 4.2 + dv * dv * 9.0);
    if (dSpot < 0.28) {
      rgb = mixRgb(rgb, [18, 34, 108], smoothstep(0.28, 0.06, dSpot) * 0.72);
    }
    rgb = mixRgb(rgb, cirrus, wisp * 0.45);
    return [rgb[0], rgb[1], rgb[2], 255];
  });
}

function buildRadialSprite(
  size: number,
  stops: Array<[number, string]>
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size, size);
  const half = size / 2;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [pos, col] of stops) {
    g.addColorStop(pos, col);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSunFlareSprite(): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);
  const c = size / 2;

  const glow = ctx.createRadialGradient(c, c, 0, c, c, c);
  glow.addColorStop(0.0, 'rgba(255, 252, 232, 0.95)');
  glow.addColorStop(0.14, 'rgba(255, 214, 130, 0.72)');
  glow.addColorStop(0.36, 'rgba(255, 148, 52, 0.24)');
  glow.addColorStop(0.68, 'rgba(220, 88, 20, 0.06)');
  glow.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Subtle natural diffraction spikes
  ctx.save();
  ctx.translate(c, c);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? c * 0.95 : c * 0.62;
    const spike = ctx.createLinearGradient(-len, 0, len, 0);
    spike.addColorStop(0, 'rgba(255, 230, 175, 0)');
    spike.addColorStop(0.45, 'rgba(255, 230, 175, 0.14)');
    spike.addColorStop(0.5, 'rgba(255, 250, 225, 0.42)');
    spike.addColorStop(0.55, 'rgba(255, 230, 175, 0.14)');
    spike.addColorStop(1, 'rgba(255, 230, 175, 0)');
    ctx.fillStyle = spike;
    ctx.fillRect(-len, -1.6, len * 2, 3.2);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildSpaceTextures(): SpaceTextureBundle {
  const mercury = finishTexture(
    buildRockyCanvas(256, 128, 17, 26, [118, 114, 110], [182, 178, 172], [86, 82, 80], 0.45)
  );
  const venus = finishTexture(buildVenusCanvas());
  const earth = finishTexture(buildEarthCanvas());
  const earthClouds = finishTexture(buildEarthCloudsCanvas());
  const moon = finishTexture(
    buildRockyCanvas(256, 128, 43, 30, [132, 134, 138], [202, 204, 208], [82, 84, 90], 0.42)
  );
  const mars = finishTexture(buildMarsCanvas());
  const jupiter = finishTexture(buildJupiterCanvas());
  const saturn = finishTexture(buildSaturnCanvas());
  const saturnRing = buildSaturnRingTexture();
  const uranus = finishTexture(buildUranusCanvas());
  const uranusRing = buildUranusRingTexture();
  const neptune = finishTexture(buildNeptuneCanvas());

  const starSprite = buildRadialSprite(64, [
    [0.0, 'rgba(255,255,255,1)'],
    [0.2, 'rgba(255,252,245,0.85)'],
    [0.5, 'rgba(210,225,255,0.18)'],
    [1.0, 'rgba(0,0,0,0)'],
  ]);

  const softGlowSprite = buildRadialSprite(128, [
    [0.0, 'rgba(255,248,232,0.92)'],
    [0.22, 'rgba(255,204,142,0.42)'],
    [0.55, 'rgba(130,145,215,0.09)'],
    [1.0, 'rgba(0,0,0,0)'],
  ]);

  const dustSprite = buildRadialSprite(128, [
    [0.0, 'rgba(255,255,255,0.65)'],
    [0.35, 'rgba(255,255,255,0.28)'],
    [0.72, 'rgba(255,255,255,0.05)'],
    [1.0, 'rgba(0,0,0,0)'],
  ]);

  const sunFlareSprite = buildSunFlareSprite();

  const all = [
    mercury,
    venus,
    earth,
    earthClouds,
    moon,
    mars,
    jupiter,
    saturn,
    saturnRing,
    uranus,
    uranusRing,
    neptune,
    starSprite,
    softGlowSprite,
    dustSprite,
    sunFlareSprite,
  ];

  return {
    mercury,
    venus,
    earth,
    earthClouds,
    moon,
    mars,
    jupiter,
    saturn,
    saturnRing,
    uranus,
    uranusRing,
    neptune,
    starSprite,
    softGlowSprite,
    dustSprite,
    sunFlareSprite,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
