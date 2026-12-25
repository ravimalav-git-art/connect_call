export const RACE_LANES = 4;
export const START_LIVES = 3;

/** Vertical positions are fractions of the road height: 0 = top, 1 = bottom. */
export const PLAYER_Y = 0.82;
export const RACE_CAR_HEIGHT = 0.16;
export const PICKUP_HEIGHT = 0.055;

const ROW_GAP = 0.62;
/** Cars of one row are not perfectly side by side. */
const ROW_JITTER = 0.06;
const LANES_PER_SECOND = 10;
const NITRO_SECONDS = 3;
const NITRO_SPEED = 1.7;
/** After a crash or nitro, cars do no harm for this long. */
const SAFE_SECONDS = 1.5;
const COIN_POINTS = 25;
const OVERTAKE_POINTS = 5;

export type CarShape = 'sedan' | 'sport' | 'suv' | 'pickup' | 'van' | 'formula';

export interface CarModel {
  id: string;
  name: string;
  shape: CarShape;
  body: string;
  accent: string;
  extra?: 'taxi' | 'police' | 'stripes';
}

/** Every car can be driven, and all of them appear in the traffic. */
export const CAR_MODELS: CarModel[] = [
  {
    id: 'blaze',
    name: 'Blaze',
    shape: 'sport',
    body: '#EF4444',
    accent: '#FFFFFF',
    extra: 'stripes',
  },
  {
    id: 'comet',
    name: 'Comet',
    shape: 'formula',
    body: '#2563EB',
    accent: '#FBBF24',
  },
  {
    id: 'taxi',
    name: 'City Taxi',
    shape: 'sedan',
    body: '#FACC15',
    accent: '#111827',
    extra: 'taxi',
  },
  {
    id: 'patrol',
    name: 'Patrol',
    shape: 'sedan',
    body: '#F1F5F9',
    accent: '#1E3A8A',
    extra: 'police',
  },
  {
    id: 'viper',
    name: 'Viper',
    shape: 'sport',
    body: '#22C55E',
    accent: '#052E16',
    extra: 'stripes',
  },
  {
    id: 'ranger',
    name: 'Ranger',
    shape: 'suv',
    body: '#F97316',
    accent: '#7C2D12',
  },
  {
    id: 'phantom',
    name: 'Phantom',
    shape: 'sport',
    body: '#8B5CF6',
    accent: '#DDD6FE',
  },
  {
    id: 'hauler',
    name: 'Hauler',
    shape: 'pickup',
    body: '#0EA5E9',
    accent: '#0C4A6E',
  },
  {
    id: 'scarlet',
    name: 'Scarlet F1',
    shape: 'formula',
    body: '#DC2626',
    accent: '#F8FAFC',
  },
  {
    id: 'cargo',
    name: 'Cargo Van',
    shape: 'van',
    body: '#E2E8F0',
    accent: '#64748B',
  },
  {
    id: 'pearl',
    name: 'Pearl',
    shape: 'sedan',
    body: '#F472B6',
    accent: '#831843',
  },
  {
    id: 'titan',
    name: 'Titan',
    shape: 'suv',
    body: '#14B8A6',
    accent: '#134E4A',
  },
];

export interface RaceItem {
  id: number;
  kind: 'car' | 'coin' | 'nitro';
  lane: number;
  /** Centre of the item. */
  y: number;
  /** Index in CAR_MODELS. */
  model: number;
}

export interface CarRaceState {
  /** Lane being steered to; `x` is where the car is now, in lanes. */
  lane: number;
  x: number;
  items: RaceItem[];
  /** Road heights travelled; also drives the moving lane markings. */
  distance: number;
  coins: number;
  overtakes: number;
  lives: number;
  /** Seconds left. */
  nitro: number;
  safe: number;
  sinceRow: number;
  /** Lane left open in the last row. */
  openLane: number;
  nextId: number;
  over: boolean;
}

export function createCarRace(): CarRaceState {
  return {
    lane: 1,
    x: 1,
    items: [],
    distance: 0,
    coins: 0,
    overtakes: 0,
    lives: START_LIVES,
    nitro: 0,
    safe: 0,
    sinceRow: 0,
    openLane: 1,
    nextId: 1,
    over: false,
  };
}

