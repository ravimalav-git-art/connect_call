import {
  type BikeState,
  createBikeRace,
  createMultiBikeRace,
  steerBike,
  steerMultiBike,
  stepBikeRace,
  stepMultiBikeRace,
  SUPERBIKES,
  triggerBikeNitro,
} from '../src/games/bikeRace';
import {
  CAR_MODELS,
  type CarRaceState,
  createCarRace,
  PLAYER_Y,
  RACE_LANES,
  type RaceItem,
  START_LIVES,
  steerCar,
  stepCarRace,
} from '../src/games/carRace';
import { createSnakeGame, type SnakeState, stepSnake } from '../src/games/snake';

describe('snake', () => {
  const base: SnakeState = {
    snake: [
      { x: 5, y: 5 },
      { x: 4, y: 5 },
      { x: 3, y: 5 },
    ],
    direction: 'right',
    food: { x: 0, y: 0 },
    score: 0,
    over: false,
  };

  it('moves, and ignores a turn straight back', () => {
    expect(stepSnake(base, 'left').snake[0]).toEqual({ x: 6, y: 5 });
    expect(stepSnake(base, 'up').snake[0]).toEqual({ x: 5, y: 4 });
    expect(stepSnake(base).snake).toHaveLength(3);
  });

  it('grows and scores on food, which never lands on the snake', () => {
    const next = stepSnake({ ...base, food: { x: 6, y: 5 } }, 'right', () => 0.4);
    expect(next.snake).toHaveLength(4);
    expect(next.score).toBe(10);
    expect(next.snake).not.toContainEqual(next.food);
  });

  it('ends at a wall and on itself, but may follow its own tail', () => {
    let s = createSnakeGame();
    for (let i = 0; i < 20; i += 1) {
      s = stepSnake(s, 'right');
    }
    expect(s.over).toBe(true);

    const square = [
      { x: 5, y: 5 },
      { x: 5, y: 6 },
      { x: 4, y: 6 },
      { x: 4, y: 5 },
    ];
    expect(stepSnake({ ...base, snake: square, direction: 'up' }, 'left').over).toBe(false);
    const longer = [...square, { x: 3, y: 5 }];
    expect(stepSnake({ ...base, snake: longer, direction: 'up' }, 'left').over).toBe(true);
  });
});

describe('bike race', () => {
  const withItem = (kind: 'car' | 'coin'): BikeState => ({
    ...createBikeRace(),
    items: [{ id: 1, kind, lane: 1, y: 0.8, color: 0 }],
  });

  it('crashes into a car only in the same lane', () => {
    expect(stepBikeRace(withItem('car'), 0.016).over).toBe(true);
    expect(stepBikeRace(steerBike(withItem('car'), 1), 0.016).over).toBe(false);
  });

  it('collects a coin once', () => {
    const next = stepBikeRace(withItem('coin'), 0.016);
    expect(next.coins).toBe(1);
    expect(next.items).toHaveLength(0);
  });

  it('stays on the road', () => {
    const left = steerBike(steerBike(steerBike(createBikeRace(), -1), -1), -1);
    expect(left.lane).toBe(0);
  });

  it.each([1, 2, 3, 4, 5])('can always be survived (traffic %i)', seed => {
    let rand = seed;
    const random = () => {
      rand = (rand * 16807) % 2147483647;
      return rand / 2147483647;
    };
    let s = createBikeRace();
    for (let i = 0; i < 60 * 90; i += 1) {
      const next = s.items.filter(c => c.kind === 'car' && c.y < 0.95).sort((a, b) => b.y - a.y);
      const blocked = next.filter(c => c.y === next[0].y).map(c => c.lane);
      const free = [0, 1, 2].filter(l => !blocked.includes(l));
      const target = free.sort((a, b) => Math.abs(a - s.lane) - Math.abs(b - s.lane))[0];
      // A human-like reaction: at most one lane change every 0.15 s
      const canSteer = i % 9 === 0 && (!next[0] || next[0].y > 0.1);
      if (canSteer && target !== s.lane) {
        s = steerBike(s, target > s.lane ? 1 : -1);
      }
      s = stepBikeRace(s, 1 / 60, random);
    }
    expect(s.over).toBe(false);
  });
});

