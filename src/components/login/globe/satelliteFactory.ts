import * as THREE from 'three';

export type SatelliteKind = 'iss' | 'relay' | 'sentinel';

export interface SatelliteBuildResult {
  group: THREE.Group;
  beaconMaterial: THREE.MeshBasicMaterial;
  laserMaterial: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function createSolarPanelTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0a1f4a');
  grad.addColorStop(0.5, '#102e6b');
  grad.addColorStop(1, '#081a3d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Photovoltaic cell grid
  ctx.strokeStyle = 'rgba(148, 197, 255, 0.52)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y <= h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let x = 0; x <= w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Fine silver busbars
  ctx.strokeStyle = 'rgba(226, 238, 255, 0.25)';
  ctx.lineWidth = 0.8;
  for (let x = 8; x < w; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // Subtle gold/copper outer frame border
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a composite multi-part 3D spacecraft model with thermal MLI foil bus,
 * dual solar array wings on aluminum boom trusses, parabolic Ka-band dish,
 * optical ISL laser turret, thermal radiators, and wingtip strobe beacons.
 */
export function buildSatelliteModel(
  kind: SatelliteKind,
  beaconColorHex: string
): SatelliteBuildResult {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const solarTex = createSolarPanelTexture();
  textures.push(solarTex);

  const goldFoilMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8a33a,
      metalness: 0.88,
      roughness: 0.30,
    })
  );

  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd5dde8,
      metalness: 0.72,
      roughness: 0.36,
    })
  );

  const darkTrussMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.65,
      roughness: 0.48,
    })
  );

  const radiatorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeef2f7,
      metalness: 0.15,
      roughness: 0.62,
    })
  );

  const solarMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: solarTex,
      metalness: 0.48,
      roughness: 0.24,
      emissive: new THREE.Color('#0c275e'),
      emissiveIntensity: 0.38,
    })
  );

  const beaconMaterial = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(beaconColorHex),
    })
  );

  const laserMaterial = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#5eead4'),
    })
  );

  // 1. Primary Spacecraft Bus (Octagonal Thermal Foil Body)
  const busRadius = kind === 'iss' ? 0.026 : 0.022;
  const busLen = kind === 'iss' ? 0.072 : 0.044;
  const bus = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(busRadius, busRadius, busLen, 8)),
    goldFoilMat
  );
  bus.rotation.z = Math.PI / 2;
  group.add(bus);

  // 2. Structural Titanium End Rings
  const ringGeo = trackGeo(new THREE.CylinderGeometry(busRadius * 1.12, busRadius * 1.12, 0.008, 12));
  const ringL = new THREE.Mesh(ringGeo, titaniumMat);
  ringL.rotation.z = Math.PI / 2;
  ringL.position.x = -busLen * 0.44;
  group.add(ringL);

  const ringR = ringL.clone();
  ringR.position.x = busLen * 0.44;
  group.add(ringR);

  // 3. Cross pressurized module for ISS-class station
  if (kind === 'iss') {
    const crossMod = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.088, 12)),
      titaniumMat
    );
    crossMod.rotation.x = Math.PI / 2;
    group.add(crossMod);

    const cup = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.016, 12, 10)),
      radiatorMat
    );
    cup.position.set(0, 0.012, 0.045);
    group.add(cup);
  }

  // 4. Aluminum Boom Truss holding Solar Wings
  const span = kind === 'iss' ? 0.25 : kind === 'relay' ? 0.21 : 0.17;
  const boom = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.004, 0.004, span, 8)),
    darkTrussMat
  );
  boom.rotation.z = Math.PI / 2;
  group.add(boom);

  // 5. Hinged Dual Multi-Panel Solar Array Wings
  const wingLen = kind === 'iss' ? 0.082 : 0.068;
  const wingWidth = kind === 'iss' ? 0.028 : 0.024;
  const wingGeo = trackGeo(new THREE.BoxGeometry(wingWidth, 0.0025, wingLen));
  const wingOffsets = kind === 'iss' ? [-0.105, -0.066, 0.066, 0.105] : [-0.075, 0.075];

  for (const xOff of wingOffsets) {
    const wing = new THREE.Mesh(wingGeo, solarMat);
    wing.position.set(xOff, 0, 0);
    wing.rotation.x = 0.22;
    group.add(wing);
  }

  // 6. Steerable Parabolic Ka-Band Dish Antenna (LatheGeometry)
  const dishPts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.01, 0.002),
    new THREE.Vector2(0.02, 0.007),
    new THREE.Vector2(0.026, 0.014),
  ];
  const dishGeo = trackGeo(new THREE.LatheGeometry(dishPts, 18));
  const dishMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.35,
      roughness: 0.42,
      side: THREE.DoubleSide,
    })
  );
  const dish = new THREE.Mesh(dishGeo, dishMat);
  dish.position.set(0, -0.024, 0.008);
  dish.rotation.x = Math.PI;
  group.add(dish);

  const feedMast = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0016, 0.002, 0.022, 6)),
    darkTrussMat
  );
  feedMast.position.set(0, -0.032, 0.008);
  group.add(feedMast);

  // 7. Optical Inter-Satellite Laser Transceiver Turret
  const turret = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.008, 0.010, 0.016, 10)),
    titaniumMat
  );
  turret.position.set(0, 0.024, 0);
  group.add(turret);

  const aperture = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.006, 10, 8)),
    laserMaterial
  );
  aperture.position.set(0, 0.032, 0);
  group.add(aperture);

  // 8. Thermal Radiator Fins
  const radGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.002, 0.036));
  const rad = new THREE.Mesh(radGeo, radiatorMat);
  rad.position.set(0, 0.018, -0.032);
  group.add(rad);

  // 9. Wingtip Navigation Strobe Beacons
  const beaconGeo = trackGeo(new THREE.SphereGeometry(0.0065, 8, 8));
  const bL = new THREE.Mesh(beaconGeo, beaconMaterial);
  bL.position.set(-span * 0.5, 0, 0);
  group.add(bL);
  const bR = new THREE.Mesh(beaconGeo, beaconMaterial);
  bR.position.set(span * 0.5, 0, 0);
  group.add(bR);

  // Slightly enlarge for clean silhouette readability from login camera distance
  const scaleFactor = kind === 'iss' ? 1.18 : kind === 'relay' ? 1.0 : 0.92;
  group.scale.setScalar(scaleFactor);

  return {
    group,
    beaconMaterial,
    laserMaterial,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