/** Road heights per second, without nitro. */
export function carRaceSpeed(distance: number): number {
  return Math.min(1.1, 0.5 + distance * 0.008);
}

export function carRaceScore(state: CarRaceState): number {
  return (
    Math.floor(state.distance * 10) + state.coins * COIN_POINTS + state.overtakes * OVERTAKE_POINTS
  );
}

export function steerCar(state: CarRaceState, delta: -1 | 1): CarRaceState {
  if (state.over) {
    return state;
  }
  return {
    ...state,
    lane: Math.max(0, Math.min(RACE_LANES - 1, state.lane + delta)),
  };
}

function createRow(state: CarRaceState, random: () => number) {
  // The open lane moves by one at most, so heavy traffic can always be passed
  const shift = Math.floor(random() * 3) - 1;
  const openLane = Math.max(0, Math.min(RACE_LANES - 1, state.openLane + shift));
  const lanes = Array.from({ length: RACE_LANES }, (_, lane) => lane).filter(l => l !== openLane);
  const density = Math.min(0.8, 0.45 + state.distance * 0.006);
  const always = lanes[Math.floor(random() * lanes.length)];

  const row: RaceItem[] = [];
  const add = (kind: RaceItem['kind'], lane: number) =>
    row.push({
      id: state.nextId + row.length,
      kind,
      lane,
      y: -RACE_CAR_HEIGHT - random() * ROW_JITTER,
      model: Math.floor(random() * CAR_MODELS.length),
    });

  lanes.filter(lane => lane === always || random() < density).forEach(lane => add('car', lane));
  const bonus = random();
  if (bonus < 0.07) {
    add('nitro', openLane);
  } else if (bonus < 0.55) {
    add('coin', openLane);
  }
  return { row, openLane };
}

export function stepCarRace(
  state: CarRaceState,
  seconds: number,
  random: () => number = Math.random,
): CarRaceState {
  if (state.over) {
    return state;
  }
  // A long frame must not let cars jump over each other
  const dt = Math.min(seconds, 0.05);
  const move = carRaceSpeed(state.distance) * (state.nitro > 0 ? NITRO_SPEED : 1) * dt;
  const slide = LANES_PER_SECOND * dt;
  const x = state.x + Math.max(-slide, Math.min(slide, state.lane - state.x));

  let { coins, overtakes, lives } = state;
  let nitro = Math.max(0, state.nitro - dt);
  let safe = Math.max(0, state.safe - dt);
  const items: RaceItem[] = [];
  for (const old of state.items) {
    const item = { ...old, y: old.y + move };
    const height = item.kind === 'car' ? RACE_CAR_HEIGHT : PICKUP_HEIGHT;
    const touches =
      Math.abs(item.lane - x) < 0.55 &&
      Math.abs(item.y - PLAYER_Y) < (height + RACE_CAR_HEIGHT) / 2 - 0.02;

    if (touches && item.kind === 'coin') {
      coins += 1;
      continue;
    }
    if (touches && item.kind === 'nitro') {
      nitro = NITRO_SECONDS;
      safe = NITRO_SECONDS + SAFE_SECONDS;
      continue;
    }
    if (touches && item.kind === 'car' && safe === 0) {
      lives -= 1;
      safe = SAFE_SECONDS;
    }
    const passedAt = PLAYER_Y + RACE_CAR_HEIGHT / 2;
    if (item.kind === 'car' && old.y < passedAt && item.y >= passedAt) {
      overtakes += 1;
    }
    if (item.y < 1 + height) {
      items.push(item);
    }
  }

  let { openLane, nextId } = state;
  let sinceRow = state.sinceRow + move;
  if (sinceRow >= ROW_GAP) {
    sinceRow -= ROW_GAP;
    const created = createRow(state, random);
    openLane = created.openLane;
    nextId += created.row.length;
    items.push(...created.row);
  }

  return {
    ...state,
    x,
    items,
    coins,
    overtakes,
    lives,
    nitro,
    safe,
    sinceRow,
    openLane,
    nextId,
    distance: state.distance + move,
    over: lives <= 0,
  };
}
