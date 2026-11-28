import * as THREE from 'three';
import { BuildPieceType, IslandDefinition, VesselSpec } from '../types/game';
import { ProceduralTextureSet } from './textures';

export interface ExplorerRig {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  torso: THREE.Group;
}

export interface FunnelRig {
  name: string;
  pivot: THREE.Group;
  baseY: number;
  zPos: number;
  height: number;
  triggerFrac: number;
  fallSide: number;
}

export interface DeckWalkSurface {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd: number;
  slopeAxis?: 'x' | 'z';
}

export interface ShipWallCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface VesselVisualRig {
  group: THREE.Group;
  sailMeshes: THREE.Mesh[];
  rudder: THREE.Object3D | null;
  wakeRing: THREE.Mesh;
  funnels: FunnelRig[];
  walkSurfaces: DeckWalkSurface[];
  wallColliders: ShipWallCollider[];
}

export function createExplorerModel(textures: ProceduralTextureSet): ExplorerRig {
  const group = new THREE.Group();

  const bootMat = new THREE.MeshStandardMaterial({ color: 0x3f2a1d, roughness: 0.85, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2c4a63, roughness: 0.88, metalness: 0.0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.72, metalness: 0.0 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b72, roughness: 0.65, metalness: 0.0 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0xc26d38, roughness: 0.82, metalness: 0.05 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.25, metalness: 0.85 });
  const hatMat = new THREE.MeshStandardMaterial({ map: textures.thatch, color: 0xf2d99b, roughness: 0.9, metalness: 0.0 });
  const hatBandMat = new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.55, metalness: 0.05 });

  // Contact shadow disc at bottom-center pivot (y = 0.02)
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.3),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.5,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  group.add(shadowPlane);

  const makeLeg = (xOffset: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.72, 0);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.55, 10), pantsMat);
    thigh.position.y = -0.27;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.3), bootMat);
    boot.position.set(0, -0.62, 0.04);
    boot.castShadow = true;
    legPivot.add(boot);

    return legPivot;
  };

  const leftLeg = makeLeg(-0.16);
  const rightLeg = makeLeg(0.16);
  group.add(leftLeg, rightLeg);

  const torso = new THREE.Group();
  torso.position.y = 0.72;
  group.add(torso);

  // Shirt torso (beveled cylinder/box silhouette)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.68, 12), shirtMat);
  body.position.y = 0.34;
  body.scale.set(1.05, 1, 0.72);
  body.castShadow = true;
  torso.add(body);

  // Brass belt buckle & strap
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.08, 12), bootMat);
  belt.position.y = 0.06;
  belt.scale.set(1.06, 1, 0.75);
  torso.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.04), brassMat);
  buckle.position.set(0, 0.06, 0.185);
  torso.add(buckle);

  // Backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.2), packMat);
  pack.position.set(0, 0.36, -0.22);
  pack.castShadow = true;
  torso.add(pack);

  // Arms
  const makeArm = (xOffset: number): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 0.62, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.32, 8), shirtMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    armPivot.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.28, 8), skinMat);
    forearm.position.y = -0.38;
    forearm.castShadow = true;
    armPivot.add(forearm);

    return armPivot;
  };

  const leftArm = makeArm(-0.34);
  const rightArm = makeArm(0.34);
  torso.add(leftArm, rightArm);

  // Head + Straw Sun Hat (LatheGeometry crown + brim)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
  head.position.y = 0.88;
  head.castShadow = true;
  torso.add(head);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 0.04, 18), hatMat);
  brim.position.y = 1.03;
  brim.castShadow = true;
  torso.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.18, 16), hatMat);
  crown.position.y = 1.13;
  crown.castShadow = true;
  torso.add(crown);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.242, 0.245, 0.045, 16), hatBandMat);
  band.position.y = 1.07;
  torso.add(band);

  return { group, leftLeg, rightLeg, leftArm, rightArm, torso };
}