describe('car race', () => {
  const withItem = (kind: RaceItem['kind']): CarRaceState => ({
    ...createCarRace(),
    items: [{ id: 1, kind, lane: 1, y: PLAYER_Y, model: 0 }],
  });

  it('has unique cars', () => {
    expect(new Set(CAR_MODELS.map(car => car.id)).size).toBe(CAR_MODELS.length);
  });

  it('loses one life per crash and ends with the last one', () => {
    const hit = stepCarRace(withItem('car'), 0.016);
    expect(hit.lives).toBe(START_LIVES - 1);
    expect(hit.over).toBe(false);
    expect(stepCarRace(hit, 0.016).lives).toBe(START_LIVES - 1);
    expect(stepCarRace({ ...withItem('car'), lives: 1 }, 0.016).over).toBe(true);
  });

  it('collects coins, and nitro protects from crashes', () => {
    expect(stepCarRace(withItem('coin'), 0.016).coins).toBe(1);
    const boosted = stepCarRace(withItem('nitro'), 0.016);
    expect(boosted.nitro).toBeGreaterThan(0);
    const crash = stepCarRace({ ...boosted, items: withItem('car').items }, 0.016);
    expect(crash.lives).toBe(START_LIVES);
  });

  it('stays on the road', () => {
    let s = createCarRace();
    for (let i = 0; i < 10; i += 1) {
      s = steerCar(s, 1);
    }
    expect(s.lane).toBe(RACE_LANES - 1);
  });

  it.each([1, 2, 3, 4, 5])('can always be survived (traffic %i)', seed => {
    let rand = seed;
    const random = () => {
      rand = (rand * 16807) % 2147483647;
      return rand / 2147483647;
    };
    let s = createCarRace();
    // The open lane of every row still ahead, or beside the player
    let rows: { lane: number; lastId: number }[] = [];
    for (let i = 0; i < 60 * 120; i += 1) {
      const before = s;
      s = stepCarRace(s, 1 / 60, random);
      if (s.nextId !== before.nextId) {
        rows.push({ lane: s.openLane, lastId: s.nextId - 1 });
      }
      const ahead = s.items.filter(c => c.kind === 'car' && c.y < PLAYER_Y + 0.15);
      rows = rows.filter(row => ahead.some(c => c.id <= row.lastId));
      // At most one lane change every 0.15 s
      if (i % 9 === 0 && rows[0] && rows[0].lane !== s.lane) {
        s = steerCar(s, rows[0].lane > s.lane ? 1 : -1);
      }
    }
    expect(s.lives).toBe(START_LIVES);
    expect(s.overtakes).toBeGreaterThan(100);
  });
});

describe('multi-bike superbike championship', () => {
  it('creates 6 unique superbikes with 5 live rivals on the 4-lane track', () => {
    expect(new Set(SUPERBIKES.map(b => b.id)).size).toBe(6);
    const race = createMultiBikeRace('ducati');
    expect(race.rivals).toHaveLength(5);
    expect(race.lives).toBe(3);
    expect(race.nitroCharges).toBe(2);
  });

  it('steers smoothly, triggers nitro shield, and overtakes rivals', () => {
    let s = createMultiBikeRace('ninja');
    s = steerMultiBike(s, 1);
    expect(s.targetLane).toBe(2);
    s = triggerBikeNitro(s);
    expect(s.nitroCharges).toBe(1);
    expect(s.nitroLeft).toBeGreaterThan(0);

    for (let i = 0; i < 60; i += 1) {
      s = stepMultiBikeRace(s, 1 / 60, () => 0.9);
    }
    expect(s.speedKmh).toBeGreaterThan(300);

    for (let i = 0; i < 60 * 5; i += 1) {
      s = stepMultiBikeRace(s, 1 / 60, () => 0.9);
    }
    expect(s.distance).toBeGreaterThan(4);
    expect(s.overtakes).toBeGreaterThan(0);
  });
});
