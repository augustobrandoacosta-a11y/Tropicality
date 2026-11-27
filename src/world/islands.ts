import { IslandDefinition } from '../types/game';

export const SEA_LEVEL = 0;

export const ISLANDS: IslandDefinition[] = [
  {
    id: 'braneyio',
    name: 'Island Braneyio',
    subtitle: 'Golden Palm Cove & Starter Jetty',
    centerX: 0,
    centerZ: 0,
    radius: 52,
    maxHeight: 11.5,
    seed: 1.37,
    biome: 'cove',
    harborAngle: Math.PI * 0.25,
    accentColor: '#0EA5E9',
  },
  {
    id: 'eagerilio',
    name: 'Eagerilio',
    subtitle: 'Twin Volcanic Peaks & Emerald Lagoon',
    centerX: 165,
    centerZ: -115,
    radius: 58,
    maxHeight: 22.0,
    seed: 4.91,
    biome: 'volcanic',
    harborAngle: Math.PI * 0.85,
    accentColor: '#10B981',
  },
  {
    id: 'southhaven',
    name: 'SouthHaven Park',
    subtitle: 'Harbor Lighthouse & Botanical Promenade',
    centerX: -155,
    centerZ: 125,
    radius: 60,
    maxHeight: 13.5,
    seed: 8.23,
    biome: 'park',
    harborAngle: -Math.PI * 0.25,
    accentColor: '#F59E0B',
  },
  {
    id: 'coralis',
    name: 'Coralis Cay',
    subtitle: 'Turquoise Reef Atoll & White Sandbar',
    centerX: 145,
    centerZ: 145,
    radius: 46,
    maxHeight: 7.5,
    seed: 11.64,
    biome: 'atoll',
    harborAngle: -Math.PI * 0.72,
    accentColor: '#06B6D4',
  },
  {
    id: 'suncrest',
    name: 'Suncrest Harbor',
    subtitle: 'Terraced Highlands & Cliffside Overlook',
    centerX: -150,
    centerZ: -130,
    radius: 54,
    maxHeight: 16.5,
    seed: 15.19,
    biome: 'highland',
    harborAngle: Math.PI * 0.3,
    accentColor: '#F97316',
  },
];

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbmNoise(x: number, z: number): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    val += amp * (smoothNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.05;
    amp *= 0.48;
  }
  return val;
}

