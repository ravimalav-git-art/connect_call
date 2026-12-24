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
