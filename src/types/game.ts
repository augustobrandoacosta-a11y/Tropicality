export type ControlMode = 'computer' | 'mobile';

export type SinkingStyle = 'split' | 'port' | 'starboard' | 'bow' | 'stern';

export type UnexpectedEventType = 'tsunami' | 'storm' | 'tornado';

export type VesselId =
  | 'boatania'
  | 'lagoon_runner'
  | 'braneyio_brig'
  | 'suncrest_galleon'
  | 'coralis_cruiser'
  | 'eagerilio_titan'
  | 'naguerolitanic'
  | 'nabigoneuro'
  | 'oceantropolis'
  | 'aurelia_colossus'
  | 'brittanicolio'
  | 'ss_poseidon'
  | 'icon_of_the_seas'
  | 'goodness_ship'
  | 'largero'
  | 'freedom_ship';

export interface VesselSpec {
  id: VesselId;
  name: string;
  lengthLabel: string;
  category: string;
  worldLength: number;
  worldBeam: number;
  maxSpeed: number;
  turnRate: number;
  spawnMinRadius: number;
  boardDistance: number;
  helmHeight: number;
  helmZ: number;
  sinkDurationSec: number;
  maxHull: number;
  hullRegenPerSec?: number;
}

export const VESSEL_CATALOG: VesselSpec[] = [
  {
    id: 'boatania',
    name: 'Boatania',
    lengthLabel: '2m',
    category: 'Pocket Dinghy',
    worldLength: 3.4,
    worldBeam: 1.5,
    maxSpeed: 15,
    turnRate: 2.5,
    spawnMinRadius: 7,
    boardDistance: 6.5,
    helmHeight: 1.55,
    helmZ: -0.25,
    sinkDurationSec: 2.8,
    maxHull: 100,
  },
  {
    id: 'lagoon_runner',
    name: 'Lagoon Runner',
    lengthLabel: '12m',
    category: 'Coastal Sailboat',
    worldLength: 6.8,
    worldBeam: 2.5,
    maxSpeed: 19,
    turnRate: 2.0,
    spawnMinRadius: 10,
    boardDistance: 8.5,
    helmHeight: 2.1,
    helmZ: -1.1,
    sinkDurationSec: 4.2,
    maxHull: 100,
  },
  {
    id: 'braneyio_brig',
    name: 'Braneyio Brigantine',
    lengthLabel: '48m',
    category: 'Twin-Mast Trader',
    worldLength: 12.0,
    worldBeam: 4.1,
    maxSpeed: 23,
    turnRate: 1.45,
    spawnMinRadius: 14,
    boardDistance: 12.0,
    helmHeight: 3.3,
    helmZ: -2.6,
    sinkDurationSec: 6.5,
    maxHull: 100,
  },
  {
    id: 'suncrest_galleon',
    name: 'Suncrest Galleon',
    lengthLabel: '180m',
    category: 'Royal Tall Ship',
    worldLength: 18.5,
    worldBeam: 5.8,
    maxSpeed: 26,
    turnRate: 1.15,
    spawnMinRadius: 18,
    boardDistance: 15.5,
    helmHeight: 4.6,
    helmZ: -4.8,
    sinkDurationSec: 9.5,
    maxHull: 100,
  },
  {
    id: 'coralis_cruiser',
    name: 'Coralis Cruiser',
    lengthLabel: '1.4km',
    category: 'Expedition Liner',
    worldLength: 27.0,
    worldBeam: 7.4,
    maxSpeed: 30,
    turnRate: 0.9,
    spawnMinRadius: 24,
    boardDistance: 21.0,
    helmHeight: 6.6,
    helmZ: 3.8,
    sinkDurationSec: 13.5,
    maxHull: 110,
  },
  {
    id: 'eagerilio_titan',
    name: 'Eagerilio Titan',
    lengthLabel: '8.5km',
    category: 'Mega Sovereign',
    worldLength: 39.0,
    worldBeam: 10.2,
    maxSpeed: 34,
    turnRate: 0.72,
    spawnMinRadius: 32,
    boardDistance: 28.0,
    helmHeight: 9.8,
    helmZ: 7.0,
    sinkDurationSec: 18.5,
    maxHull: 120,
  },
  {
    id: 'naguerolitanic',
    name: 'Naguerolitanic',
    lengthLabel: '37km',
    category: 'Flagship Leviathan',
    worldLength: 54.0,
    worldBeam: 13.4,
    maxSpeed: 38,
    turnRate: 0.58,
    spawnMinRadius: 42,
    boardDistance: 38.0,
    helmHeight: 13.6,
    helmZ: 10.5,
    sinkDurationSec: 24.0,
    maxHull: 140,
  },
  {
    id: 'nabigoneuro',
    name: 'Nabigoneuro',
    lengthLabel: '64km',
    category: 'Oceanic Megalith Liner',
    worldLength: 68.0,
    worldBeam: 16.2,
    maxSpeed: 41,
    turnRate: 0.5,
    spawnMinRadius: 50,
    boardDistance: 46.0,
    helmHeight: 16.5,
    helmZ: 14.0,
    sinkDurationSec: 29.0,
    maxHull: 150,
  },
  {
    id: 'oceantropolis',
    name: 'Oceantropolis',
    lengthLabel: '110km',
    category: 'Floating Archipelago Sovereign',
    worldLength: 82.0,
    worldBeam: 19.2,
    maxSpeed: 44,
    turnRate: 0.44,
    spawnMinRadius: 58,
    boardDistance: 54.0,
    helmHeight: 19.8,
    helmZ: 17.5,
    sinkDurationSec: 34.0,
    maxHull: 160,
  },
  {
    id: 'aurelia_colossus',
    name: 'Aurelia Colossus',
    lengthLabel: '195km',
    category: 'Trans-Oceanic Citadel',
    worldLength: 96.0,
    worldBeam: 22.4,
    maxSpeed: 47,
    turnRate: 0.39,
    spawnMinRadius: 68,
    boardDistance: 62.0,
    helmHeight: 23.0,
    helmZ: 21.0,
    sinkDurationSec: 40.0,
    maxHull: 175,
  },
  {
    id: 'brittanicolio',
    name: 'Brittanicolio',
    lengthLabel: '320km',
    category: 'Titan-Class Dreadliner',
    worldLength: 112.0,
    worldBeam: 25.8,
    maxSpeed: 50,
    turnRate: 0.34,
    spawnMinRadius: 76,
    boardDistance: 72.0,
    helmHeight: 26.8,
    helmZ: 24.5,
    sinkDurationSec: 46.0,
    maxHull: 190,
  },
  {
    id: 'ss_poseidon',
    name: 'SS Poseidon',
    lengthLabel: '410km',
    category: 'Grand Classic Ocean Liner',
    worldLength: 122.0,
    worldBeam: 27.6,
    maxSpeed: 52,
    turnRate: 0.32,
    spawnMinRadius: 84,
    boardDistance: 78.0,
    helmHeight: 29.2,
    helmZ: 26.5,
    sinkDurationSec: 52.0,
    maxHull: 210,
  },
  {
    id: 'icon_of_the_seas',
    name: 'Icon of the Seas',
    lengthLabel: '520km',
    category: 'AquaDome Mega Cruise Ship',
    worldLength: 134.0,
    worldBeam: 31.0,
    maxSpeed: 54,
    turnRate: 0.3,
    spawnMinRadius: 92,
    boardDistance: 84.0,
    helmHeight: 32.0,
    helmZ: 29.0,
    sinkDurationSec: 58.0,
    maxHull: 250,
  },
  {
    id: 'goodness_ship',
    name: 'Goodness Ship',
    lengthLabel: '680km',
    category: 'Emerald Sanctuary Cruiser',
    worldLength: 146.0,
    worldBeam: 33.8,
    maxSpeed: 56,
    turnRate: 0.28,
    spawnMinRadius: 100,
    boardDistance: 92.0,
    helmHeight: 34.8,
    helmZ: 31.5,
    sinkDurationSec: 65.0,
    maxHull: 340,
    hullRegenPerSec: 1.5,
  },
  {
    id: 'largero',
    name: 'Largero',
    lengthLabel: '840km',
    category: 'Ultra-Wide Sea Leviathan',
    worldLength: 160.0,
    worldBeam: 38.4,
    maxSpeed: 58,
    turnRate: 0.26,
    spawnMinRadius: 112,
    boardDistance: 102.0,
    helmHeight: 37.5,
    helmZ: 34.0,
    sinkDurationSec: 74.0,
    maxHull: 450,
  },
  {
    id: 'freedom_ship',
    name: 'THE FREEDOM SHIP',
    lengthLabel: '1,200km',
    category: 'Greatest & Healthiest Floating City',
    worldLength: 184.0,
    worldBeam: 44.5,
    maxSpeed: 64,
    turnRate: 0.24,
    spawnMinRadius: 126,
    boardDistance: 118.0,
    helmHeight: 42.5,
    helmZ: 39.0,
    sinkDurationSec: 90.0,
    maxHull: 1000,
    hullRegenPerSec: 6.0,
  },
];

