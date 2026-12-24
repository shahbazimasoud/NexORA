import * as THREE from 'three';
import { feature, mesh } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import worldAtlas from 'world-atlas/countries-110m.json';

export interface EarthTextureBundle {
  dayMap: THREE.CanvasTexture;
  nightMap: THREE.CanvasTexture;
  surfaceDataMap: THREE.CanvasTexture; // R = oceanMask (1=ocean,0=land), G = elevation, B = border/coastline glow
  cloudMap: THREE.CanvasTexture;
  dispose: () => void;
}

// Seeded fast 3D value noise (zero seam at +-180 deg, zero polar pinching)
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
    freq *= 2.07;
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

// Convert GeoJSON ring coordinates safely across the antimeridian (±180°)
function traceRingOnCanvas(
  ctx: CanvasRenderingContext2D,
  ring: number[][],
  w: number,
  h: number
) {
  if (!ring || ring.length < 2) return;
  let prevLon = ring[0][0];
  let started = false;

  for (let i = 0; i < ring.length; i++) {
    const [lon, lat] = ring[i];
    const x = ((lon + 180) / 360) * w;
    const y = ((90 - lat) / 180) * h;

    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else if (Math.abs(lon - prevLon) > 180) {
      // Antimeridian jump: break sub-path to avoid horizontal streak
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
    prevLon = lon;
  }
}

function drawPolygonCollection(
  ctx: CanvasRenderingContext2D,
  geo: any,
  w: number,
  h: number,
  mode: 'fill' | 'stroke'
) {
  const features = geo.type === 'FeatureCollection' ? geo.features : [geo];
  for (const f of features) {
    const geom = f.geometry || f;
    if (!geom) continue;
    if (geom.type === 'Polygon') {
      ctx.beginPath();
      for (const ring of geom.coordinates) {
        traceRingOnCanvas(ctx, ring, w, h);
        if (mode === 'fill') ctx.closePath();
      }
      if (mode === 'fill') ctx.fill('evenodd');
      else ctx.stroke();
    } else if (geom.type === 'MultiPolygon') {
      ctx.beginPath();
      for (const poly of geom.coordinates) {
        for (const ring of poly) {
          traceRingOnCanvas(ctx, ring, w, h);
          if (mode === 'fill') ctx.closePath();
        }
      }
      if (mode === 'fill') ctx.fill('evenodd');
      else ctx.stroke();
    } else if (geom.type === 'MultiLineString') {
      ctx.beginPath();
      for (const line of geom.coordinates) {
        traceRingOnCanvas(ctx, line, w, h);
      }
      ctx.stroke();
    } else if (geom.type === 'LineString') {
      ctx.beginPath();
      traceRingOnCanvas(ctx, geom.coordinates, w, h);
      ctx.stroke();
    }
  }
}

// Major real-world metropolitan night-light hubs [lat, lon, intensity, radiusDeg]
const CITY_CLUSTERS: Array<[number, number, number, number]> = [
  // Iran & Middle East
  [35.69, 51.39, 1.0, 3.2],   // Tehran
  [36.30, 59.60, 0.72, 2.2],  // Mashhad
  [32.65, 51.67, 0.78, 2.4],  // Isfahan
  [29.59, 52.58, 0.65, 2.0],  // Shiraz
  [38.08, 46.29, 0.68, 2.2],  // Tabriz
  [31.32, 48.67, 0.58, 2.0],  // Ahvaz
  [25.20, 55.27, 1.0, 3.2],   // Dubai / Abu Dhabi
  [25.28, 51.53, 0.75, 2.0],  // Doha
  [29.37, 47.98, 0.78, 2.1],  // Kuwait
  [24.71, 46.68, 0.92, 3.0],  // Riyadh
  [21.54, 39.17, 0.80, 2.4],  // Jeddah / Mecca
  [33.31, 44.36, 0.82, 2.6],  // Baghdad
  [32.08, 34.78, 0.88, 2.3],  // Levant coast
  [30.04, 31.24, 1.0, 3.5],   // Cairo & Nile Delta
  [25.70, 32.64, 0.55, 2.0],  // Upper Nile
  // Europe
  [41.01, 28.98, 0.96, 3.0],  // Istanbul
  [39.93, 32.86, 0.75, 2.4],  // Ankara
  [51.51, -0.13, 1.0, 4.2],   // London / UK
  [53.48, -2.24, 0.82, 2.8],  // Northern England
  [48.86, 2.35, 1.0, 4.0],    // Paris
  [50.11, 8.68, 1.0, 4.5],    // Frankfurt / Ruhr
  [52.37, 4.90, 0.98, 3.8],   // Benelux
  [52.52, 13.40, 0.92, 3.2],  // Berlin
  [48.14, 11.58, 0.84, 2.8],  // Munich
  [45.46, 9.19, 0.96, 3.6],   // Milan / Northern Italy
  [41.90, 12.50, 0.88, 2.8],  // Rome
  [40.42, -3.70, 0.90, 3.0],  // Madrid
  [41.39, 2.17, 0.85, 2.5],   // Barcelona
  [38.72, -9.14, 0.72, 2.2],  // Lisbon
  [59.33, 18.07, 0.78, 2.6],  // Stockholm
  [55.68, 12.57, 0.76, 2.2],  // Copenhagen
  [52.23, 21.01, 0.82, 3.0],  // Warsaw
  [50.08, 14.44, 0.78, 2.6],  // Prague
  [47.50, 19.04, 0.78, 2.4],  // Budapest
  [44.43, 26.10, 0.72, 2.3],  // Bucharest
  [37.98, 23.73, 0.76, 2.3],  // Athens
  [55.75, 37.62, 1.0, 4.4],   // Moscow
  [59.93, 30.36, 0.82, 2.8],  // St Petersburg
  [50.45, 30.52, 0.76, 2.8],  // Kyiv
  [54.99, 73.37, 0.55, 2.4],  // Omsk
  [55.01, 82.93, 0.62, 2.5],  // Novosibirsk
  // South & East Asia
  [24.86, 67.00, 0.84, 2.8],  // Karachi
  [31.52, 74.36, 0.88, 3.2],  // Lahore
  [28.61, 77.21, 1.0, 4.8],   // Delhi / Gangetic Plain
  [19.08, 72.88, 0.98, 3.6],  // Mumbai
  [12.97, 77.59, 0.86, 3.0],  // Bangalore
  [13.08, 80.27, 0.82, 2.6],  // Chennai
  [22.57, 88.36, 0.92, 3.4],  // Kolkata
  [23.81, 90.41, 0.85, 2.6],  // Dhaka
  [13.76, 100.50, 0.88, 3.0], // Bangkok
  [1.35, 103.82, 0.98, 2.6],  // Singapore / Johor
  [3.14, 101.69, 0.82, 2.5],  // Kuala Lumpur
  [-6.21, 106.85, 0.92, 3.4], // Jakarta / Java
  [14.60, 120.98, 0.85, 2.6], // Manila
  [21.03, 105.85, 0.78, 2.6], // Hanoi
  [10.82, 106.63, 0.82, 2.6], // Ho Chi Minh
  [39.90, 116.41, 1.0, 4.8],  // Beijing / Tianjin
  [31.23, 121.47, 1.0, 4.8],  // Shanghai / Yangtze Delta
  [22.32, 114.17, 1.0, 3.8],  // Hong Kong / Pearl River
  [30.57, 104.07, 0.88, 3.4], // Chengdu / Chongqing
  [34.34, 108.94, 0.82, 3.0], // Xi'an
  [25.03, 121.57, 0.90, 2.4], // Taipei
  [37.57, 126.98, 1.0, 3.4],  // Seoul
  [35.68, 139.65, 1.0, 4.2],  // Tokyo / Honshu
  [34.69, 135.50, 0.94, 3.0], // Osaka
  // North America
  [40.71, -74.01, 1.0, 4.8],  // New York / BosWash
  [42.36, -71.06, 0.90, 2.8], // Boston
  [38.91, -77.04, 0.92, 3.0], // Washington DC
  [41.88, -87.63, 0.96, 4.0], // Chicago / Midwest
  [43.65, -79.38, 0.90, 3.2], // Toronto
  [45.50, -73.57, 0.82, 2.6], // Montreal
  [33.75, -84.39, 0.86, 3.2], // Atlanta
  [25.76, -80.19, 0.90, 2.8], // Miami
  [29.76, -95.37, 0.94, 3.4], // Houston
  [32.78, -96.80, 0.92, 3.4], // Dallas
  [39.74, -104.99, 0.78, 2.6],// Denver
  [33.45, -112.07, 0.80, 2.6],// Phoenix
  [34.05, -118.24, 1.0, 4.0], // Los Angeles
  [37.77, -122.42, 0.96, 3.2],// San Francisco Bay
  [47.61, -122.33, 0.86, 2.8],// Seattle / Vancouver
  [19.43, -99.13, 0.92, 3.2], // Mexico City
  [25.69, -100.32, 0.74, 2.4],// Monterrey
  // South America
  [-23.55, -46.63, 0.96, 3.8],// Sao Paulo
  [-22.91, -43.17, 0.88, 2.8],// Rio de Janeiro
  [-34.60, -58.38, 0.90, 3.2],// Buenos Aires
  [-33.45, -70.67, 0.78, 2.4],// Santiago
  [-12.05, -77.04, 0.72, 2.3],// Lima
  [4.71, -74.07, 0.74, 2.4],  // Bogota
  [10.48, -66.90, 0.68, 2.2], // Caracas
  // Africa
  [6.52, 3.38, 0.82, 2.8],    // Lagos
  [36.75, 3.06, 0.72, 2.4],   // Algiers / Maghreb
  [33.57, -7.59, 0.75, 2.4],  // Casablanca
  [-26.20, 28.05, 0.88, 3.0], // Johannesburg / Pretoria
  [-33.92, 18.42, 0.74, 2.2], // Cape Town
  [-1.29, 36.82, 0.66, 2.2],  // Nairobi
  // Oceania
  [-33.87, 151.21, 0.90, 3.0],// Sydney
  [-37.81, 144.96, 0.82, 2.6],// Melbourne
  [-27.47, 153.03, 0.72, 2.2],// Brisbane
  [-31.95, 115.86, 0.65, 2.0],// Perth
  [-36.85, 174.76, 0.68, 2.0],// Auckland
];

// Subtle illuminated fiber/highway corridors for night lights realism
const NIGHT_CORRIDORS: Array<[[number, number], [number, number]]> = [
  [[35.69, 51.39], [36.30, 59.60]],
  [[35.69, 51.39], [32.65, 51.67]],
  [[32.65, 51.67], [29.59, 52.58]],
  [[35.69, 51.39], [38.08, 46.29]],
  [[38.08, 46.29], [41.01, 28.98]],
  [[41.01, 28.98], [48.14, 11.58]],
  [[50.11, 8.68], [48.86, 2.35]],
  [[50.11, 8.68], [52.37, 4.90]],
  [[50.11, 8.68], [52.52, 13.40]],
  [[50.11, 8.68], [45.46, 9.19]],
  [[48.86, 2.35], [51.51, -0.13]],
  [[45.46, 9.19], [41.90, 12.50]],
  [[52.52, 13.40], [52.23, 21.01]],
  [[52.23, 21.01], [55.75, 37.62]],
  [[55.75, 37.62], [59.93, 30.36]],
  [[55.75, 37.62], [55.01, 82.93]],
  [[40.71, -74.01], [41.88, -87.63]],
  [[40.71, -74.01], [33.75, -84.39]],
  [[33.75, -84.39], [25.76, -80.19]],
  [[33.75, -84.39], [32.78, -96.80]],
  [[32.78, -96.80], [29.76, -95.37]],
  [[32.78, -96.80], [33.45, -112.07]],
  [[33.45, -112.07], [34.05, -118.24]],
  [[34.05, -118.24], [37.77, -122.42]],
  [[37.77, -122.42], [47.61, -122.33]],
  [[28.61, 77.21], [22.57, 88.36]],
  [[28.61, 77.21], [19.08, 72.88]],
  [[19.08, 72.88], [12.97, 77.59]],
  [[39.90, 116.41], [31.23, 121.47]],
  [[31.23, 121.47], [22.32, 114.17]],
  [[39.90, 116.41], [34.34, 108.94]],
  [[35.68, 139.65], [34.69, 135.50]],
  [[-23.55, -46.63], [-22.91, -43.17]],
  [[-23.55, -46.63], [-34.60, -58.38]],
  [[-33.87, 151.21], [-37.81, 144.96]],
];

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return [canvas, ctx];
}