function createCurvedHullGeometry(length: number, width: number, depth: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const hw = width * 0.5;
  const hl = length * 0.5;

  shape.moveTo(0, hl); // Bow tip (+Z in rotated space)
  shape.quadraticCurveTo(hw * 0.95, hl * 0.45, hw, -hl * 0.25);
  shape.quadraticCurveTo(hw * 0.85, -hl * 0.85, hw * 0.55, -hl);
  shape.lineTo(-hw * 0.55, -hl);
  shape.quadraticCurveTo(-hw * 0.85, -hl * 0.85, -hw, -hl * 0.25);
  shape.quadraticCurveTo(-hw * 0.95, hl * 0.45, 0, hl);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.14,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

export function createVesselModel(spec: VesselSpec, textures: ProceduralTextureSet): VesselVisualRig {
  const group = new THREE.Group();
  const sailMeshes: THREE.Mesh[] = [];
  const funnels: FunnelRig[] = [];
  const walkSurfaces: DeckWalkSurface[] = [];
  const wallColliders: ShipWallCollider[] = [];
  let rudder: THREE.Object3D | null = null;

  const L = spec.worldLength;
  const B = spec.worldBeam;

  const hullColorMap: Partial<Record<VesselSpec['id'], number>> = {
    freedom_ship: 0x09152b,
    largero: 0x1e293b,
    goodness_ship: 0x0f4c5c,
    icon_of_the_seas: 0x0369a1,
    ss_poseidon: 0x0c1118,
    brittanicolio: 0x0b1320,
    aurelia_colossus: 0x1e1b4b,
    oceantropolis: 0x0f2936,
    nabigoneuro: 0x1c2541,
    naguerolitanic: 0x16222f,
    eagerilio_titan: 0x1e3a5f,
    coralis_cruiser: 0x264653,
    suncrest_galleon: 0x6b3e22,
  };
  const isLiner = !['boatania', 'lagoon_runner', 'braneyio_brig', 'suncrest_galleon'].includes(spec.id);

  const hullMat = new THREE.MeshStandardMaterial({
    map: textures.woodDark,
    color: hullColorMap[spec.id] ?? 0x8f5b34,
    roughness: isLiner ? 0.42 : 0.74,
    metalness: isLiner ? 0.38 : 0.05,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlanks,
    color: 0xd5a066,
    roughness: 0.78,
    metalness: 0.02,
  });
  const superMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.42,
    metalness: 0.08,
  });
  const trimColorMap: Partial<Record<VesselSpec['id'], number>> = {
    freedom_ship: 0xfbbf24,
    largero: 0x38bdf8,
    goodness_ship: 0x10b981,
    icon_of_the_seas: 0x06b6d4,
    ss_poseidon: 0xdc2626,
    brittanicolio: 0xe11d48,
    aurelia_colossus: 0xf59e0b,
    oceantropolis: 0x0284c7,
    nabigoneuro: 0x14b8a6,
    naguerolitanic: 0xd97706,
  };
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColorMap[spec.id] ?? 0x0e7490,
    roughness: 0.36,
    metalness: 0.25,
  });
  const bulkheadMat = new THREE.MeshStandardMaterial({
    color: 0x1e242b,
    roughness: 0.85,
    metalness: 0.25,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe3b341,
    roughness: 0.22,
    metalness: 0.88,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.2,
  });
  const sailMat = new THREE.MeshStandardMaterial({
    map: textures.sailCloth,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd27d,
    emissive: 0xffa73b,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const makeBillowedSail = (w: number, h: number, y: number, z: number) => {
    const geo = new THREE.PlaneGeometry(w, h, 10, 8);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const sx = p.getX(i);
      const sy = p.getY(i);
      const bulge = Math.cos((sx / (w * 0.5)) * Math.PI * 0.5) * Math.cos((sy / (h * 0.5)) * Math.PI * 0.5) * (w * 0.16);
      p.setZ(i, bulge);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, sailMat);
    m.position.set(0, y, z);
    m.castShadow = true;
    group.add(m);
    sailMeshes.push(m);
  };

  const addWallBox = (
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (collide) {
      wallColliders.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minY: cy - h * 0.5,
        maxY: cy + h * 0.5,
        minZ: cz - d * 0.5,
        maxZ: cz + d * 0.5,
      });
    }
  };

  const addZStairRamp = (
    cx: number,
    width: number,
    zStart: number,
    yStart: number,
    zEnd: number,
    yEnd: number,
    mat: THREE.Material
  ) => {
    const dz = zEnd - zStart;
    const dy = yEnd - yStart;
    const len = Math.max(0.4, Math.hypot(dz, dy));
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.14, len), mat);
    mesh.position.set(cx, (yStart + yEnd) * 0.5 - 0.05, (zStart + zEnd) * 0.5);
    mesh.rotation.x = -Math.atan2(dy, dz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const minZ = Math.min(zStart, zEnd);
    const maxZ = Math.max(zStart, zEnd);
    walkSurfaces.push({
      minX: cx - width * 0.5,
      maxX: cx + width * 0.5,
      minZ,
      maxZ,
      yStart: zStart <= zEnd ? yStart : yEnd,
      yEnd: zStart <= zEnd ? yEnd : yStart,
      slopeAxis: 'z',
    });
  };

  const addXStairRamp = (
    cz: number,
    depth: number,
    xStart: number,
    yStart: number,
    xEnd: number,
    yEnd: number,
    mat: THREE.Material
  ) => {
    const dx = xEnd - xStart;
    const dy = yEnd - yStart;
    const len = Math.max(0.4, Math.hypot(dx, dy));
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, depth), mat);
    mesh.position.set((xStart + xEnd) * 0.5, (yStart + yEnd) * 0.5 - 0.05, cz);
    mesh.rotation.z = Math.atan2(dy, dx);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const minX = Math.min(xStart, xEnd);
    const maxX = Math.max(xStart, xEnd);
    walkSurfaces.push({
      minX,
      maxX,
      minZ: cz - depth * 0.5,
      maxZ: cz + depth * 0.5,
      yStart: xStart <= xEnd ? yStart : yEnd,
      yEnd: xStart <= xEnd ? yEnd : yStart,
      slopeAxis: 'x',
    });
  };

  if (spec.id === 'boatania') {
    // 2m Pocket Dinghy (walkable cockpit)
    const hull = new THREE.Mesh(createCurvedHullGeometry(L, B, 0.55), hullMat);
    hull.position.y = 0.38;
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    const floor = new THREE.Mesh(createCurvedHullGeometry(L * 0.84, B * 0.74, 0.1), deckMat);
    floor.position.y = 0.28;
    group.add(floor);

    walkSurfaces.push({
      minX: -B * 0.38,
      maxX: B * 0.38,
      minZ: -L * 0.42,
      maxZ: L * 0.4,
      yStart: 0.34,
      yEnd: 0.34,
    });

    const bench = new THREE.Mesh(new THREE.BoxGeometry(B * 0.72, 0.08, 0.34), deckMat);
    bench.position.set(0, 0.42, -0.15);
    group.add(bench);

    for (const side of [-1, 1]) {
      const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.9, 6), brassMat);
      oar.rotation.x = Math.PI * 0.46;
      oar.rotation.z = side * 0.25;
      oar.position.set(side * (B * 0.48), 0.46, 0.25);
      group.add(oar);
    }

    const bowRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 12), brassMat);
    bowRing.position.set(0, 0.54, L * 0.45);
    group.add(bowRing);

    rudder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.55, 0.32), trimMat);
    rudder.position.set(0, 0.02, -L * 0.53);
    group.add(rudder);
  } else if (spec.id === 'lagoon_runner') {
    // 12m Coastal Sailboat (walkable deck + stern boarding step)
    const hull = new THREE.Mesh(createCurvedHullGeometry(L, B, 0.85), hullMat);
    hull.position.y = 0.62;
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    const deck = new THREE.Mesh(createCurvedHullGeometry(L * 0.86, B * 0.78, 0.14), deckMat);
    deck.position.y = 0.52;
    group.add(deck);

    walkSurfaces.push({
      minX: -B * 0.4,
      maxX: B * 0.4,
      minZ: -L * 0.43,
      maxZ: L * 0.4,
      yStart: 0.6,
      yEnd: 0.6,
    });
    addZStairRamp(0, B * 0.52, -L * 0.56, -0.15, -L * 0.42, 0.6, deckMat);

    for (const bz of [-1.0, 0.65]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(B * 0.72, 0.1, 0.38), deckMat);
      bench.position.set(0, 0.64, bz);
      group.add(bench);
    }

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.6, 10), hullMat);
    mast.position.set(0, 2.7, 0.6);
    mast.castShadow = true;
    group.add(mast);

    makeBillowedSail(2.7, 3.1, 3.0, 0.74);

    const cleat = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.26, 10), brassMat);
    cleat.position.set(0, 0.82, L * 0.42);
    group.add(cleat);

    rudder = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.55), trimMat);
    rudder.position.set(0, 0.05, -L * 0.53);
    group.add(rudder);
  } else if (spec.id === 'braneyio_brig' || spec.id === 'suncrest_galleon') {
    // 48m Brigantine & 180m Royal Galleon with walkable deck, gangplanks & enterable captain's cabin
    const isGalleon = spec.id === 'suncrest_galleon';
    const hullDepth = isGalleon ? 2.2 : 1.55;

    const hull = new THREE.Mesh(createCurvedHullGeometry(L, B, hullDepth), hullMat);
    hull.position.y = hullDepth * 0.72;
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(B * 0.82, hullDepth * 0.85, 0.32), bulkheadMat);
    bulkhead.position.set(0, hullDepth * 0.24, 0);
    group.add(bulkhead);

    const mainDeckY = hullDepth * 0.68 + 0.1;
    const mainDeck = new THREE.Mesh(createCurvedHullGeometry(L * 0.88, B * 0.82, 0.18), deckMat);
    mainDeck.position.y = hullDepth * 0.68;
    group.add(mainDeck);

    walkSurfaces.push({
      minX: -B * 0.41,
      maxX: B * 0.41,
      minZ: -L * 0.43,
      maxZ: L * 0.42,
      yStart: mainDeckY,
      yEnd: mainDeckY,
    });

    // Port & Starboard boarding gangplanks
    const gangWidth = Math.max(1.1, B * 0.26);
    addXStairRamp(L * 0.04, gangWidth, B * 0.38, mainDeckY, B * 0.95, -0.18, deckMat);
    addXStairRamp(L * 0.04, gangWidth, -B * 0.95, -0.18, -B * 0.38, mainDeckY, deckMat);

    // Lower hull exterior collision walls (leaving gangplank opening clear)
    for (const side of [-1, 1]) {
      wallColliders.push(
        {
          minX: side > 0 ? B * 0.42 : -B * 0.5,
          maxX: side > 0 ? B * 0.5 : -B * 0.42,
          minY: -1.0,
          maxY: mainDeckY - 0.12,
          minZ: -L * 0.45,
          maxZ: L * 0.04 - gangWidth * 0.55,
        },
        {
          minX: side > 0 ? B * 0.42 : -B * 0.5,
          maxX: side > 0 ? B * 0.5 : -B * 0.42,
          minY: -1.0,
          maxY: mainDeckY - 0.12,
          minZ: L * 0.04 + gangWidth * 0.55,
          maxZ: L * 0.45,
        }
      );
    }

    // Enterable Raised Stern Quarterdeck / Captain's Cabin
    const qH = isGalleon ? 1.7 : 1.35;
    const qW = B * 0.72;
    const qLen = L * 0.28;
    const qCenterZ = -L * 0.28;
    const wallThick = 0.22;
    const qCenterY = mainDeckY + qH * 0.5;
    const qRoofY = mainDeckY + qH;

    // Cabin port, starboard, and stern walls
    addWallBox(-qW * 0.5 + wallThick * 0.5, qCenterY, qCenterZ, wallThick, qH, qLen, trimMat);
    addWallBox(qW * 0.5 - wallThick * 0.5, qCenterY, qCenterZ, wallThick, qH, qLen, trimMat);
    addWallBox(0, qCenterY, qCenterZ - qLen * 0.5 + wallThick * 0.5, qW, qH, wallThick, trimMat);

    // Front cabin bulkhead with wide center doorway
    const doorHalfW = Math.max(0.55, qW * 0.2);
    const wingW = qW * 0.5 - doorHalfW;
    if (wingW > 0.15) {
      addWallBox(-doorHalfW - wingW * 0.5, qCenterY, qCenterZ + qLen * 0.5 - wallThick * 0.5, wingW, qH, wallThick, trimMat);
      addWallBox(doorHalfW + wingW * 0.5, qCenterY, qCenterZ + qLen * 0.5 - wallThick * 0.5, wingW, qH, wallThick, trimMat);
    }

    // Interior warm ceiling lantern inside Captain's Cabin
    const cabinGlow = new THREE.Mesh(new THREE.BoxGeometry(qW * 0.25, 0.08, qLen * 0.35), lanternGlowMat);
    cabinGlow.position.set(0, qRoofY - 0.1, qCenterZ);
    group.add(cabinGlow);

    // Quarterdeck Roof (walkable upper helm deck) + stair ramp up from Main Deck
    const qRoof = new THREE.Mesh(new THREE.BoxGeometry(B * 0.76, 0.16, qLen + 0.2), deckMat);
    qRoof.position.set(0, qRoofY, qCenterZ);
    group.add(qRoof);

    walkSurfaces.push({
      minX: -B * 0.38,
      maxX: B * 0.38,
      minZ: qCenterZ - qLen * 0.5,
      maxZ: qCenterZ + qLen * 0.5,
      yStart: qRoofY + 0.09,
      yEnd: qRoofY + 0.09,
    });
    addZStairRamp(
      qW * 0.34,
      Math.max(0.75, qW * 0.24),
      qCenterZ + qLen * 0.5,
      qRoofY + 0.09,
      qCenterZ + qLen * 0.5 + 2.4,
      mainDeckY,
      deckMat
    );

    // Helm Wheel right in front of first-person helm position
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 16), brassMat);
    wheel.position.set(0, spec.helmHeight - 0.55, spec.helmZ + 0.85);
    group.add(wheel);

    // Bowsprit
    const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, L * 0.34, 10), hullMat);
    bowsprit.rotation.x = Math.PI * 0.4;
    bowsprit.position.set(0, hullDepth * 0.9, L * 0.56);
    group.add(bowsprit);

    // Masts + Sails
    const mastPositions = isGalleon ? [-L * 0.18, L * 0.08, L * 0.3] : [-L * 0.05, L * 0.24];
    mastPositions.forEach((mz, idx) => {
      const mH = (isGalleon ? 10.5 : 7.6) - idx * 0.9;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.18, mH, 10), hullMat);
      mast.position.set(0, hullDepth * 0.7 + mH * 0.45, mz);
      mast.castShadow = true;
      group.add(mast);

      const nest = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.45, 10), trimMat);
      nest.position.set(0, hullDepth * 0.7 + mH * 0.78, mz);
      group.add(nest);

      makeBillowedSail(B * 1.12 - idx * 0.45, mH * 0.44, hullDepth * 0.7 + mH * 0.48, mz + 0.22);
    });

    // Brass stern lanterns
    for (const lx of [-B * 0.26, B * 0.26]) {
      const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), lanternGlowMat);
      lamp.position.set(lx, qRoofY + 0.55, -L * 0.42);
      group.add(lamp);
    }

    rudder = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.6, 1.0), trimMat);
    rudder.position.set(0, -0.1, -L * 0.52);
    group.add(rudder);
  } else {
    // Ocean Liners & Ultra-Colossal Leviathans (1.4km Coralis Cruiser up to 1,200km THE FREEDOM SHIP)
    const sizeTierMap: Partial<Record<VesselSpec['id'], number>> = {
      coralis_cruiser: 1,
      eagerilio_titan: 2,
      naguerolitanic: 3,
      nabigoneuro: 4,
      oceantropolis: 5,
      aurelia_colossus: 6,
      brittanicolio: 7,
      ss_poseidon: 8,
      icon_of_the_seas: 9,
      goodness_ship: 10,
      largero: 11,
      freedom_ship: 12,
    };
    const tier = sizeTierMap[spec.id] ?? 3;
    const hullDepth = 2.0 + tier * 1.25;

    const hull = new THREE.Mesh(createCurvedHullGeometry(L, B, hullDepth), hullMat);
    hull.position.y = hullDepth * 0.72;
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Interior watertight bulkhead cap at amidships (visible if the ship splits in half)
    const bulkhead = new THREE.Mesh(new THREE.BoxGeometry(B * 0.88, hullDepth * 0.9, 0.45), bulkheadMat);
    bulkhead.position.set(0, hullDepth * 0.25, 0);
    group.add(bulkhead);

    // Sheer accent stripe along hull
    const sheer = new THREE.Mesh(createCurvedHullGeometry(L * 1.01, B * 1.01, 0.38 + tier * 0.05), trimMat);
    sheer.position.y = hullDepth * 0.76;
    group.add(sheer);

    // Walkable Main Promenade Deck
    const mainDeckY = hullDepth * 0.74 + 0.14;
    const mainDeck = new THREE.Mesh(createCurvedHullGeometry(L * 0.92, B * 0.88, 0.28), deckMat);
    mainDeck.position.y = hullDepth * 0.74;
    mainDeck.receiveShadow = true;
    group.add(mainDeck);

    walkSurfaces.push({
      minX: -B * 0.44,
      maxX: B * 0.44,
      minZ: -L * 0.45,
      maxZ: L * 0.45,
      yStart: mainDeckY,
      yEnd: mainDeckY,
    });

    // Port & Starboard Midship Boarding Gangplanks from sea level onto the Main Deck
    const gangWidth = Math.min(4.8, Math.max(2.0, L * 0.055));
    const gangOuterX = B * 0.46 + Math.max(3.8, mainDeckY * 1.45);
    addXStairRamp(L * 0.04, gangWidth, B * 0.41, mainDeckY, gangOuterX, -0.2, deckMat);
    addXStairRamp(L * 0.04, gangWidth, -gangOuterX, -0.2, -B * 0.41, mainDeckY, deckMat);

    // Hull Perimeter Colliders (below mainDeckY so ships are solid in the water while leaving gangplank openings clear)
    for (const side of [-1, 1]) {
      const hxMin = side > 0 ? B * 0.44 : -B * 0.5;
      const hxMax = side > 0 ? B * 0.5 : -B * 0.44;
      wallColliders.push(
        {
          minX: hxMin,
          maxX: hxMax,
          minY: -1.5,
          maxY: mainDeckY - 0.15,
          minZ: -L * 0.48,
          maxZ: L * 0.04 - gangWidth * 0.55,
        },
        {
          minX: hxMin,
          maxX: hxMax,
          minY: -1.5,
          maxY: mainDeckY - 0.15,
          minZ: L * 0.04 + gangWidth * 0.55,
          maxZ: L * 0.46,
        }
      );
    }
    // Bow & Stern hull ends
    wallColliders.push(
      {
        minX: -B * 0.36,
        maxX: B * 0.36,
        minY: -1.5,
        maxY: mainDeckY - 0.15,
        minZ: L * 0.44,
        maxZ: L * 0.5,
      },
      {
        minX: -B * 0.36,
        maxX: B * 0.36,
        minY: -1.5,
        maxY: mainDeckY - 0.15,
        minZ: -L * 0.5,
        maxZ: -L * 0.44,
      }
    );

    // Hollow, Enterable Multi-Tier Superstructure Decks aligned smoothly to helmHeight
    const deckTiers = tier >= 12 ? 8 : tier >= 8 ? 7 : Math.min(6, 1 + tier);
    const tierHeight = Math.max(2.1, (spec.helmHeight - 1.2 - hullDepth * 0.78) / deckTiers);
    const tierMeta: Array<{ tw: number; tl: number; tz: number; floorY: number }> = [];

    for (let t = 0; t < deckTiers; t++) {
      const tw = B * (0.78 - t * (deckTiers > 6 ? 0.048 : 0.065));
      const tl = L * (0.7 - t * (deckTiers > 6 ? 0.056 : 0.082));
      const floorY = hullDepth * 0.78 + t * tierHeight;
      const wallCenterY = floorY + tierHeight * 0.5;
      const tz = -L * 0.04 - t * (L * 0.012);
      const wallThick = Math.min(0.45, Math.max(0.22, tw * 0.025));

      tierMeta.push({ tw, tl, tz, floorY });

      // Walkable Interior Floor Slab
      const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.22, tl), t === 0 ? deckMat : superMat);
      floorSlab.position.set(0, floorY, tz);
      floorSlab.castShadow = true;
      floorSlab.receiveShadow = true;
      group.add(floorSlab);

      const walkY = floorY + 0.12;
      walkSurfaces.push({
        minX: -tw * 0.49,
        maxX: tw * 0.49,
        minZ: tz - tl * 0.49,
        maxZ: tz + tl * 0.49,
        yStart: walkY,
        yEnd: walkY,
      });

      // Port & Starboard Windowed Promenade Side Walls with an open midship breezeway doorway
      const sideDoorHalfZ = Math.min(3.2, Math.max(1.2, tl * 0.1));
      const sideSegLen = Math.max(0.6, tl * 0.5 - sideDoorHalfZ);
      const sillH = tierHeight * 0.36;
      const headerH = tierHeight * 0.24;
      const winH = tierHeight - sillH - headerH;

      for (const side of [-1, 1]) {
        const sx = side * (tw * 0.5 - wallThick * 0.5);
        for (const zDir of [-1, 1]) {
          const segCz = tz + zDir * (sideDoorHalfZ + sideSegLen * 0.5);
          addWallBox(sx, floorY + sillH * 0.5, segCz, wallThick, sillH, sideSegLen, superMat, true);
          addWallBox(sx, floorY + tierHeight - headerH * 0.5, segCz, wallThick, headerH, sideSegLen, superMat, false);

          const glassPanel = new THREE.Mesh(
            new THREE.BoxGeometry(wallThick * 0.55, winH, sideSegLen * 0.96),
            glassMat
          );
          glassPanel.position.set(sx, floorY + sillH + winH * 0.5, segCz);
          group.add(glassPanel);

          // Extend collider over full tier wall height so players can't walk through closed windows
          wallColliders.push({
            minX: sx - wallThick * 0.5,
            maxX: sx + wallThick * 0.5,
            minY: floorY,
            maxY: floorY + tierHeight,
            minZ: segCz - sideSegLen * 0.5,
            maxZ: segCz + sideSegLen * 0.5,
          });
        }
      }

      // Forward & Aft Bulkheads with wide centered enterable doorways!
      const doorHalfW = Math.min(3.6, Math.max(1.25, tw * 0.22));
      const wingW = tw * 0.5 - doorHalfW;
      if (wingW > 0.2) {
        for (const zSign of [-1, 1]) {
          const endZ = tz + zSign * (tl * 0.5 - wallThick * 0.5);
          addWallBox(-doorHalfW - wingW * 0.5, wallCenterY, endZ, wingW, tierHeight, wallThick, superMat, true);
          addWallBox(doorHalfW + wingW * 0.5, wallCenterY, endZ, wingW, tierHeight, wallThick, superMat, true);
        }
      }

      // Warm Interior Ceiling Strip Light inside the enterable deck
      const ceilingLight = new THREE.Mesh(
        new THREE.BoxGeometry(tw * 0.18, 0.08, tl * 0.72),
        lanternGlowMat
      );
      ceilingLight.position.set(0, floorY + tierHeight - 0.14, tz);
      group.add(ceilingLight);
    }

    // Top Sun Deck Roof enclosing the uppermost enterable deck
    const topMeta = tierMeta[tierMeta.length - 1];
    const roofY = hullDepth * 0.78 + deckTiers * tierHeight;
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(topMeta.tw, 0.24, topMeta.tl), superMat);
    roofSlab.position.set(0, roofY, topMeta.tz);
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    group.add(roofSlab);

    walkSurfaces.push({
      minX: -topMeta.tw * 0.49,
      maxX: topMeta.tw * 0.49,
      minZ: topMeta.tz - topMeta.tl * 0.49,
      maxZ: topMeta.tz + topMeta.tl * 0.49,
      yStart: roofY + 0.12,
      yEnd: roofY + 0.12,
    });

    // Deck-to-Deck Aft Stair Ramps (Main Deck -> Tier 0 -> ... -> Top Sun Deck)
    const stairW = Math.min(3.0, Math.max(1.2, topMeta.tw * 0.16));
    const t0 = tierMeta[0];
    const t0AftZ = t0.tz - t0.tl * 0.49;
    addZStairRamp(
      0,
      stairW,
      t0AftZ - Math.max(1.8, (t0.floorY + 0.12 - mainDeckY) * 1.4),
      mainDeckY,
      t0AftZ + 0.1,
      t0.floorY + 0.12,
      deckMat
    );

    for (let t = 0; t < tierMeta.length - 1; t++) {
      const curr = tierMeta[t];
      const next = tierMeta[t + 1];
      const currAft = curr.tz - curr.tl * 0.48;
      const nextAft = next.tz - next.tl * 0.48;
      const rampStartZ = Math.min(currAft + 0.2, nextAft - 2.4);
      addZStairRamp(
        next.tw * 0.3,
        stairW,
        rampStartZ,
        curr.floorY + 0.12,
        nextAft + 0.1,
        next.floorY + 0.12,
        trimMat
      );
    }

    // Final Stair Ramp from top interior deck aft terrace up onto the Top Sun Deck
    addZStairRamp(
      -topMeta.tw * 0.3,
      stairW,
      topMeta.tz - topMeta.tl * 0.5 - 2.4,
      topMeta.floorY + 0.12,
      topMeta.tz - topMeta.tl * 0.46,
      roofY + 0.12,
      trimMat
    );

    // Forward Panoramic Command Bridge (where First-Person Helm sits!)
    const bridgeW = spec.id === 'largero' ? B * 1.06 : B * 0.84;
    const bridgeH = 1.45 + Math.min(8, tier) * 0.22;
    const bridgeZ = spec.helmZ;
    const bridgeY = spec.helmHeight - 0.55;

    const bridgeBase = new THREE.Mesh(new THREE.BoxGeometry(bridgeW, bridgeH, L * 0.08), superMat);
    bridgeBase.position.set(0, bridgeY - 0.5, bridgeZ);
    bridgeBase.castShadow = true;
    group.add(bridgeBase);

    if (spec.id === 'largero') {
      const wingGlass = new THREE.Mesh(new THREE.BoxGeometry(bridgeW + 0.24, bridgeH * 0.42, L * 0.045), glassMat);
      wingGlass.position.set(0, bridgeY - 0.32, bridgeZ);
      group.add(wingGlass);
    }

    // Smokestacks / Funnels (pivoted at base to collapse on sinking)
    const funnelCountMap: Partial<Record<VesselSpec['id'], number>> = {
      ss_poseidon: 3,
      icon_of_the_seas: 2,
      goodness_ship: 4,
      largero: 5,
      freedom_ship: 6,
    };
    const funnelCount = funnelCountMap[spec.id] ?? Math.min(6, Math.max(2, Math.round(1 + tier * 0.75)));
    for (let f = 0; f < funnelCount; f++) {
      const fz = L * 0.08 - f * (L * (0.46 / funnelCount));
      const fHeight = 2.8 + Math.min(9, tier) * 1.15;
      const fRadius = 0.65 + Math.min(9, tier) * 0.22;

      const pivot = new THREE.Group();
      pivot.name = `vessel_funnel_${f}`;
      pivot.position.set(0, roofY, fz);

      const rakeGroup = new THREE.Group();
      rakeGroup.rotation.x = -0.14;

      const stack = new THREE.Mesh(new THREE.CylinderGeometry(fRadius * 0.84, fRadius, fHeight, 14), trimMat);
      stack.position.set(0, fHeight * 0.48, 0);
      stack.castShadow = true;
      rakeGroup.add(stack);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(fRadius * 0.9, fRadius * 0.88, fHeight * 0.22, 14),
        hullMat
      );
      cap.position.set(0, fHeight * 0.94, 0);
      rakeGroup.add(cap);

      pivot.add(rakeGroup);
      group.add(pivot);

      funnels.push({
        name: pivot.name,
        pivot,
        baseY: roofY,
        zPos: fz,
        height: fHeight,
        triggerFrac: 0.14 + (f / Math.max(1, funnelCount)) * 0.44,
        fallSide: f % 2 === 0 ? -1 : 1,
      });
    }

    // Signature Architecture for New Ships
    if (spec.id === 'icon_of_the_seas') {
      // Glowing forward AquaDome glass atrium + turquoise pool terrace
      const domeRadius = B * 0.28;
      const domeMat = new THREE.MeshStandardMaterial({
        color: 0x67e8f9,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.5,
        roughness: 0.1,
        metalness: 0.15,
        transparent: true,
        opacity: 0.84,
      });
      const aquaDome = new THREE.Mesh(
        new THREE.SphereGeometry(domeRadius, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        domeMat
      );
      aquaDome.position.set(0, roofY * 0.86, L * 0.21);
      group.add(aquaDome);

      const poolMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x0891b2,
        emissiveIntensity: 0.45,
        roughness: 0.12,
      });
      const poolStrip = new THREE.Mesh(new THREE.BoxGeometry(B * 0.42, 0.35, L * 0.26), poolMat);
      poolStrip.position.set(0, hullDepth * 0.78 + tierHeight * 1.1, L * 0.16);
      group.add(poolStrip);
    } else if (spec.id === 'goodness_ship') {
      // Emerald sanctuary botanical gardens & healing bio-domes along decks
      const gardenMat = new THREE.MeshStandardMaterial({
        color: 0x10b981,
        emissive: 0x047857,
        emissiveIntensity: 0.25,
        roughness: 0.78,
      });
      for (const side of [-1, 1]) {
        const parkStrip = new THREE.Mesh(new THREE.BoxGeometry(B * 0.12, 0.5, L * 0.48), gardenMat);
        parkStrip.position.set(side * (B * 0.36), hullDepth * 0.78 + 0.45, -L * 0.04);
        group.add(parkStrip);
      }
      for (const dz of [-L * 0.16, 0, L * 0.14]) {
        const bioDome = new THREE.Mesh(new THREE.SphereGeometry(B * 0.1, 12, 8), gardenMat);
        bioDome.position.set(0, roofY + 0.25, dz);
        group.add(bioDome);
      }
    } else if (spec.id === 'largero') {
      // Extra-wide dual side promenade sponsons
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(B * 0.14, tierHeight * 1.8, L * 0.56), trimMat);
        wing.position.set(side * (B * 0.46), hullDepth * 0.78 + tierHeight, -L * 0.04);
        group.add(wing);
      }
    } else if (spec.id === 'freedom_ship') {
      // Rooftop Aviation Runway/Airstrip atop the floating city (walkable!)
      const runwayY = roofY + 0.24;
      const runwayMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.1 });
      const runway = new THREE.Mesh(new THREE.BoxGeometry(B * 0.32, 0.35, L * 0.44), runwayMat);
      runway.position.set(0, runwayY, -L * 0.12);
      group.add(runway);

      walkSurfaces.push({
        minX: -B * 0.16,
        maxX: B * 0.16,
        minZ: -L * 0.34,
        maxZ: L * 0.1,
        yStart: runwayY + 0.18,
        yEnd: runwayY + 0.18,
      });

      const stripeMat = new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      });
      for (let s = -3; s <= 3; s++) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(B * 0.028, 0.08, L * 0.036), stripeMat);
        dash.position.set(0, runwayY + 0.2, -L * 0.12 + s * (L * 0.056));
        group.add(dash);
      }

      // Twin Golden Communication Spires flanking the bridge
      for (const side of [-1, 1]) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.65, 11.5, 10), brassMat);
        spire.position.set(side * (B * 0.32), spec.helmHeight + 4.8, bridgeZ - 2.0);
        group.add(spire);
      }

      // Glowing golden bow emblem
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(B * 0.09, 0), lanternGlowMat);
      crest.position.set(0, hullDepth * 0.92, L * 0.46);
      group.add(crest);
    }

    // Foredeck Helipad(s) & Radar Spire on Mega-Liners (Eagerilio Titan through THE FREEDOM SHIP)
    if (tier >= 2) {
      const padRadius = B * 0.26;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(padRadius, padRadius, 0.24, 20), trimMat);
      pad.position.set(0, hullDepth * 0.78 + 0.16, L * 0.34);
      group.add(pad);

      if (tier >= 5) {
        const aftPad = new THREE.Mesh(new THREE.CylinderGeometry(padRadius * 0.85, padRadius * 0.85, 0.24, 20), trimMat);
        aftPad.position.set(0, hullDepth * 0.78 + 0.16, -L * 0.4);
        group.add(aftPad);
      }

      const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.38, 3.8 + Math.min(9, tier) * 1.0, 8), brassMat);
      radarMast.position.set(0, spec.helmHeight + 1.8 + Math.min(9, tier) * 0.5, bridgeZ - 1.4);
      group.add(radarMast);
    }

    rudder = new THREE.Mesh(new THREE.BoxGeometry(0.36, hullDepth * 0.75, 2.4), trimMat);
    rudder.position.set(0, -0.3, -L * 0.51);
    group.add(rudder);
  }

  const wakeRing = new THREE.Mesh(
    new THREE.RingGeometry(B * 0.55, B * 0.9, 28),
    new THREE.MeshBasicMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  wakeRing.rotation.x = -Math.PI / 2;
  wakeRing.scale.set(1, L / Math.max(1, B), 1);
  wakeRing.position.y = 0.08;
  group.add(wakeRing);

  return { group, sailMeshes, rudder, wakeRing, funnels, walkSurfaces, wallColliders };
}

