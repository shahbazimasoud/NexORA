import * as THREE from 'three';

export interface GlobeThemePalette {
  atmosphere: THREE.Color;
  rim: THREE.Color;
  arcPrimary: THREE.Color;
  arcSecondary: THREE.Color;
  satBeam: THREE.Color;
  borderGlow: THREE.Color;
  bgInner: string;
  bgOuter: string;
  accentHex: string;
}

export function getGlobePalette(theme: string): GlobeThemePalette {
  switch (theme) {
    case 'emerald':
      return {
        atmosphere: new THREE.Color('#10b981'),
        rim: new THREE.Color('#6ee7b7'),
        arcPrimary: new THREE.Color('#34d399'),
        arcSecondary: new THREE.Color('#38bdf8'),
        satBeam: new THREE.Color('#2dd4bf'),
        borderGlow: new THREE.Color('#34d399'),
        bgInner: '#061a14',
        bgOuter: '#020608',
        accentHex: '#34d399',
      };
    case 'cobalt':
      return {
        atmosphere: new THREE.Color('#3b82f6'),
        rim: new THREE.Color('#93c5fd'),
        arcPrimary: new THREE.Color('#60a5fa'),
        arcSecondary: new THREE.Color('#38bdf8'),
        satBeam: new THREE.Color('#7dd3fc'),
        borderGlow: new THREE.Color('#60a5fa'),
        bgInner: '#07142b',
        bgOuter: '#02050b',
        accentHex: '#60a5fa',
      };
    case 'rose':
      return {
        atmosphere: new THREE.Color('#e11d48'),
        rim: new THREE.Color('#fda4af'),
        arcPrimary: new THREE.Color('#fb7185'),
        arcSecondary: new THREE.Color('#38bdf8'),
        satBeam: new THREE.Color('#f472b6'),
        borderGlow: new THREE.Color('#fb7185'),
        bgInner: '#1a0712',
        bgOuter: '#040207',
        accentHex: '#fb7185',
      };
    case 'amber':
      return {
        atmosphere: new THREE.Color('#d97706'),
        rim: new THREE.Color('#fcd34d'),
        arcPrimary: new THREE.Color('#fbbf24'),
        arcSecondary: new THREE.Color('#38bdf8'),
        satBeam: new THREE.Color('#fcd34d'),
        borderGlow: new THREE.Color('#f59e0b'),
        bgInner: '#191005',
        bgOuter: '#040304',
        accentHex: '#fbbf24',
      };
    case 'google-dark':
      return {
        atmosphere: new THREE.Color('#4285f4'),
        rim: new THREE.Color('#8ab4f8'),
        arcPrimary: new THREE.Color('#8ab4f8'),
        arcSecondary: new THREE.Color('#66d9ef'),
        satBeam: new THREE.Color('#93c5fd'),
        borderGlow: new THREE.Color('#8ab4f8'),
        bgInner: '#0b1426',
        bgOuter: '#04060a',
        accentHex: '#8ab4f8',
      };
    default:
      // Obsidian — authentic natural Earth blue Rayleigh atmosphere with crisp cyan network arcs
      return {
        atmosphere: new THREE.Color('#2f80ed'),
        rim: new THREE.Color('#66d9ff'),
        arcPrimary: new THREE.Color('#38bdf8'),
        arcSecondary: new THREE.Color('#818cf8'),
        satBeam: new THREE.Color('#5eead4'),
        borderGlow: new THREE.Color('#38bdf8'),
        bgInner: '#081224',
        bgOuter: '#02040a',
        accentHex: '#38bdf8',
      };
  }
}

