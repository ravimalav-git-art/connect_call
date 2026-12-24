export const SNAKE_COLS = 15;
export const SNAKE_ROWS = 20;

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface Cell {
  x: number;
  y: number;
}

export interface SnakeState {
  /** Head first. */
  snake: Cell[];
  direction: Direction;
  food: Cell | null;
  score: number;
  over: boolean;
}

const VECTORS: Record<Direction, Cell> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;

export function isOpposite(a: Direction, b: Direction): boolean {
  return VECTORS[a].x + VECTORS[b].x === 0 && VECTORS[a].y + VECTORS[b].y === 0;
}

function placeFood(snake: Cell[], random: () => number): Cell | null {
  const free: Cell[] = [];
  for (let y = 0; y < SNAKE_ROWS; y += 1) {
    for (let x = 0; x < SNAKE_COLS; x += 1) {
      if (!snake.some(c => c.x === x && c.y === y)) {
        free.push({ x, y });
      }
    }
  }
  return free.length ? free[Math.floor(random() * free.length)] : null;
}

export function createSnakeGame(random: () => number = Math.random): SnakeState {
  const snake = [
    { x: 7, y: 10 },
    { x: 6, y: 10 },
    { x: 5, y: 10 },
  ];
  return { snake, direction: 'right', food: placeFood(snake, random), score: 0, over: false };
}

/** Moves the snake one cell. A turn straight back into its own neck is ignored. */
export function stepSnake(
  state: SnakeState,
  requested: Direction = state.direction,
  random: () => number = Math.random,
): SnakeState {
  if (state.over) {
    return state;
  }
  const direction = isOpposite(requested, state.direction) ? state.direction : requested;
  const head = {
    x: state.snake[0].x + VECTORS[direction].x,
    y: state.snake[0].y + VECTORS[direction].y,
  };
  const ate = state.food !== null && sameCell(head, state.food);
  // The tail moves away in this step unless the snake grows
  const body = ate ? state.snake : state.snake.slice(0, -1);

  const hitWall = head.x < 0 || head.y < 0 || head.x >= SNAKE_COLS || head.y >= SNAKE_ROWS;
  if (hitWall || body.some(c => sameCell(c, head))) {
    return { ...state, direction, over: true };
  }

  const snake = [head, ...body];
  if (!ate) {
    return { ...state, snake, direction };
  }
  const food = placeFood(snake, random);
  return { snake, direction, food, score: state.score + 10, over: food === null };
}

/** Milliseconds between steps; gets faster as the score grows. */
export function snakeStepMs(score: number): number {
  return Math.max(85, 210 - Math.floor(score / 30) * 10);
}