export function createNameplateSprite(name: string, colorHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(12, 10, 232, 44, 14);
    ctx.fill();
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name.slice(0, 16), 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 0.6, 1);
  return sprite;
}

export function createBuildPieceModel(
  type: BuildPieceType,
  textures: ProceduralTextureSet,
  isGhost = false
): THREE.Group {
  const group = new THREE.Group();

  const makeMat = (opts: THREE.MeshStandardMaterialParameters) => {
    if (isGhost) {
      return new THREE.MeshStandardMaterial({
        color: opts.color ?? 0x38bdf8,
        roughness: 0.4,
        metalness: 0.1,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      });
    }
    return new THREE.MeshStandardMaterial(opts);
  };

  const plankMat = makeMat({ map: textures.woodPlanks, color: 0xdfb17b, roughness: 0.78, metalness: 0.02 });
  const beamMat = makeMat({ map: textures.woodDark, color: 0x87542f, roughness: 0.85, metalness: 0.04 });
  const thatchMat = makeMat({ map: textures.thatch, color: 0xe6c37a, roughness: 0.92, metalness: 0.0 });
  const brassMat = makeMat({ color: 0xd9a441, roughness: 0.25, metalness: 0.85 });
  const glassMat = makeMat({ color: 0xbae6fd, roughness: 0.1, metalness: 0.15, transparent: true, opacity: isGhost ? 0.45 : 0.65 });

  const W = 2.4;

  if (type === 'planks') {
    // 4-part wood plank platform (bottom-center pivot y = 0)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, W), plankMat);
    deck.position.y = 0.14;
    deck.castShadow = !isGhost;
    deck.receiveShadow = !isGhost;
    group.add(deck);

    for (const zOff of [-0.82, 0, 0.82]) {
      const joist = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.08, 0.16), beamMat);
      joist.position.set(0, 0.04, zOff);
      group.add(joist);
    }

    for (const cx of [-1.05, 1.05]) {
      for (const cz of [-1.05, 1.05]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8), brassMat);
        bolt.position.set(cx, 0.23, cz);
        group.add(bolt);
      }
    }
  } else if (type === 'wall') {
    // 4-part framed plank wall
    const panel = new THREE.Mesh(new THREE.BoxGeometry(W - 0.16, 2.2, 0.16), plankMat);
    panel.position.y = 1.2;
    panel.castShadow = !isGhost;
    panel.receiveShadow = !isGhost;
    group.add(panel);

    const sill = new THREE.Mesh(new THREE.BoxGeometry(W, 0.14, 0.24), beamMat);
    sill.position.y = 0.07;
    sill.castShadow = !isGhost;
    group.add(sill);

    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(W, 0.14, 0.24), beamMat);
    topPlate.position.y = 2.33;
    topPlate.castShadow = !isGhost;
    group.add(topPlate);

    for (const px of [-W * 0.5 + 0.11, W * 0.5 - 0.11]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 0.24), beamMat);
      post.position.set(px, 1.2, 0);
      post.castShadow = !isGhost;
      group.add(post);
    }
  } else if (type === 'window') {
    // 7-part tropical shuttered window wall
    const lower = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.85, 0.16), plankMat);
    lower.position.y = 0.48;
    lower.castShadow = !isGhost;
    group.add(lower);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.48, 0.16), plankMat);
    upper.position.y = 2.12;
    upper.castShadow = !isGhost;
    group.add(upper);

    for (const sx of [-0.88, 0.88]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.96, 0.16), plankMat);
      side.position.set(sx, 1.38, 0);
      side.castShadow = !isGhost;
      group.add(side);
    }

    for (const px of [-W * 0.5 + 0.11, W * 0.5 - 0.11]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 0.24), beamMat);
      post.position.set(px, 1.2, 0);
      post.castShadow = !isGhost;
      group.add(post);
    }

    const windowSill = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 0.28), beamMat);
    windowSill.position.set(0, 0.92, 0);
    group.add(windowSill);

    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.88, 0.05), glassMat);
    glass.position.set(0, 1.4, 0);
    group.add(glass);

    // Mullion cross
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.09), beamMat);
    mullionV.position.set(0, 1.4, 0);
    group.add(mullionV);
  } else if (type === 'door') {
    // 7-part doorway wall with hinged door leaf and brass knob
    for (const sx of [-0.82, 0.82]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.58, 2.3, 0.16), plankMat);
      side.position.set(sx, 1.18, 0);
      side.castShadow = !isGhost;
      group.add(side);
    }

    const header = new THREE.Mesh(new THREE.BoxGeometry(W, 0.42, 0.24), beamMat);
    header.position.y = 2.19;
    header.castShadow = !isGhost;
    group.add(header);

    for (const px of [-W * 0.5 + 0.11, W * 0.5 - 0.11]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 0.24), beamMat);
      post.position.set(px, 1.2, 0);
      post.castShadow = !isGhost;
      group.add(post);
    }

    // Slightly ajar wooden door leaf
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.48, 0.06, 0);
    doorPivot.rotation.y = 0.42;
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.9, 0.1), beamMat);
    doorLeaf.position.set(0.48, 0.95, 0);
    doorLeaf.castShadow = !isGhost;
    doorPivot.add(doorLeaf);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), brassMat);
    knob.position.set(0.84, 0.95, 0.08);
    doorPivot.add(knob);
    group.add(doorPivot);
  } else if (type === 'roof') {
    // 4-part pitched thatched roof
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-1.42, 0);
    roofShape.lineTo(0, 1.22);
    roofShape.lineTo(1.42, 0);
    roofShape.lineTo(1.24, -0.14);
    roofShape.lineTo(0, 0.98);
    roofShape.lineTo(-1.24, -0.14);
    roofShape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(roofShape, {
      depth: 2.75,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    extrudeGeo.translate(0, 0, -1.375);

    const thatchMesh = new THREE.Mesh(extrudeGeo, thatchMat);
    thatchMesh.position.y = 0.08;
    thatchMesh.castShadow = !isGhost;
    thatchMesh.receiveShadow = !isGhost;
    group.add(thatchMesh);

    const ridgePole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.95, 10), beamMat);
    ridgePole.rotation.x = Math.PI / 2;
    ridgePole.position.y = 1.26;
    ridgePole.castShadow = !isGhost;
    group.add(ridgePole);

    for (const gz of [-1.22, 1.22]) {
      const tieBeam = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.14, 0.14), beamMat);
      tieBeam.position.set(0, 0.06, gz);
      group.add(tieBeam);
    }
  } else if (type === 'pillar') {
    // 6-part stilt foundation post cluster (2.4m tall)
    for (const cx of [-0.98, 0.98]) {
      for (const cz of [-0.98, 0.98]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.4, 10), beamMat);
        post.position.set(cx, 1.2, cz);
        post.castShadow = !isGhost;
        group.add(post);
      }
    }
    const crossA = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 0.12), plankMat);
    crossA.position.set(0, 1.15, 0);
    group.add(crossA);
    const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 2.15), plankMat);
    crossB.position.set(0, 1.15, 0);
    group.add(crossB);
  }

  return group;
}