export function createEarthMaterial(
  dayMap: THREE.Texture,
  nightMap: THREE.Texture,
  surfaceDataMap: THREE.Texture,
  sunDirection: THREE.Vector3,
  palette: GlobeThemePalette
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: dayMap },
      uNightMap: { value: nightMap },
      uSurfaceData: { value: surfaceDataMap },
      uSunDir: { value: sunDirection.clone().normalize() },
      uAtmosphereColor: { value: palette.atmosphere.clone() },
      uRimColor: { value: palette.rim.clone() },
      uBorderColor: { value: palette.borderGlow.clone() },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDayMap;
      uniform sampler2D uNightMap;
      uniform sampler2D uSurfaceData;
      uniform vec3 uSunDir;
      uniform vec3 uAtmosphereColor;
      uniform vec3 uRimColor;
      uniform vec3 uBorderColor;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPosition);
        vec3 L = normalize(uSunDir);

        vec3 dayAlbedo = texture2D(uDayMap, vUv).rgb;
        vec3 nightLights = texture2D(uNightMap, vUv).rgb;
        vec3 surfData = texture2D(uSurfaceData, vUv).rgb;

        float oceanMask = surfData.r;
        float elev = surfData.g;
        float border = surfData.b;

        // Elevation micro-relief normal perturbation using screen-space derivatives
        float dElevX = dFdx(elev);
        float dElevY = dFdy(elev);
        float relief = clamp((dElevX + dElevY) * (1.0 - oceanMask) * 4.5, -0.18, 0.22);

        // Solar terminator lighting
        float ndl = dot(N, L);
        float dayFactor = smoothstep(-0.22, 0.28, ndl);
        float diffuse = clamp(ndl * 0.92 + 0.14 + relief, 0.0, 1.25);

        // Cool ambient moonlight floor so night continents remain faintly legible
        vec3 nightBase = dayAlbedo * vec3(0.08, 0.14, 0.26) + vec3(0.008, 0.016, 0.036);
        vec3 dayLit = dayAlbedo * (diffuse * 1.18);

        // Warm golden sunset scatter along the day/night terminator
        float terminator = exp(-pow((ndl + 0.03) * 6.5, 2.0));
        vec3 sunsetTint = vec3(1.0, 0.42, 0.16) * terminator * (0.20 + 0.14 * oceanMask);

        // Realistic Blinn-Phong solar specular glint strictly on ocean waters
        vec3 H = normalize(L + V);
        float ndh = max(dot(N, H), 0.0);
        float oceanSpec = pow(ndh, 54.0) * oceanMask * smoothstep(0.0, 0.22, ndl) * 0.72;
        float broadSheen = pow(ndh, 11.0) * oceanMask * smoothstep(-0.05, 0.35, ndl) * 0.16;

        // Subtle warm golden city lights appearing exclusively across the twilight/night hemisphere
        float cityMask = smoothstep(0.18, -0.24, ndl);
        vec3 cityGlow = nightLights * (cityMask * 1.45 + (1.0 - cityMask) * 0.12);

        // Delicate luminous coastline & country border trace (subtle, sleek enterprise aesthetic)
        float borderLine = border * (0.12 + 0.22 * cityMask);
        vec3 borderTrace = uBorderColor * borderLine;

        // Physically inspired Fresnel atmospheric scattering along the planet limb
        float ndv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndv, 3.3);
        float sunLimbBoost = 0.45 + 0.75 * smoothstep(-0.25, 0.65, ndl);
        vec3 atmoRim = mix(uAtmosphereColor, uRimColor, pow(1.0 - ndv, 5.0)) * fresnel * sunLimbBoost * 0.92;

        vec3 color = mix(nightBase, dayLit, dayFactor)
          + sunsetTint
          + vec3(0.75, 0.88, 1.0) * (oceanSpec + broadSheen)
          + cityGlow
          + borderTrace
          + atmoRim;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

