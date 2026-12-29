export const BIKE_LANES = 3;

/** Vertical positions are fractions of the road height: 0 = top, 1 = bottom. */
export const BIKE_Y = 0.8;
export const BIKE_HEIGHT = 0.12;
export const CAR_HEIGHT = 0.13;
export const COIN_HEIGHT = 0.05;

// Leaves about 0.4 s to cross the whole road even at top speed
const ROW_GAP = 0.8;
const COIN_POINTS = 25;

export interface RoadItem {
  id: number;
  kind: 'car' | 'coin';
  lane: number;
  /** Centre of the item. */
  y: number;
  color: number;
}

export interface BikeState {
  lane: number;
  items: RoadItem[];
  /** Road heights travelled; also drives the moving lane markings. */
  distance: number;
  coins: number;
  sinceRow: number;
  nextId: number;
  over: boolean;
}

export function createBikeRace(): BikeState {
  return { lane: 1, items: [], distance: 0, coins: 0, sinceRow: 0, nextId: 1, over: false };
}

/** Road heights per second. */
export function bikeSpeed(distance: number): number {
  return Math.min(1.3, 0.6 + distance * 0.012);
}

export function bikeScore(state: BikeState): number {
  return Math.floor(state.distance * 10) + state.coins * COIN_POINTS;
}

export function steerBike(state: BikeState, delta: -1 | 1): BikeState {
  if (state.over) {
    return state;
  }
  return { ...state, lane: Math.max(0, Math.min(BIKE_LANES - 1, state.lane + delta)) };
}

function createRow(firstId: number, y: number, random: () => number): RoadItem[] {
  const lanes = [0, 1, 2];
  for (let i = lanes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
  }
  // Never more than two cars, so one lane is always free
  const cars = random() < 0.4 ? 2 : 1;
  const row: RoadItem[] = lanes.slice(0, cars).map((lane, i) => ({
    id: firstId + i,
    kind: 'car',
    lane,
    y,
    color: Math.floor(random() * 4),
  }));
  if (random() < 0.6) {
    row.push({ id: firstId + cars, kind: 'coin', lane: lanes[cars], y, color: 0 });
  }
  return row;
}

export function stepBikeRace(
  state: BikeState,
  seconds: number,
  random: () => number = Math.random,
): BikeState {
  if (state.over) {
    return state;
  }
  // A long frame must not let a car jump over the bike
  const move = bikeSpeed(state.distance) * Math.min(seconds, 0.05);

  let { coins, nextId } = state;
  let over = false;
  const items: RoadItem[] = [];
  for (const old of state.items) {
    const item = { ...old, y: old.y + move };
    const height = item.kind === 'car' ? CAR_HEIGHT : COIN_HEIGHT;
    const touches =
      item.lane === state.lane && Math.abs(item.y - BIKE_Y) < (height + BIKE_HEIGHT) / 2 - 0.01;
    if (touches && item.kind === 'coin') {
      coins += 1;
      continue;
    }
    if (touches) {
      over = true;
    }
    if (item.y < 1 + height) {
      items.push(item);
    }
  }

  let sinceRow = state.sinceRow + move;
  if (sinceRow >= ROW_GAP) {
    sinceRow -= ROW_GAP;
    const row = createRow(nextId, -CAR_HEIGHT, random);
    nextId += row.length;
    items.push(...row);
  }

  return { ...state, items, coins, nextId, sinceRow, over, distance: state.distance + move };
}

/* ---------- Multi-Bike Superbike Championship Engine ---------- */

export const MULTI_BIKE_LANES = 4;
export const MULTI_BIKE_Y = 0.79;
export const MULTI_BIKE_HEIGHT = 0.145;
export const MULTI_CAR_HEIGHT = 0.14;
export const MULTI_PICKUP_HEIGHT = 0.055;
export const MULTI_START_LIVES = 3;

export interface SuperbikeModel {
  id: string;
  name: string;
  body: string;
  trim: string;
  helmet: string;
  topKmh: number;
}