export function createIslandLandmark(
  island: IslandDefinition,
  textures: ProceduralTextureSet,
  groundHeightAt: (x: number, z: number) => number
): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ map: textures.woodPlanks, color: 0xc9935b, roughness: 0.8 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ map: textures.woodDark, color: 0x6b4326, roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.stone, color: 0x7c858b, roughness: 0.9 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe3b341, roughness: 0.25, metalness: 0.85 });

  const placeOnGround = (obj: THREE.Object3D, x: number, z: number, yOffset = 0) => {
    const gy = groundHeightAt(x, z);
    obj.position.set(x, gy + yOffset, z);
    group.add(obj);
  };

  if (island.biome === 'cove') {
    // Island Braneyio: Starter Wooden Harbor Jetty + Welcome Arch Sign
    const jetty = new THREE.Group();
    const angle = island.harborAngle;
    const dockLen = 18;
    const startR = island.radius * 0.62;
    const jx = island.centerX + Math.cos(angle) * startR;
    const jz = island.centerZ + Math.sin(angle) * startR;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, dockLen), woodMat);
    deck.position.set(0, 0.85, dockLen * 0.45);
    deck.castShadow = true;
    deck.receiveShadow = true;
    jetty.add(deck);

    for (let p = 0; p < 5; p++) {
      const pz = p * 4;
      for (const px of [-1.45, 1.45]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 3.2, 8), darkWoodMat);
        post.position.set(px, 0.1, pz);
        post.castShadow = true;
        jetty.add(post);
      }
    }
    const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8), darkWoodMat);
    lanternPost.position.set(1.45, 1.9, dockLen * 0.88);
    jetty.add(lanternPost);
    const lantern = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xffe49e, emissive: 0xffaa33, emissiveIntensity: 1.5 })
    );
    lantern.position.set(1.45, 3.0, dockLen * 0.88);
    jetty.add(lantern);

    jetty.position.set(jx, 0, jz);
    jetty.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle));
    group.add(jetty);

    // Starter Cottage Frame on Island Braneyio
    const cottage = new THREE.Group();
    const floor = createBuildPieceModel('planks', textures);
    const wallL = createBuildPieceModel('wall', textures);
    wallL.position.set(-1.1, 0.22, 0);
    wallL.rotation.y = Math.PI / 2;
    const roof = createBuildPieceModel('roof', textures);
    roof.position.set(0, 2.6, 0);
    cottage.add(floor, wallL, roof);
    placeOnGround(cottage, island.centerX - 6, island.centerZ - 4, -0.05);
  } else if (island.biome === 'volcanic') {
    // Eagerilio: Basalt Stone Arch + Glowing Brazier
    const arch = new THREE.Group();
    const leftPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 6.2, 7), stoneMat);
    leftPillar.position.set(-2.4, 3.0, 0);
    leftPillar.castShadow = true;
    const rightPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 6.2, 7), stoneMat);
    rightPillar.position.set(2.4, 3.0, 0);
    rightPillar.castShadow = true;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.3, 1.8), stoneMat);
    lintel.position.set(0, 6.3, 0);
    lintel.castShadow = true;
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 0),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.2, roughness: 0.2 })
    );
    gem.position.set(0, 4.9, 0);
    arch.add(leftPillar, rightPillar, lintel, gem);
    placeOnGround(arch, island.centerX + 2, island.centerZ - 2, -0.4);
  } else if (island.biome === 'park') {
    // SouthHaven Park: Coastal Lighthouse on Promontory + Park Gazebo
    const lighthouse = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.7, 2.2, 12), stoneMat);
    base.position.y = 1.1;
    base.castShadow = true;
    const towerLower = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 2.1, 5.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })
    );
    towerLower.position.y = 4.8;
    towerLower.castShadow = true;
    const towerBand = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.7, 3.4, 14),
      new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.65 })
    );
    towerBand.position.y = 9.1;
    towerBand.castShadow = true;
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.35, 14), brassMat);
    gallery.position.y = 10.9;
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.0, 1.5, 12),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.8 })
    );
    beacon.position.y = 11.75;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.4, 14), brassMat);
    cap.position.y = 13.1;
    lighthouse.add(base, towerLower, towerBand, gallery, beacon, cap);
    placeOnGround(lighthouse, island.centerX + 21, island.centerZ - 17, -0.5);
  } else if (island.biome === 'atoll') {
    // Coralis Cay: Reef Totem & Driftwood Canopy
    const canopy = new THREE.Group();
    for (const cx of [-1.8, 1.8]) {
      for (const cz of [-1.8, 1.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.0, 8), darkWoodMat);
        post.position.set(cx, 1.5, cz);
        post.castShadow = true;
        canopy.add(post);
      }
    }
    const roof = createBuildPieceModel('roof', textures);
    roof.scale.set(1.6, 1.2, 1.6);
    roof.position.y = 2.85;
    canopy.add(roof);
    placeOnGround(canopy, island.centerX + 22, island.centerZ + 6, -0.2);
  } else if (island.biome === 'highland') {
    // Suncrest Harbor: Cliffside Timber Watchtower
    const tower = new THREE.Group();
    const deck = createBuildPieceModel('planks', textures);
    deck.scale.set(1.4, 1.0, 1.4);
    deck.position.y = 2.4;
    const stilt = createBuildPieceModel('pillar', textures);
    stilt.scale.set(1.3, 1.0, 1.3);
    const roof = createBuildPieceModel('roof', textures);
    roof.scale.set(1.4, 1.1, 1.4);
    roof.position.y = 4.6;
    tower.add(stilt, deck, roof);
    placeOnGround(tower, island.centerX - 8, island.centerZ + 12, -0.3);
  }

  return group;
}

