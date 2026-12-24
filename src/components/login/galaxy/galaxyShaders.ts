import * as THREE from 'three';
import type { GlobeThemeType } from '../NetworkGlobe3D';

export interface GalaxyPalette {
  bgTop: string;
  bgBottom: string;
  accentHex: string;
  armTint: string;
  coreWarm: string;
  coreInner: string;
  nebulaRose: string;
  nebulaBlue: string;
  dustLane: string;
  orbitLine: string;
}

export function getGalaxyPalette(theme: GlobeThemeType = 'obsidian'): GalaxyPalette {
  switch (theme) {
    case 'emerald':
      return {
        bgTop: '#03080a',
        bgBottom: '#061414',
        accentHex: '#34d399',
        armTint: '#9be7d8',
        coreWarm: '#ffdfb0',
        coreInner: '#fff7e6',
        nebulaRose: '#b96b88',
        nebulaBlue: '#38b2a8',
        dustLane: '#0f0b09',
        orbitLine: '#5eead4',
      };
    case 'cobalt':
      return {
        bgTop: '#030611',
        bgBottom: '#071127',
        accentHex: '#60a5fa',
        armTint: '#a8cbff',
        coreWarm: '#ffe0b3',
        coreInner: '#fff8eb',
        nebulaRose: '#c8729e',
        nebulaBlue: '#4f86f7',
        dustLane: '#100c0a',
        orbitLine: '#93c5fd',
      };
    case 'rose':
      return {
        bgTop: '#08040a',
        bgBottom: '#160916',
        accentHex: '#fb7185',
        armTint: '#c8c4ff',
        coreWarm: '#ffdfb6',
        coreInner: '#fff6e8',
        nebulaRose: '#e06490',
        nebulaBlue: '#7698ee',
        dustLane: '#120a0b',
        orbitLine: '#fda4af',
      };
    case 'amber':
      return {
        bgTop: '#080604',
        bgBottom: '#161009',
        accentHex: '#fbbf24',
        armTint: '#b8ccff',
        coreWarm: '#ffd89a',
        coreInner: '#fff5de',
        nebulaRose: '#d47c78',
        nebulaBlue: '#6ea2e8',
        dustLane: '#120d09',
        orbitLine: '#fcd34d',
      };
    case 'light':
      return {
        bgTop: '#050814',
        bgBottom: '#0c1328',
        accentHex: '#38bdf8',
        armTint: '#a9cbff',
        coreWarm: '#ffdfb0',
        coreInner: '#fff8ea',
        nebulaRose: '#cc74a0',
        nebulaBlue: '#5694f4',
        dustLane: '#0f0b0a',
        orbitLine: '#7dd3fc',
      };
    default:
      return {
        bgTop: '#02040a',
        bgBottom: '#080d1b',
        accentHex: '#7dd3fc',
        armTint: '#a6c6ff',
        coreWarm: '#ffdba2',
        coreInner: '#fff7e8',
        nebulaRose: '#cf6d98',
        nebulaBlue: '#5c93f5',
        dustLane: '#100b09',
        orbitLine: '#94a3b8',
      };
  }
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function gaussianRand(rand: () => number): number {
  const u1 = Math.max(1e-6, rand());
  const u2 = rand();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

export interface MilkyWaySystem {
  group: THREE.Group;
  starMaterial: THREE.ShaderMaterial;
  dustMaterial: THREE.PointsMaterial;
  nebulaMaterial: THREE.PointsMaterial;
  coreSprite: THREE.Sprite;
  coreHaloSprite: THREE.Sprite;
  orionLocalPos: THREE.Vector3;
  setOpacity: (opacity: number) => void;
  update: (time: number) => void;
  dispose: () => void;
}

/**
 * Builds a scientifically inspired barred-spiral Milky Way galaxy with:
 * - Triaxial warm golden central bar & bulge (Sagittarius A*)
 * - 4 logarithmic spiral arms + Orion-Cygnus spur marker
 * - Spectral O/B/A/F/G/K/M star colors
 * - Dark molecular dust lanes woven along inner arm edges
 * - Ionized H-II pink/magenta & blue reflection nebulae knots
 */
export function createMilkyWaySystem(
  palette: GalaxyPalette,
  softGlowSprite: THREE.CanvasTexture,
  dustSprite: THREE.CanvasTexture
): MilkyWaySystem {
  const group = new THREE.Group();
  const rand = seededRand(20261224);

  const galaxyRadius = 26;
  const starCount = 34000;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  const sizes = new Float32Array(starCount);
  const seeds = new Float32Array(starCount);
  const speeds = new Float32Array(starCount);

  const cCoreInner = new THREE.Color(palette.coreInner);
  const cCoreWarm = new THREE.Color(palette.coreWarm);
  const cOldYellow = new THREE.Color('#f4d29c');
  const cBlueWhite = new THREE.Color(palette.armTint);
  const cOStar = new THREE.Color('#d8eaff');
  const cRose = new THREE.Color(palette.nebulaRose);
  const cAmber = new THREE.Color('#e39c64');
  const tmpColor = new THREE.Color();

  // Primary arms: Scutum-Centaurus, Perseus, Sagittarius-Carina, Norma-Outer
  const armOffsets = [0.0, Math.PI, Math.PI * 0.5, Math.PI * 1.5];
  const armStrength = [1.0, 1.0, 0.68, 0.62];
  const barAngle = 0.42;

  for (let i = 0; i < starCount; i++) {
    const roll = rand();
    let x = 0;
    let y = 0;
    let z = 0;
    let size = 1.0;
    let speed = 0.015;

    if (roll < 0.21) {
      // Triaxial galactic bar & warm central bulge
      const bx = gaussianRand(rand) * 3.85;
      const bz = gaussianRand(rand) * 1.68;
      const rBar = Math.sqrt(bx * bx + bz * bz);
      y = gaussianRand(rand) * (1.28 * Math.exp(-rBar / 4.2) + 0.22);

      const cb = Math.cos(barAngle);
      const sb = Math.sin(barAngle);
      x = bx * cb - bz * sb;
      z = bx * sb + bz * cb;

      const coreMix = Math.min(1, rBar / 5.4);
      tmpColor.lerpColors(cCoreInner, cCoreWarm, Math.pow(coreMix, 0.72));
      if (rand() < 0.22) tmpColor.lerp(cAmber, rand() * 0.45);
      size = 0.8 + Math.pow(rand(), 3.0) * 3.0;
      speed = 0.022 / (1.0 + rBar * 0.14);
    } else if (roll < 0.82) {
      // 4 logarithmic spiral arms with soft realistic scatter
      const armIdx = Math.floor(rand() * 4);
      const isMajor = armIdx < 2;
      const u = Math.pow(rand(), 0.74);
      const r = 2.0 + u * (galaxyRadius - 2.0);
      const tight = 2.55;
      const baseAngle = armOffsets[armIdx] + Math.log(1 + r * 0.36) * tight;

      const spread = (isMajor ? 0.18 : 0.26) + (r / galaxyRadius) * 0.38;
      const dTheta = gaussianRand(rand) * spread;
      const dr = gaussianRand(rand) * (0.65 + r * 0.065);
      const rr = Math.max(0.5, r + dr);
      const angle = baseAngle + dTheta;

      x = Math.cos(angle) * rr;
      z = Math.sin(angle) * rr;
      // Thin galactic disk flaring gently at outer radius
      const diskH = 0.34 + 0.62 * Math.exp(-rr / 6.5) + (rr / galaxyRadius) * 0.48;
      y = gaussianRand(rand) * diskH * 0.52;

      const frac = rr / galaxyRadius;
      const youngEdge = Math.exp(-Math.pow(dTheta / (spread * 0.65), 2));
      tmpColor.lerpColors(cCoreWarm, cBlueWhite, Math.min(1, Math.pow(frac, 0.55) * 0.85 + youngEdge * 0.25));
      if (youngEdge > 0.65 && rand() < 0.28) {
        tmpColor.lerp(cOStar, 0.65);
      } else if (rand() < 0.1) {
        tmpColor.lerp(cRose, 0.48 * armStrength[armIdx]);
      } else if (rand() < 0.25) {
        tmpColor.lerp(cOldYellow, 0.35);
      }

      const bright = rand();
      size = bright > 0.988 ? 4.2 + rand() * 3.6 : 0.65 + Math.pow(bright, 2.4) * 2.5;
      speed = 0.017 / (0.65 + rr * 0.09);
    } else if (roll < 0.88) {
      // Orion-Cygnus spur (where our Sun resides!)
      const u = rand();
      const r = 10.6 + u * 5.8;
      const angle = 2.02 + (u - 0.5) * 0.62 + gaussianRand(rand) * 0.09;
      x = Math.cos(angle) * r + gaussianRand(rand) * 0.38;
      z = Math.sin(angle) * r + gaussianRand(rand) * 0.38;
      y = gaussianRand(rand) * 0.28;
      tmpColor.lerpColors(cBlueWhite, cOStar, rand() * 0.7);
      size = 0.9 + Math.pow(rand(), 2.2) * 2.7;
      speed = 0.017 / (0.65 + r * 0.09);
    } else {
      // Diffuse stellar halo & inter-arm population
      const r = Math.pow(rand(), 0.68) * (galaxyRadius * 1.15);
      const angle = rand() * Math.PI * 2;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      y = gaussianRand(rand) * (1.1 + r * 0.06) * (rand() < 0.3 ? 1.9 : 0.55);
      tmpColor.lerpColors(cOldYellow, cBlueWhite, Math.min(1, r / galaxyRadius));
      tmpColor.multiplyScalar(0.72);
      size = 0.55 + rand() * 1.5;
      speed = 0.012 / (0.8 + r * 0.1);
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;

    sizes[i] = size;
    seeds[i] = rand() * Math.PI * 2;
    speeds[i] = speed;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  starGeo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

  const starMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aSeed;
      attribute float aSpeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vDist;

      void main() {
        vec3 p = position;
        // Subtle differential galactic rotation
        float ang = uTime * aSpeed;
        float ca = cos(ang);
        float sa = sin(ang);
        vec3 rot = vec3(p.x * ca - p.z * sa, p.y, p.x * sa + p.z * ca);

        vec4 mvPosition = modelViewMatrix * vec4(rot, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float twinkle = 0.84 + 0.16 * sin(uTime * (1.2 + fract(aSeed) * 1.6) + aSeed * 5.0);
        vTwinkle = twinkle;
        vColor = aColor;
        vDist = length(p.xz);

        float distScale = 195.0 / max(2.2, -mvPosition.z);
        gl_PointSize = clamp(aSize * distScale * uPixelRatio * 0.65, 1.0, 26.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vTwinkle;
      varying float vDist;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d = length(uv) * 2.0;
        if (d > 1.0) discard;

        // Sharp pinpoint stellar core + soft diffraction halo
        float core = exp(-d * d * 9.0);
        float halo = pow(max(0.0, 1.0 - d), 2.8) * 0.45;
        float alpha = (core + halo) * vTwinkle * uOpacity;

        // Subtle warm core luminance lift
        float centerBoost = mix(1.22, 0.96, clamp(vDist / 22.0, 0.0, 1.0));
        gl_FragColor = vec4(vColor * centerBoost, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const starPoints = new THREE.Points(starGeo, starMaterial);
  group.add(starPoints);

  // Volumetric H-II emission & blue reflection nebula puffs woven along arms
  const nebCount = 460;
  const nebPos = new Float32Array(nebCount * 3);
  const nebCol = new Float32Array(nebCount * 3);
  const cNebBlue = new THREE.Color(palette.nebulaBlue);
  for (let i = 0; i < nebCount; i++) {
    const armIdx = i % 4;
    const u = Math.pow(rand(), 0.78);
    const r = 3.2 + u * (galaxyRadius * 0.88 - 3.2);
    const baseAngle = armOffsets[armIdx] + Math.log(1 + r * 0.36) * 2.55;
    const angle = baseAngle + gaussianRand(rand) * 0.16;
    nebPos[i * 3] = Math.cos(angle) * r;
    nebPos[i * 3 + 1] = gaussianRand(rand) * 0.36;
    nebPos[i * 3 + 2] = Math.sin(angle) * r;

    const p = rand();
    if (p < 0.36) {
      tmpColor.copy(cRose).multiplyScalar(0.85);
    } else if (p < 0.74) {
      tmpColor.copy(cNebBlue).multiplyScalar(0.75);
    } else {
      tmpColor.copy(cCoreWarm).multiplyScalar(0.68);
    }
    nebCol[i * 3] = tmpColor.r;
    nebCol[i * 3 + 1] = tmpColor.g;
    nebCol[i * 3 + 2] = tmpColor.b;
  }
  const nebGeo = new THREE.BufferGeometry();
  nebGeo.setAttribute('position', new THREE.BufferAttribute(nebPos, 3));
  nebGeo.setAttribute('color', new THREE.BufferAttribute(nebCol, 3));
  const nebulaMaterial = new THREE.PointsMaterial({
    size: 5.8,
    map: dustSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const nebPoints = new THREE.Points(nebGeo, nebulaMaterial);
  group.add(nebPoints);

  // Dark molecular dust lanes threading along concave inner edges of the spiral arms
  const dustCount = 340;
  const dustPos = new Float32Array(dustCount * 3);
  const dustCol = new Float32Array(dustCount * 3);
  const cDust = new THREE.Color(palette.dustLane);
  for (let i = 0; i < dustCount; i++) {
    const armIdx = i % 2 === 0 ? 0 : 1;
    const u = Math.pow(rand(), 0.75);
    const r = 3.0 + u * 18.5;
    const angle = armOffsets[armIdx] + Math.log(1 + r * 0.36) * 2.55 - 0.14 + gaussianRand(rand) * 0.08;
    dustPos[i * 3] = Math.cos(angle) * r;
    dustPos[i * 3 + 1] = gaussianRand(rand) * 0.22;
    dustPos[i * 3 + 2] = Math.sin(angle) * r;
    dustCol[i * 3] = cDust.r;
    dustCol[i * 3 + 1] = cDust.g;
    dustCol[i * 3 + 2] = cDust.b;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  const dustMaterial = new THREE.PointsMaterial({
    size: 5.4,
    map: dustSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    blending: THREE.NormalBlending,
    sizeAttenuation: true,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMaterial);
  group.add(dustPoints);

  // Layered warm galactic core volumetric glow (Sagittarius A*)
  const coreSpriteMat = new THREE.SpriteMaterial({
    map: softGlowSprite,
    color: new THREE.Color(palette.coreInner),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreSprite = new THREE.Sprite(coreSpriteMat);
  coreSprite.scale.set(11.5, 11.5, 1);
  group.add(coreSprite);

  const coreHaloMat = new THREE.SpriteMaterial({
    map: dustSprite,
    color: new THREE.Color(palette.coreWarm),
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreHaloSprite = new THREE.Sprite(coreHaloMat);
  coreHaloSprite.scale.set(28, 28, 1);
  group.add(coreHaloSprite);

  // Solar System real approximate placement inside Orion Spur
  const orionR = 13.4;
  const orionAngle = 2.04;
  const orionLocalPos = new THREE.Vector3(
    Math.cos(orionAngle) * orionR,
    0.08,
    Math.sin(orionAngle) * orionR
  );

  // Subtle pinpoint beacon at the Orion Spur
  const beaconMat = new THREE.SpriteMaterial({
    map: softGlowSprite,
    color: new THREE.Color('#7dd3fc'),
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beacon = new THREE.Sprite(beaconMat);
  beacon.position.copy(orionLocalPos);
  beacon.scale.set(2.4, 2.4, 1);
  group.add(beacon);

  const setOpacity = (opacity: number) => {
    const o = Math.max(0, Math.min(1, opacity));
    starMaterial.uniforms.uOpacity.value = o;
    nebulaMaterial.opacity = 0.16 * o;
    dustMaterial.opacity = 0.44 * o;
    coreSpriteMat.opacity = 0.92 * o;
    coreHaloMat.opacity = 0.34 * o;
    beaconMat.opacity = 0.95 * o;
    group.visible = o > 0.01;
  };

  const update = (time: number) => {
    starMaterial.uniforms.uTime.value = time;
    // Gentle drift of nebula/dust to track the arms
    nebPoints.rotation.y = time * 0.008;
    dustPoints.rotation.y = time * 0.008;
    const pulse = 1 + Math.sin(time * 2.4) * 0.08;
    beacon.scale.set(2.3 * pulse, 2.3 * pulse, 1);
  };

  const dispose = () => {
    starGeo.dispose();
    starMaterial.dispose();
    nebGeo.dispose();
    nebulaMaterial.dispose();
    dustGeo.dispose();
    dustMaterial.dispose();
    coreSpriteMat.dispose();
    coreHaloMat.dispose();
    beaconMat.dispose();
  };

  return {
    group,
    starMaterial,
    dustMaterial,
    nebulaMaterial,
    coreSprite,
    coreHaloSprite,
    orionLocalPos,
    setOpacity,
    update,
    dispose,
  };
}

/**
 * Animated solar photosphere with turbulent convection plasma & limb darkening
 */
export function createSunPhotosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vObjPos;
      varying vec3 vViewDir;

      void main() {
        vObjPos = normalize(position);
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vObjPos;
      varying vec3 vViewDir;

      float hash3(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
              mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
              mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise3(p);
          p *= 2.15;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 p = vObjPos * 4.2;
        float warp = fbm(p + vec3(uTime * 0.09, -uTime * 0.06, uTime * 0.05));
        float gran = fbm(p * 2.1 + warp * 1.45 - vec3(0.0, uTime * 0.08, 0.0));
        float flares = smoothstep(0.58, 0.86, gran);
        float spots = smoothstep(0.32, 0.14, gran) * smoothstep(0.45, 0.85, 1.0 - abs(vObjPos.y));

        vec3 darkOrange = vec3(0.76, 0.24, 0.03);
        vec3 brightAmber = vec3(1.0, 0.62, 0.14);
        vec3 whiteGold = vec3(1.0, 0.96, 0.78);

        vec3 col = mix(darkOrange, brightAmber, smoothstep(0.24, 0.68, gran));
        col = mix(col, whiteGold, flares * 0.88);
        col *= (1.0 - spots * 0.42);

        // Solar limb darkening & bright chromospheric edge glow
        float ndotv = max(0.0, dot(normalize(vNormal), normalize(vViewDir)));
        float limb = pow(ndotv, 0.48);
        float rim = pow(1.0 - ndotv, 3.0);
        col = col * (0.68 + 0.52 * limb) + vec3(1.0, 0.48, 0.09) * rim * 0.78;

        gl_FragColor = vec4(col, uOpacity);
      }
    `,
    transparent: true,
  });
}

/**
 * Back-side Fresnel corona aura around the Sun
 */
export function createSunCoronaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 1 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fres = max(0.0, dot(-normalize(vNormal), normalize(vViewDir)));
        float intensity = pow(fres, 2.8) * (0.9 + 0.1 * sin(uTime * 1.9));
        vec3 col = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.88, 0.56), pow(fres, 1.6));
        gl_FragColor = vec4(col, intensity * 0.78 * uOpacity);
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Subtle Rayleigh atmosphere rim for planets (Earth, Venus, Neptune, Uranus)
 */
export function createPlanetAtmosphereMaterial(
  hexColor: string,
  power = 3.2,
  strength = 0.72
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(hexColor) },
      uPower: { value: power },
      uStrength: { value: strength },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uPower;
      uniform float uStrength;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float rim = pow(max(0.0, 1.0 - dot(normalize(vNormal), normalize(vViewDir))), uPower);
        gl_FragColor = vec4(uColor, rim * uStrength * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Far deep-space background starfield with realistic spectral colors
 */
export function createDeepStarfield(starSprite: THREE.CanvasTexture): {
  points: THREE.Points;
  dispose: () => void;
} {
  const rand = seededRand(99417);
  const count = 2400;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const paletteCols = [
    new THREE.Color('#c8dcff'),
    new THREE.Color('#eef4ff'),
    new THREE.Color('#fff5e4'),
    new THREE.Color('#ffdcb8'),
    new THREE.Color('#b6d4ff'),
  ];

  for (let i = 0; i < count; i++) {
    const r = 135 + rand() * 85;
    const z = rand() * 2 - 1;
    const phi = rand() * Math.PI * 2;
    const xy = Math.sqrt(Math.max(0, 1 - z * z));
    positions[i * 3] = r * xy * Math.cos(phi);
    positions[i * 3 + 1] = r * z;
    positions[i * 3 + 2] = r * xy * Math.sin(phi);

    const col = paletteCols[Math.floor(rand() * paletteCols.length)];
    const dim = 0.42 + rand() * 0.58;
    colors[i * 3] = col.r * dim;
    colors[i * 3 + 1] = col.g * dim;
    colors[i * 3 + 2] = col.b * dim;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.95,
    map: starSprite,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  return {
    points,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