export type BuildPieceType = 'planks' | 'wall' | 'window' | 'door' | 'roof' | 'pillar';

export interface IslandDefinition {
  id: string;
  name: string;
  subtitle: string;
  centerX: number;
  centerZ: number;
  radius: number;
  maxHeight: number;
  seed: number;
  biome: 'cove' | 'volcanic' | 'park' | 'atoll' | 'highland';
  harborAngle: number;
  accentColor: string;
}

export interface IslandDistanceInfo {
  island: IslandDefinition;
  distance: number;
  bearingDeg: number;
  discovered: boolean;
}

export interface PlacedBuildPiece {
  id: string;
  type: BuildPieceType;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  level: number;
}

export interface PendingSinkingChoice {
  vesselInstanceId: string;
  vesselName: string;
  vesselLength: string;
  causeLabel: string;
}

export interface ActiveEventBanner {
  type: UnexpectedEventType;
  title: string;
  subtitle: string;
  secondsLeft: number;
}

export interface GameHudState {
  currentLocationName: string;
  currentIslandId: string | null;
  discoveredIslandIds: string[];
  isSailing: boolean;
  activeVesselId: VesselId | null;
  activeVesselName: string | null;
  activeVesselLength: string | null;
  nearbyVesselName: string | null;
  nearbyVesselLength: string | null;
  isBuildMode: boolean;
  selectedBuildPiece: BuildPieceType;
  buildRotationDeg: number;
  canRemoveTarget: boolean;
  builtCount: number;
  shipCount: number;
  headingDeg: number;
  speedKnots: number;
  hullPercent: number;
  playerX: number;
  playerZ: number;
  soundEnabled: boolean;
  islandDistances: IslandDistanceInfo[];
  toastMessage: string | null;
  discoveryBanner: { name: string; subtitle: string } | null;
  pendingSinkingChoice: PendingSinkingChoice | null;
  activeEvent: ActiveEventBanner | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  activeVesselInstanceId: string | null;
  isSailing: boolean;
}

export interface NetworkVesselState {
  instanceId: string;
  specId: VesselId;
  ownerId: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  hull: number;
  sinking: boolean;
  sinkingStyle: SinkingStyle | null;
  awaitingSinkChoice: boolean;
  sinkCause: string;
}

export interface MultiplayerSessionState {
  connected: boolean;
  connecting: boolean;
  serverCode: string | null;
  localPlayerId: string | null;
  localPlayerName: string;
  players: RemotePlayerState[];
  error: string | null;
}