export function createIcebergModel(scale = 1): THREE.Group {
  const group = new THREE.Group();

  const iceCapMat = new THREE.MeshStandardMaterial({
    color: 0xeaf8ff,
    roughness: 0.22,
    metalness: 0.08,
  });
  const glacierBlueMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.16,
    metalness: 0.12,
  });
  const deepIceMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.2,
    metalness: 0.1,
    transparent: true,
    opacity: 0.85,
  });

  // Submerged glacial shelf
  const shelf = new THREE.Mesh(new THREE.DodecahedronGeometry(4.2, 0), deepIceMat);
  shelf.scale.set(1.3, 0.55, 1.15);
  shelf.position.y = -0.9;
  group.add(shelf);

  // Main jagged crystalline spire
  const mainPeak = new THREE.Mesh(new THREE.ConeGeometry(3.2, 7.2, 6), iceCapMat);
  mainPeak.position.set(0, 2.4, 0);
  mainPeak.rotation.y = 0.4;
  mainPeak.castShadow = true;
  mainPeak.receiveShadow = true;
  group.add(mainPeak);

  // Secondary blue glacier ridge
  const sideRidge = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.8, 5), glacierBlueMat);
  sideRidge.position.set(2.1, 1.4, -1.1);
  sideRidge.rotation.set(0.18, 1.1, -0.22);
  sideRidge.castShadow = true;
  group.add(sideRidge);

  // Third ice buttress
  const frontFlank = new THREE.Mesh(new THREE.DodecahedronGeometry(2.0, 0), iceCapMat);
  frontFlank.position.set(-1.9, 0.7, 1.5);
  frontFlank.scale.set(1.1, 0.8, 0.9);
  frontFlank.castShadow = true;
  group.add(frontFlank);

  group.scale.setScalar(scale);
  return group;
}

