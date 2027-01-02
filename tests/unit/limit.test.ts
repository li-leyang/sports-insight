import { describe, expect, it } from "vitest";
import { limiter } from "@/lib/limit";

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

describe("a limiter", () => {
  it("never runs more than its limit at once, and runs every task, first come first served", async () => {
    const run = limiter(3);
    let running = 0;
    let most = 0;
    const started: number[] = [];
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        run(async () => {
          started.push(i);
          running++;
          most = Math.max(most, running);
          await tick();
          running--;
          return i * 2;
        }),
      ),
    );
    expect(most).toBe(3);
    expect(started).toEqual(Array.from({ length: 20 }, (_, i) => i));
    expect(results).toEqual(Array.from({ length: 20 }, (_, i) => i * 2));
  });

  it("frees the place of a task that fails, and passes its failure on", async () => {
    const run = limiter(1);
    await expect(run(async () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    await expect(run(async () => "next")).resolves.toBe("next");
  });

  it("doesn't let a task that comes in as one finishes take the place of one waiting", async () => {
    const run = limiter(1);
    const order: string[] = [];
    const first = run(async () => {
      await tick();
      order.push("first");
    });
    const waiting = run(async () => {
      order.push("waiting");
    });
    await first;
    const late = run(async () => {
      order.push("late");
    });
    await Promise.all([waiting, late]);
    expect(order).toEqual(["first", "waiting", "late"]);
  });
});