export function createCloudsMaterial(
  cloudMap: THREE.Texture,
  sunDirection: THREE.Vector3
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uCloudMap: { value: cloudMap },
      uSunDir: { value: sunDirection.clone().normalize() },
      uOffset: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uCloudMap;
      uniform vec3 uSunDir;
      uniform float uOffset;
      varying vec2 vUv;
      varying vec3 vWorldNormal;

      void main() {
        vec2 uv = vec2(fract(vUv.x + uOffset), vUv.y);
        float density = texture2D(uCloudMap, uv).a;
        if (density < 0.02) discard;

        float ndl = dot(normalize(vWorldNormal), normalize(uSunDir));
        float dayLit = smoothstep(-0.25, 0.35, ndl);
        float twilight = exp(-pow((ndl + 0.04) * 5.8, 2.0));

        vec3 col = mix(vec3(0.08, 0.13, 0.24), vec3(0.95, 0.97, 1.0), dayLit);
        col += vec3(1.0, 0.56, 0.30) * twilight * 0.28;

        gl_FragColor = vec4(col, density * (0.28 + 0.52 * dayLit));
      }
    `,
  });
}

export function createAtmosphereHaloMaterial(
  sunDirection: THREE.Vector3,
  palette: GlobeThemePalette
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    uniforms: {
      uSunDir: { value: sunDirection.clone().normalize() },
      uColor: { value: palette.atmosphere.clone() },
      uRimColor: { value: palette.rim.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uColor;
      uniform vec3 uRimColor;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPosition;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPosition);
        // BackSide normal faces away, so dot(-N, V) peaks softly at grazing edge
        float edge = clamp(0.68 - dot(-N, V), 0.0, 1.0);
        float glow = pow(edge, 3.6);
        float ndl = dot(N, normalize(uSunDir));
        float sunSide = 0.38 + 0.85 * smoothstep(-0.45, 0.65, ndl);
        vec3 col = mix(uColor, uRimColor, edge * 0.65);
        gl_FragColor = vec4(col * glow * sunSide * 1.15, glow * sunSide * 0.72);
      }
    `,
  });
}

export function createStarfield(count = 2600): {
  points: THREE.Points;
  dispose: () => void;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  const spectral = [
    new THREE.Color('#dbeafe'), // O/B blue-white
    new THREE.Color('#ffffff'), // A/F pure white
    new THREE.Color('#fef3c7'), // G pale gold
    new THREE.Color('#fed7aa'), // K soft amber
    new THREE.Color('#bae6fd'), // light cyan tint
  ];

  for (let i = 0; i < count; i++) {
    // 30% concentrated into a soft diagonal Milky Way star band
    const inBand = i < count * 0.32;
    const u = Math.random() * Math.PI * 2;
    const r = 18 + Math.random() * 26;
    let x: number;
    let y: number;
    let z: number;

    if (inBand) {
      const spread = (Math.random() - 0.5) * 0.32 + (Math.random() - 0.5) * 0.24;
      x = r * Math.cos(u) * Math.cos(spread);
      y = r * Math.sin(spread);
      z = r * Math.sin(u) * Math.cos(spread);
      // Tilt band 38 degrees
      const tilt = 0.66;
      const ny = y * Math.cos(tilt) - z * Math.sin(tilt);
      const nz = y * Math.sin(tilt) + z * Math.cos(tilt);
      y = ny;
      z = nz;
    } else {
      const cosTheta = Math.random() * 2 - 1;
      const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
      x = r * sinTheta * Math.cos(u);
      y = r * cosTheta;
      z = r * sinTheta * Math.sin(u);
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const c = spectral[Math.floor(Math.random() * spectral.length)];
    const brightness = inBand ? 0.45 + Math.random() * 0.55 : 0.35 + Math.random() * 0.65;
    colors[i * 3] = c.r * brightness;
    colors[i * 3 + 1] = c.g * brightness;
    colors[i * 3 + 2] = c.b * brightness;

    const rareBright = Math.random() > 0.96 ? 2.4 : 0.8 + Math.random() * 1.4;
    sizes[i] = rareBright;
    phases[i] = Math.random() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        vColor = color;
        vTwinkle = 0.72 + 0.28 * sin(uTime * 1.8 + aPhase);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
        gl_PointSize = aSize * uPixelRatio * (46.0 / max(-mvPos.z, 1.0));
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float core = smoothstep(0.5, 0.0, d);
        float spark = pow(core, 2.2);
        gl_FragColor = vec4(vColor * (0.9 + spark * 0.6), spark * vTwinkle);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  return {
    points,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