export function createSeaMineModel(): THREE.Group {
  const group = new THREE.Group();

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262c33,
    roughness: 0.52,
    metalness: 0.78,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0x9ca3af,
    roughness: 0.3,
    metalness: 0.88,
  });
  const warnMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.6,
    roughness: 0.25,
  });

  // Tethered anchor chain extending downward
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6.0, 6), ironMat);
  chain.position.y = -3.0;
  group.add(chain);

  // Spherical riveted naval mine hull
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.92, 16, 12), ironMat);
  body.position.y = 0.15;
  body.castShadow = true;
  group.add(body);

  // Equator weld band
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.93, 0.055, 8, 20), hornMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.15;
  group.add(band);

  // Contact horns (6 radial spikes + top spike)
  const hornGeo = new THREE.ConeGeometry(0.11, 0.42, 6);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const horn = new THREE.Mesh(hornGeo, hornMat);
    horn.position.set(Math.cos(ang) * 1.02, 0.35, Math.sin(ang) * 1.02);
    horn.lookAt(Math.cos(ang) * 3, 0.75, Math.sin(ang) * 3);
    horn.rotateX(Math.PI / 2);
    group.add(horn);
  }

  // Glowing red fuse beacon on top
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), warnMat);
  beacon.position.y = 1.12;
  group.add(beacon);

  return group;
}

