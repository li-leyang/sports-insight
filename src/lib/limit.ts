/** A task runner that runs at most `max` tasks at once; the others wait their turn, first come first served. */
export type Limiter = <T>(task: () => Promise<T>) => Promise<T>;

/**
 * At most `max` of the tasks given to it run at the same time. A finished task hands its place straight to the
 * next one waiting, so a task that comes in meanwhile can't take it and go over the limit.
 */
export function limiter(max: number): Limiter {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async (task) => {
    if (running < max) running++;
    else await new Promise<void>((start) => waiting.push(start));
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}