export const SUPERBIKES: SuperbikeModel[] = [
  {
    id: 'ninja',
    name: 'Ninja ZX-10R',
    body: '#10B981',
    trim: '#A7F3D0',
    helmet: '#00E5A3',
    topKmh: 312,
  },
  {
    id: 'ducati',
    name: 'Panigale V4R',
    body: '#EF4444',
    trim: '#FCA5A5',
    helmet: '#FFFFFF',
    topKmh: 325,
  },
  {
    id: 'r1m',
    name: 'Yamaha R1M',
    body: '#3B82F6',
    trim: '#93C5FD',
    helmet: '#38BDF8',
    topKmh: 308,
  },
  {
    id: 'busa',
    name: 'Hayabusa',
    body: '#F59E0B',
    trim: '#FDE68A',
    helmet: '#1E293B',
    topKmh: 332,
  },
  {
    id: 'bmw',
    name: 'BMW S1000RR',
    body: '#E2E8F0',
    trim: '#2563EB',
    helmet: '#EF4444',
    topKmh: 318,
  },
  {
    id: 'ktm',
    name: 'RC 8C Track',
    body: '#F97316',
    trim: '#FFEDD5',
    helmet: '#111827',
    topKmh: 304,
  },
];

export interface MultiRoadItem {
  id: number;
  kind: 'car' | 'coin' | 'nitro';
  lane: number;
  y: number;
  color: number;
}

export interface RivalBike {
  id: number;
  modelIdx: number;
  lane: number;
  targetLane: number;
  /** Vertical position on screen (negative = far ahead, 0..1 = visible track). */
  y: number;
  /** Relative race progress offset vs player (positive = ahead of player). */
  gap: number;
  pace: number;
}

export interface MultiBikeState {
  bikeId: string;
  lane: number;
  targetLane: number;
  lean: number;
  items: MultiRoadItem[];
  rivals: RivalBike[];
  distance: number;
  coins: number;
  overtakes: number;
  lives: number;
  nitroCharges: number;
  nitroLeft: number;
  safeLeft: number;
  speedKmh: number;
  rank: number;
  sinceRow: number;
  nextId: number;
  over: boolean;
}

export function createMultiBikeRace(bikeId = SUPERBIKES[0].id): MultiBikeState {
  const playerIdx = Math.max(0, SUPERBIKES.findIndex(b => b.id === bikeId));
  const rivalPool = SUPERBIKES.map((_, idx) => idx).filter(i => i !== playerIdx);

  const rivals: RivalBike[] = rivalPool.map((modelIdx, i) => ({
    id: i + 1,
    modelIdx,
    lane: i % MULTI_BIKE_LANES,
    targetLane: i % MULTI_BIKE_LANES,
    y: 0.14 + i * 0.13,
    gap: 0.15 + i * 0.55,
    pace: 0.86 + (i % 4) * 0.045,
  }));

  return {
    bikeId,
    lane: 1,
    targetLane: 1,
    lean: 0,
    items: [],
    rivals,
    distance: 0,
    coins: 0,
    overtakes: 0,
    lives: MULTI_START_LIVES,
    nitroCharges: 2,
    nitroLeft: 0,
    safeLeft: 0,
    speedKmh: 180,
    rank: 6,
    sinceRow: 0,
    nextId: 20,
    over: false,
  };
}

export function multiBikeScore(state: MultiBikeState): number {
  return (
    Math.floor(state.distance * 14) +
    state.coins * COIN_POINTS +
    state.overtakes * 30
  );
}

export function steerMultiBike(state: MultiBikeState, delta: -1 | 1): MultiBikeState {
  if (state.over) {
    return state;
  }
  const nextLane = Math.max(0, Math.min(MULTI_BIKE_LANES - 1, state.targetLane + delta));
  return {
    ...state,
    targetLane: nextLane,
    lean: nextLane === state.targetLane ? state.lean : delta,
  };
}

export function triggerBikeNitro(state: MultiBikeState): MultiBikeState {
  if (state.over || state.nitroLeft > 0 || state.nitroCharges <= 0) {
    return state;
  }
  return {
    ...state,
    nitroCharges: state.nitroCharges - 1,
    nitroLeft: 3.0,
    safeLeft: Math.max(state.safeLeft, 3.0),
  };
}

function createMultiRow(
  firstId: number,
  y: number,
  random: () => number,
): MultiRoadItem[] {
  const lanes = [0, 1, 2, 3];
  for (let i = lanes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
  }
  // Leave at least 2 open lanes so weaving feels fast and fair
  const cars = random() < 0.45 ? 2 : 1;
  const row: MultiRoadItem[] = lanes.slice(0, cars).map((lane, i) => ({
    id: firstId + i,
    kind: 'car',
    lane,
    y,
    color: Math.floor(random() * 6),
  }));
  const roll = random();
  if (roll < 0.18) {
    row.push({ id: firstId + cars, kind: 'nitro', lane: lanes[cars], y, color: 0 });
  } else if (roll < 0.72) {
    row.push({ id: firstId + cars, kind: 'coin', lane: lanes[cars], y, color: 0 });
  }
  return row;
}