export function createUnderwaterRockModel(textures: ProceduralTextureSet, scale = 1): THREE.Group {
  const group = new THREE.Group();

  const reefStoneMat = new THREE.MeshStandardMaterial({
    map: textures.stone,
    color: 0x4b585e,
    roughness: 0.92,
    metalness: 0.04,
  });
  const kelpMat = new THREE.MeshStandardMaterial({
    color: 0x2f6b4f,
    roughness: 0.85,
  });

  // Main submerged jagged reef spire (sits mostly under sea level y = -0.35 to -1.5)
  const spire = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3, 0), reefStoneMat);
  spire.position.set(0, -1.05, 0);
  spire.scale.set(1.25, 0.85, 1.1);
  group.add(spire);

  // Secondary sharp tooth just beneath the waves
  const tooth = new THREE.Mesh(new THREE.ConeGeometry(1.15, 2.0, 5), reefStoneMat);
  tooth.position.set(1.1, -1.0, -0.6);
  tooth.rotation.z = -0.25;
  group.add(tooth);

  // Mossy reef cap & faint surface foam ring so keen captains can spot the shoal
  const moss = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), kelpMat);
  moss.position.set(-0.9, -1.15, 0.8);
  moss.scale.set(1.1, 0.6, 1.0);
  group.add(moss);

  const shoalFoam = new THREE.Mesh(
    new THREE.RingGeometry(1.7, 2.5, 20),
    new THREE.MeshBasicMaterial({
      color: 0xdff9ff,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  shoalFoam.rotation.x = -Math.PI / 2;
  shoalFoam.position.y = 0.04;
  group.add(shoalFoam);

  group.scale.setScalar(scale);
  return group;
}

export interface TsunamiRig {
  group: THREE.Group;
  width: number;
  height: number;
  foamApron: THREE.Mesh;
}

export function createTsunamiWaveModel(): TsunamiRig {
  const group = new THREE.Group();
  const width = 260;
  const height = 19;

  // Curved overhanging tidal wave cross-section (in Z-Y plane, extruded along X)
  const waveShape = new THREE.Shape();
  waveShape.moveTo(-26, -1.5);
  waveShape.lineTo(14, -1.5);
  waveShape.quadraticCurveTo(6, 5, 11, 13.5);
  waveShape.quadraticCurveTo(15, height, 18.5, height - 2.6);
  waveShape.quadraticCurveTo(13, height + 1.5, 4, height - 1.5);
  waveShape.quadraticCurveTo(-8, 9, -26, -1.5);

  const waveGeo = new THREE.ExtrudeGeometry(waveShape, {
    depth: width,
    bevelEnabled: false,
    curveSegments: 14,
  });
  // Rotate so extrusion runs along X (-width/2 .. +width/2) and wave advances toward +Z
  waveGeo.translate(0, 0, -width * 0.5);
  waveGeo.rotateY(-Math.PI / 2);

  const waveMat = new THREE.MeshStandardMaterial({
    color: 0x0b7285,
    emissive: 0x083344,
    emissiveIntensity: 0.22,
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });
  const wall = new THREE.Mesh(waveGeo, waveMat);
  group.add(wall);

  // Foamy white breaking crest along the top curl
  const crestGeo = new THREE.CylinderGeometry(3.2, 4.0, width * 0.98, 12, 1);
  crestGeo.rotateZ(Math.PI / 2);
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xf0fdfa,
    emissive: 0xcffafe,
    emissiveIntensity: 0.28,
    roughness: 0.65,
    transparent: true,
    opacity: 0.86,
  });
  const crest = new THREE.Mesh(crestGeo, foamMat);
  crest.position.set(0, height - 1.8, 13.5);
  group.add(crest);

  // Leading surging foam apron at water level
  const apronGeo = new THREE.BoxGeometry(width * 0.98, 1.3, 12);
  const foamApron = new THREE.Mesh(apronGeo, foamMat);
  foamApron.position.set(0, 0.4, 15.5);
  group.add(foamApron);

  return { group, width, height, foamApron };
}