export function buildEarthTextures(): EarthTextureBundle {
  const W = 2048;
  const H = 1024;
  const CW = 1024;
  const CH = 512;

  const topo = worldAtlas as unknown as Topology<{
    countries: GeometryCollection;
    land?: GeometryCollection;
  }>;
  const countriesGeo = feature(topo, topo.objects.countries);
  const countryBorders = mesh(topo, topo.objects.countries, (a, b) => a !== b);

  // 1. Rasterize EXACT Natural Earth land mask & shallow coastal distance mask
  const [maskCanvas, maskCtx] = createCanvas(W, H);
  maskCtx.fillStyle = '#000000';
  maskCtx.fillRect(0, 0, W, H);
  maskCtx.fillStyle = '#ffffff';
  drawPolygonCollection(maskCtx, countriesGeo, W, H, 'fill');

  // Blurred land mask gives realistic shallow continental shelf depth falloff!
  const [shelfCanvas, shelfCtx] = createCanvas(W, H);
  shelfCtx.fillStyle = '#000000';
  shelfCtx.fillRect(0, 0, W, H);
  shelfCtx.filter = 'blur(12px)';
  shelfCtx.drawImage(maskCanvas, 0, 0);
  shelfCtx.filter = 'blur(4px)';
  shelfCtx.globalAlpha = 0.7;
  shelfCtx.drawImage(maskCanvas, 0, 0);
  shelfCtx.globalAlpha = 1;
  shelfCtx.filter = 'none';

  // Crisp coastlines + ultra-subtle country border lines
  const [borderCanvas, borderCtx] = createCanvas(W, H);
  borderCtx.fillStyle = '#000000';
  borderCtx.fillRect(0, 0, W, H);
  borderCtx.strokeStyle = 'rgba(255,255,255,0.34)';
  borderCtx.lineWidth = 0.9;
  drawPolygonCollection(borderCtx, countryBorders, W, H, 'stroke');
  borderCtx.strokeStyle = 'rgba(255,255,255,0.92)';
  borderCtx.lineWidth = 1.25;
  drawPolygonCollection(borderCtx, countriesGeo, W, H, 'stroke');

  const maskData = maskCtx.getImageData(0, 0, W, H).data;
  const shelfData = shelfCtx.getImageData(0, 0, W, H).data;
  const borderData = borderCtx.getImageData(0, 0, W, H).data;

  // 2. Synthesize realistic Daytime Albedo & Surface Data (Ocean/Elevation/Borders)
  const [dayCanvas, dayCtx] = createCanvas(W, H);
  const dayImg = dayCtx.createImageData(W, H);
  const dPx = dayImg.data;

  const [dataCanvas, dataCtx] = createCanvas(W, H);
  const dataImg = dataCtx.createImageData(W, H);
  const sPx = dataImg.data;

  // Precompute sin/cos tables for fast spherical 3D noise evaluation
  const sinLon = new Float32Array(W);
  const cosLon = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const lon = ((x / W) * 360 - 180) * (Math.PI / 180);
    sinLon[x] = Math.sin(lon);
    cosLon[x] = Math.cos(lon);
  }

  for (let y = 0; y < H; y++) {
    const latDeg = 90 - (y / H) * 180;
    const absLat = Math.abs(latDeg);
    const latRad = latDeg * (Math.PI / 180);
    const cosLat = Math.cos(latRad);
    const sinLat = Math.sin(latRad);

    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      const land = maskData[idx] / 255;
      const shelf = shelfData[idx] / 255;
      const border = borderData[idx] / 255;

      // Subsample noise every 2 pixels along X on huge oceans? No, 2048x1024 with 3 octaves is ~150ms once
      const sx = cosLat * cosLon[x];
      const sy = sinLat;
      const sz = cosLat * sinLon[x];
      const nLow = fbm3(sx * 3.1, sy * 3.1, sz * 3.1, 3);
      const nHigh = noise3(sx * 12.5, sy * 12.5, sz * 12.5);

      const lonDeg = (x / W) * 360 - 180;

      if (land > 0.45) {
        // Biome determination using real latitude + regional desert zones + noise
        const elev = clamp(Math.pow(shelf, 1.4) * 0.55 + nLow * 0.5 + (nHigh - 0.5) * 0.18);

        // Arid belt heuristics (Sahara, Arabia, Iran plateau, Central Asia, Australian Outback, SW US)
        const inSaharaArabia =
          latDeg > 13 && latDeg < 34 && lonDeg > -17 && lonDeg < 62;
        const inCentralAsia =
          latDeg > 33 && latDeg < 48 && lonDeg > 48 && lonDeg < 108;
        const inOutback =
          latDeg < -18 && latDeg > -32 && lonDeg > 115 && lonDeg < 143;
        const inSwUs =
          latDeg > 24 && latDeg < 38 && lonDeg > -118 && lonDeg < -101;
        const desertBias =
          (inSaharaArabia ? 0.85 : 0) +
          (inCentralAsia ? 0.58 : 0) +
          (inOutback ? 0.82 : 0) +
          (inSwUs ? 0.52 : 0);

        const moisture = clamp(
          0.62 - desertBias + (1 - Math.abs(latDeg) / 55) * 0.12 + (nLow - 0.5) * 0.5
        );

        // Base lush temperate/forest slate-olive-green
        let r = lerp(24, 38, nHigh);
        let g = lerp(62, 88, nLow);
        let b = lerp(42, 54, nHigh);

        // Tropical rainforest darker emerald near equator
        const trop = smoothstep(22, 4, absLat) * smoothstep(0.32, 0.72, moisture);
        r = lerp(r, 17, trop);
        g = lerp(g, 56, trop);
        b = lerp(b, 35, trop);

        // Arid / desert warm sandstone-ochre
        const arid = smoothstep(0.46, 0.12, moisture) * smoothstep(55, 16, absLat);
        r = lerp(r, 152 + (nHigh - 0.5) * 26, arid);
        g = lerp(g, 126 + (nHigh - 0.5) * 22, arid);
        b = lerp(b, 92 + (nHigh - 0.5) * 18, arid);

        // Boreal / tundra cool muted gray-green above 54°
        const boreal = smoothstep(50, 68, absLat);
        r = lerp(r, 58, boreal * 0.75);
        g = lerp(g, 68, boreal * 0.75);
        b = lerp(b, 64, boreal * 0.75);

        // Mountain rock highlight on elevated ridges
        const mtn = smoothstep(0.66, 0.92, elev);
        r = lerp(r, 118, mtn * 0.65);
        g = lerp(g, 116, mtn * 0.65);
        b = lerp(b, 114, mtn * 0.65);

        // Polar snow & ice caps (Greenland + Antarctica + far Arctic)
        const isGreenland = latDeg > 61 && latDeg < 84 && lonDeg > -68 && lonDeg < -15;
        const iceFactor = Math.max(
          smoothstep(65, 76, absLat),
          isGreenland ? smoothstep(61, 70, latDeg) : 0
        );
        r = lerp(r, 214, iceFactor);
        g = lerp(g, 224, iceFactor);
        b = lerp(b, 236, iceFactor);

        // Slight coastal darkening for crispness against ocean
        const coastBlend = smoothstep(0.45, 0.85, land);
        dPx[idx] = Math.round(clamp(r * (0.85 + 0.15 * coastBlend), 0, 255));
        dPx[idx + 1] = Math.round(clamp(g * (0.85 + 0.15 * coastBlend), 0, 255));
        dPx[idx + 2] = Math.round(clamp(b * (0.85 + 0.15 * coastBlend), 0, 255));
        dPx[idx + 3] = 255;

        // surfaceData: R=0 (land), G=elevation, B=border
        sPx[idx] = Math.round((1 - land) * 255);
        sPx[idx + 1] = Math.round(elev * 255);
        sPx[idx + 2] = Math.round(border * 255);
        sPx[idx + 3] = 255;
      } else {
        // Deep realistic oceanic bathymetry + turquoise continental shelves
        const shallow = smoothstep(0.05, 0.72, shelf);
        const ridge = (nLow - 0.5) * 0.25;
        const polarSea = smoothstep(74, 86, absLat);

        let r = lerp(5, 16, shallow) + ridge * 8;
        let g = lerp(18, 62, shallow) + ridge * 16;
        let b = lerp(42, 108, shallow) + ridge * 24;

        // Slight icy tint at polar ocean edges
        r = lerp(r, 78, polarSea * 0.45);
        g = lerp(g, 104, polarSea * 0.45);
        b = lerp(b, 134, polarSea * 0.45);

        dPx[idx] = Math.round(clamp(r, 0, 255));
        dPx[idx + 1] = Math.round(clamp(g, 0, 255));
        dPx[idx + 2] = Math.round(clamp(b, 0, 255));
        dPx[idx + 3] = 255;

        // surfaceData: R=oceanMask (~1), G=bathymetry, B=coastline edge glow
        sPx[idx] = Math.round((1 - land) * 255);
        sPx[idx + 1] = Math.round(clamp(0.18 + shallow * 0.14 + ridge * 0.08) * 255);
        sPx[idx + 2] = Math.round(border * 255);
        sPx[idx + 3] = 255;
      }
    }
  }

  dayCtx.putImageData(dayImg, 0, 0);
  dataCtx.putImageData(dataImg, 0, 0);

  // 3. Night City Lights Map (warm amber/gold metropolitan clusters + highway corridors)
  const [nightCanvas, nightCtx] = createCanvas(W, H);
  nightCtx.fillStyle = '#000000';
  nightCtx.fillRect(0, 0, W, H);
  nightCtx.globalCompositeOperation = 'lighter';

  // Connecting faint highway/infrastructure filaments between neighboring hubs
  for (const [[lat1, lon1], [lat2, lon2]] of NIGHT_CORRIDORS) {
    const x1 = ((lon1 + 180) / 360) * W;
    const y1 = ((90 - lat1) / 180) * H;
    const x2 = ((lon2 + 180) / 360) * W;
    const y2 = ((90 - lat2) / 180) * H;
    nightCtx.strokeStyle = 'rgba(255, 168, 72, 0.22)';
    nightCtx.lineWidth = 1.6;
    nightCtx.beginPath();
    nightCtx.moveTo(x1, y1);
    nightCtx.lineTo(x2, y2);
    nightCtx.stroke();

    // Scatter micro-town specks along corridors
    const steps = 12;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = lerp(x1, x2, t) + (hash3(lat1, lon2, s) - 0.5) * 9;
      const sy = lerp(y1, y2, t) + (hash3(lon1, lat2, s * 2) - 0.5) * 6;
      nightCtx.fillStyle = `rgba(255, 198, 120, ${(0.18 + hash3(s, lat1, lon1) * 0.26).toFixed(2)})`;
      nightCtx.beginPath();
      nightCtx.arc(sx, sy, 1.0 + hash3(lon2, s, lat1) * 1.4, 0, Math.PI * 2);
      nightCtx.fill();
    }
  }

  for (const [lat, lon, intensity, radDeg] of CITY_CLUSTERS) {
    const cx = ((lon + 180) / 360) * W;
    const cy = ((90 - lat) / 180) * H;
    const rPx = (radDeg / 360) * W * 1.4;

    const grad = nightCtx.createRadialGradient(cx, cy, 0, cx, cy, rPx);
    grad.addColorStop(0, `rgba(255, 236, 178, ${(intensity * 0.95).toFixed(2)})`);
    grad.addColorStop(0.28, `rgba(255, 182, 82, ${(intensity * 0.56).toFixed(2)})`);
    grad.addColorStop(0.65, `rgba(218, 114, 34, ${(intensity * 0.2).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    nightCtx.fillStyle = grad;
    nightCtx.beginPath();
    nightCtx.arc(cx, cy, rPx, 0, Math.PI * 2);
    nightCtx.fill();

    // Crisp city-center star sparks
    const sparkCount = Math.round(6 + intensity * 14);
    for (let i = 0; i < sparkCount; i++) {
      const ang = hash3(lat, lon, i * 1.7) * Math.PI * 2;
      const dist = Math.pow(hash3(lon, lat, i * 2.3), 1.6) * rPx * 0.72;
      const px = cx + Math.cos(ang) * dist;
      const py = cy + Math.sin(ang) * dist;
      const sr = 0.7 + hash3(i, lat, lon) * 1.5;
      nightCtx.fillStyle = `rgba(255, 240, 195, ${(0.35 + hash3(lon, i, lat) * 0.55).toFixed(2)})`;
      nightCtx.beginPath();
      nightCtx.arc(px, py, sr, 0, Math.PI * 2);
      nightCtx.fill();
    }
  }

  // Mask city lights strictly to land so ocean never shows stray city lights
  nightCtx.globalCompositeOperation = 'destination-in';
  nightCtx.drawImage(maskCanvas, 0, 0);
  nightCtx.globalCompositeOperation = 'source-over';

  // 4. Seamless 3D Spherical Procedural Cloud Map (1024x512)
  const [cloudCanvas, cloudCtx] = createCanvas(CW, CH);
  const cloudImg = cloudCtx.createImageData(CW, CH);
  const cPx = cloudImg.data;
  const cSinLon = new Float32Array(CW);
  const cCosLon = new Float32Array(CW);
  for (let x = 0; x < CW; x++) {
    const lon = ((x / CW) * 360 - 180) * (Math.PI / 180);
    cSinLon[x] = Math.sin(lon);
    cCosLon[x] = Math.cos(lon);
  }

  for (let y = 0; y < CH; y++) {
    const latDeg = 90 - (y / CH) * 180;
    const latRad = latDeg * (Math.PI / 180);
    const cosLat = Math.cos(latRad);
    const sinLat = Math.sin(latRad);
    // Subtle trade-wind banding (ITCZ + mid-latitude cyclones)
    const bandBoost =
      0.06 * Math.exp(-Math.pow(latDeg / 12, 2)) +
      0.08 * Math.exp(-Math.pow((Math.abs(latDeg) - 48) / 14, 2));

    for (let x = 0; x < CW; x++) {
      const idx = (y * CW + x) * 4;
      const sx = cosLat * cCosLon[x];
      const sy = sinLat;
      const sz = cosLat * cSinLon[x];

      // Domain warp for organic swirling cloud fronts
      const warpX = fbm3(sx * 2.2 + 4.1, sy * 2.2, sz * 2.2, 2) - 0.5;
      const warpZ = fbm3(sx * 2.2, sy * 2.2 + 7.3, sz * 2.2, 2) - 0.5;
      const n = fbm3(
        sx * 3.4 + warpX * 1.15,
        sy * 4.4,
        sz * 3.4 + warpZ * 1.15,
        4
      );
      const density = smoothstep(0.49, 0.80, n + bandBoost);
      cPx[idx] = 242;
      cPx[idx + 1] = 246;
      cPx[idx + 2] = 255;
      cPx[idx + 3] = Math.round(density * 185);
    }
  }
  cloudCtx.putImageData(cloudImg, 0, 0);

  const dayMap = new THREE.CanvasTexture(dayCanvas);
  dayMap.colorSpace = THREE.SRGBColorSpace;
  dayMap.anisotropy = 4;
  dayMap.needsUpdate = true;

  const nightMap = new THREE.CanvasTexture(nightCanvas);
  nightMap.colorSpace = THREE.SRGBColorSpace;
  nightMap.anisotropy = 4;
  nightMap.needsUpdate = true;

  const surfaceDataMap = new THREE.CanvasTexture(dataCanvas);
  surfaceDataMap.colorSpace = THREE.NoColorSpace;
  surfaceDataMap.anisotropy = 4;
  surfaceDataMap.needsUpdate = true;

  const cloudMap = new THREE.CanvasTexture(cloudCanvas);
  cloudMap.colorSpace = THREE.SRGBColorSpace;
  cloudMap.wrapS = THREE.RepeatWrapping;
  cloudMap.anisotropy = 2;
  cloudMap.needsUpdate = true;

  return {
    dayMap,
    nightMap,
    surfaceDataMap,
    cloudMap,
    dispose: () => {
      dayMap.dispose();
      nightMap.dispose();
      surfaceDataMap.dispose();
      cloudMap.dispose();
    },
  };
}