export function stepMultiBikeRace(
  state: MultiBikeState,
  seconds: number,
  random: () => number = Math.random,
): MultiBikeState {
  if (state.over) {
    return state;
  }
  const dt = Math.min(seconds, 0.05);
  const model = SUPERBIKES.find(b => b.id === state.bikeId) || SUPERBIKES[0];
  const nitroLeft = Math.max(0, state.nitroLeft - dt);
  const safeLeft = Math.max(0, state.safeLeft - dt);

  const baseRate = Math.min(1.45, 0.68 + state.distance * 0.01);
  const playerRate = nitroLeft > 0 ? baseRate * 1.48 : baseRate;
  const move = playerRate * dt;

  // Smooth lateral glide & corner lean decay
  const laneDiff = state.targetLane - state.lane;
  const maxStep = 11 * dt;
  const lane =
    Math.abs(laneDiff) <= maxStep
      ? state.targetLane
      : state.lane + Math.sign(laneDiff) * maxStep;
  const lean =
    Math.abs(laneDiff) > 0.06
      ? Math.sign(laneDiff)
      : state.lean * Math.max(0, 1 - dt * 10);

  let { coins, overtakes, lives, nitroCharges, nextId } = state;
  let newSafe = safeLeft;
  let over = false;

  const items: MultiRoadItem[] = [];
  for (const old of state.items) {
    const item = { ...old, y: old.y + move };
    const height = item.kind === 'car' ? MULTI_CAR_HEIGHT : MULTI_PICKUP_HEIGHT;
    const touchesLane = Math.abs(item.lane - lane) < 0.56;
    const touchesY = Math.abs(item.y - MULTI_BIKE_Y) < (height + MULTI_BIKE_HEIGHT) / 2 - 0.02;

    if (touchesLane && touchesY) {
      if (item.kind === 'coin') {
        coins += 1;
        continue;
      }
      if (item.kind === 'nitro') {
        nitroCharges = Math.min(4, nitroCharges + 1);
        continue;
      }
      if (newSafe <= 0) {
        lives -= 1;
        if (lives <= 0) {
          lives = 0;
          over = true;
        } else {
          newSafe = 1.6;
        }
      }
    }
    if (item.y < 1 + height) {
      items.push(item);
    }
  }

  let sinceRow = state.sinceRow + move;
  if (sinceRow >= 0.66) {
    sinceRow -= 0.66;
    const row = createMultiRow(nextId, -MULTI_CAR_HEIGHT, random);
    nextId += row.length;
    items.push(...row);
  }

  // Update 5 rival racers weaving in traffic and racing past/behind the player
  const rivals: RivalBike[] = state.rivals.map(r => {
    const prevGap = r.gap;
    const nextGap = prevGap - (playerRate - r.pace * 0.88) * dt;
    let wrappedGap = nextGap;
    if (nextGap < -0.55) {
      overtakes += 1;
      wrappedGap = 1.15 + random() * 0.9;
    } else if (nextGap > 2.3) {
      wrappedGap = -0.35;
    }

    let nextTarget = r.targetLane;
    if (random() < 0.03) {
      const shift = random() < 0.5 ? -1 : 1;
      nextTarget = Math.max(0, Math.min(MULTI_BIKE_LANES - 1, r.targetLane + shift));
    }
    const rDiff = nextTarget - r.lane;
    const rStep = 4.5 * dt;
    const rLane =
      Math.abs(rDiff) <= rStep ? nextTarget : r.lane + Math.sign(rDiff) * rStep;

    const screenY = MULTI_BIKE_Y - wrappedGap * 0.55;
    return {
      ...r,
      lane: rLane,
      targetLane: nextTarget,
      gap: wrappedGap,
      y: screenY,
    };
  });

  const aheadCount = rivals.filter(r => r.gap > 0).length;
  const rank = Math.min(6, Math.max(1, aheadCount + 1));
  const rawSpeed = Math.round(
    (nitroLeft > 0 ? model.topKmh * 1.07 : Math.min(model.topKmh, 175 + state.distance * 4.5)) -
      Math.abs(laneDiff) * 14,
  );

  return {
    ...state,
    lane,
    lean,
    items,
    rivals,
    distance: state.distance + move,
    coins,
    overtakes,
    lives,
    nitroCharges,
    nitroLeft,
    safeLeft: newSafe,
    speedKmh: rawSpeed,
    rank,
    sinceRow,
    nextId,
    over,
  };
}