export function singleIslandHeight(island: IslandDefinition, worldX: number, worldZ: number): number {
  const dx = worldX - island.centerX;
  const dz = worldZ - island.centerZ;
  const dist = Math.hypot(dx, dz);
  const angle = Math.atan2(dz, dx);

  // Organic coastline wobble
  const coastWarp =
    Math.sin(angle * 3 + island.seed) * 0.08 +
    Math.cos(angle * 5 - island.seed * 1.7) * 0.05 +
    fbmNoise(dx * 0.03 + island.seed, dz * 0.03 + island.seed) * 0.12;

  const effectiveRadius = island.radius * (1 + coastWarp);
  if (dist > effectiveRadius * 1.25) {
    return -5.0;
  }

  const norm = dist / effectiveRadius;

  // Base smooth dome falloff below sea level at edge
  let h = 0;
  if (norm < 1.0) {
    const falloff = Math.pow(1 - norm * norm, 1.35);
    h = falloff * island.maxHeight;
  } else {
    const under = (norm - 1.0) / 0.25;
    h = -under * 5.0;
    return h;
  }

  // Harbor cove indentation so ships have a sheltered bay
  const angleDiff = Math.atan2(Math.sin(angle - island.harborAngle), Math.cos(angle - island.harborAngle));
  const harborMask = Math.exp(-(angleDiff * angleDiff) / 0.18) * smoothstep(0.32, 0.92, norm);
  h -= harborMask * (island.maxHeight * 0.55);

  const detail = fbmNoise(dx * 0.055 + island.seed * 3.1, dz * 0.055 - island.seed * 2.4);

  if (island.biome === 'cove') {
    // Gentle flat buildable meadow near center + low rolling ridge
    const ridge = Math.sin(dx * 0.07 + dz * 0.05) * 1.4;
    h += detail * 1.8 + ridge * (1 - norm);
    // Flatten starter plaza near (-6, -4)
    const plazaDist = Math.hypot(dx + 6, dz + 4);
    if (plazaDist < 16) {
      const blend = 1 - smoothstep(6, 16, plazaDist);
      h = h * (1 - blend) + 3.4 * blend;
    }
  } else if (island.biome === 'volcanic') {
    // Twin peaks + caldera dip
    const p1 = Math.exp(-((dx - 11) ** 2 + (dz + 9) ** 2) / 210) * 12.5;
    const p2 = Math.exp(-((dx + 14) ** 2 + (dz - 8) ** 2) / 180) * 9.5;
    const lagoonDip = Math.exp(-((dx - 2) ** 2 + (dz - 10) ** 2) / 110) * 6.5;
    h += p1 + p2 - lagoonDip + detail * 2.4;
  } else if (island.biome === 'park') {
    // SouthHaven Park: flat botanical terrace + lighthouse promontory
    const terrace = Math.min(h, 5.8) * 0.8 + h * 0.2;
    const promontory = Math.exp(-((dx - 22) ** 2 + (dz + 18) ** 2) / 160) * 7.2;
    h = terrace + promontory + detail * 1.3;
  } else if (island.biome === 'atoll') {
    // Coralis Cay: bright sandy ring with shallow turquoise inner lagoon
    const ringPeak = Math.exp(-((norm - 0.58) ** 2) / 0.055) * 5.2;
    const centerDip = Math.exp(-(norm * norm) / 0.14) * 4.8;
    h = ringPeak - centerDip + detail * 1.0 + 0.6;
  } else if (island.biome === 'highland') {
    // Suncrest Harbor: terraced highland steps ideal for cliffside villas
    const stepped = Math.round(h / 2.2) * 2.2;
    h = h * 0.55 + stepped * 0.45 + detail * 1.6;
  }

  return Math.max(-5.0, h);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getGroundHeightAt(worldX: number, worldZ: number): number {
  let maxH = -5.0;
  for (let i = 0; i < ISLANDS.length; i++) {
    const h = singleIslandHeight(ISLANDS[i], worldX, worldZ);
    if (h > maxH) maxH = h;
  }
  return maxH;
}

export function getNearestIsland(worldX: number, worldZ: number): {
  island: IslandDefinition;
  centerDist: number;
  edgeDist: number;
} {
  let bestIsland = ISLANDS[0];
  let bestCenterDist = Infinity;
  let bestEdgeDist = Infinity;

  for (let i = 0; i < ISLANDS.length; i++) {
    const isl = ISLANDS[i];
    const d = Math.hypot(worldX - isl.centerX, worldZ - isl.centerZ);
    const edge = d - isl.radius;
    if (edge < bestEdgeDist) {
      bestEdgeDist = edge;
      bestCenterDist = d;
      bestIsland = isl;
    }
  }

  return {
    island: bestIsland,
    centerDist: bestCenterDist,
    edgeDist: bestEdgeDist,
  };
}

/**
 * Finds a clean, navigable deep-water coordinate near the player for spawning a ship/boat.
 */
export function findNearestWaterSpawn(
  playerX: number,
  playerZ: number,
  facingAngle: number,
  minRadius = 8
): { x: number; z: number; yaw: number } {
  const currentH = getGroundHeightAt(playerX, playerZ);
  const checkDepth = minRadius > 20 ? -2.2 : -1.2;

  // Check if a spot has clean water around it proportional to ship size
  const hasWaterClearance = (cx: number, cz: number): boolean => {
    if (getGroundHeightAt(cx, cz) >= checkDepth) return false;
    if (minRadius <= 14) return true;
    const probe = minRadius * 0.45;
    return (
      getGroundHeightAt(cx + probe, cz) < -1.0 &&
      getGroundHeightAt(cx - probe, cz) < -1.0 &&
      getGroundHeightAt(cx, cz + probe) < -1.0 &&
      getGroundHeightAt(cx, cz - probe) < -1.0
    );
  };

  // If already in deep enough water, spawn ahead of the player
  if (currentH < -1.1) {
    const aheadX = playerX + Math.sin(facingAngle) * Math.max(8, minRadius * 0.75);
    const aheadZ = playerZ + Math.cos(facingAngle) * Math.max(8, minRadius * 0.75);
    if (hasWaterClearance(aheadX, aheadZ)) {
      return { x: aheadX, z: aheadZ, yaw: facingAngle };
    }
  }

  // Search radially outward from player, preferring forward direction first
  const candidates: Array<{ x: number; z: number; score: number; angle: number }> = [];
  for (let r = Math.max(8, minRadius); r <= 210; r += 6) {
    for (let step = 0; step < 24; step++) {
      const ang = facingAngle + (step / 24) * Math.PI * 2;
      const tx = playerX + Math.sin(ang) * r;
      const tz = playerZ + Math.cos(ang) * r;
      if (hasWaterClearance(tx, tz)) {
        const anglePenalty = Math.abs(Math.atan2(Math.sin(ang - facingAngle), Math.cos(ang - facingAngle))) * 4.5;
        candidates.push({
          x: tx,
          z: tz,
          score: r + anglePenalty,
          angle: ang + Math.PI * 0.5, // Broadside profile view when spawned ahead
        });
      }
    }
    if (candidates.length > 0) break;
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => a.score - b.score);
    const best = candidates[0];
    return { x: best.x, z: best.z, yaw: best.angle };
  }

  // Fallback to wide open bay between Island Braneyio and Coralis Cay
  return { x: 92, z: 82, yaw: Math.PI * 0.25 };
}