export interface TornadoRig {
  group: THREE.Group;
  vortexRings: THREE.Mesh[];
  debrisGroup: THREE.Group;
  sprayRing: THREE.Mesh;
}

export function createTornadoModel(): TornadoRig {
  const group = new THREE.Group();
  const vortexRings: THREE.Mesh[] = [];

  const funnelMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.85,
    metalness: 0.05,
    transparent: true,
    opacity: 0.72,
  });

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.9,
    transparent: true,
    opacity: 0.56,
  });

  // Inner tapered vortex core reaching high into storm clouds
  const coreGeo = new THREE.CylinderGeometry(18, 2.2, 82, 18, 1, true);
  const core = new THREE.Mesh(coreGeo, funnelMat);
  core.position.y = 41;
  group.add(core);

  // Stacked rotating swirling cloud bands
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const radius = 2.6 + Math.pow(t, 1.45) * 16.5;
    const tube = 0.85 + t * 2.2;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 20), ringMat);
    ring.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.08 : -0.08);
    ring.position.set(Math.sin(i * 1.1) * (1.2 - t), 3.5 + t * 76, Math.cos(i * 1.3) * (1.2 - t));
    group.add(ring);
    vortexRings.push(ring);
  }

  // Sea-spray collar at base
  const sprayRing = new THREE.Mesh(
    new THREE.RingGeometry(4.5, 16, 26),
    new THREE.MeshBasicMaterial({
      color: 0xe0f7ff,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  sprayRing.rotation.x = -Math.PI / 2;
  sprayRing.position.y = 0.3;
  group.add(sprayRing);

  // Orbiting debris / spray chunks near base
  const debrisGroup = new THREE.Group();
  const debrisGeo = new THREE.DodecahedronGeometry(0.65, 0);
  const debrisMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 });
  for (let d = 0; d < 16; d++) {
    const ang = (d / 16) * Math.PI * 2;
    const r = 5 + (d % 4) * 2.6;
    const chunk = new THREE.Mesh(debrisGeo, debrisMat);
    chunk.position.set(Math.cos(ang) * r, 2 + (d % 5) * 3.2, Math.sin(ang) * r);
    chunk.scale.setScalar(0.6 + (d % 3) * 0.35);
    debrisGroup.add(chunk);
  }
  group.add(debrisGroup);

  return { group, vortexRings, debrisGroup, sprayRing };
}


