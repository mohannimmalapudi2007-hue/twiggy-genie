import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { and, eq, isNotNull, lte } from "drizzle-orm";
import type { Database } from "../db/index.js";
import { orders, orderEvents } from "../db/schema.js";
import { nextOrderStatus } from "../domain/order.js";
import { systemClock, type Clock, type OrderStatus } from "../domain/types.js";
import { logger } from "../logger.js";

export interface OrderEventPayload {
  orderId: string;
  userId: string;
  status: OrderStatus;
  note: string;
  at: string;
}

const STATUS_NOTES: Record<OrderStatus, string> = {
  PLACED: "Order placed and sent to restaurant.",
  ACCEPTED: "Restaurant accepted your order.",
  PREPARING: "Kitchen is preparing your food.",
  OUT_FOR_DELIVERY: "Delivery partner picked up your order.",
  DELIVERED: "Order delivered. Enjoy your meal!",
  CANCELLED: "Order cancelled.",
};

/**
 * Advances a single order through any overdue transitions in PostgreSQL
 * using compare-and-set updates. Safe across Render cold starts and restarts.
 */
export async function catchUpOrderTransitions(
  db: Database,
  orderId: string,
  stepSeconds = 30,
  emitter?: EventEmitter,
  clock: Clock = systemClock
): Promise<number> {
  let advanced = 0;
  const now = clock.now();

  for (let i = 0; i < 5; i++) {
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (rows.length === 0) break;
    const ord = rows[0];
    if (!ord.nextTransitionAt || ord.nextTransitionAt.getTime() > now.getTime()) {
      break;
    }

    const current = ord.status as OrderStatus;
    const next = nextOrderStatus(current);
    if (!next) {
      await db
        .update(orders)
        .set({ nextTransitionAt: null, updatedAt: now })
        .where(and(eq(orders.id, ord.id), eq(orders.status, current)));
      break;
    }

    const scheduledAt = ord.nextTransitionAt;
    const eventTime = new Date(
      Math.max(scheduledAt.getTime(), ord.createdAt.getTime() + 1000 * (i + 1))
    );
    const nextAt =
      next === "DELIVERED"
        ? null
        : new Date(scheduledAt.getTime() + stepSeconds * 1000);

    const updated = await db
      .update(orders)
      .set({
        status: next,
        nextTransitionAt: nextAt,
        updatedAt: now,
      })
      .where(and(eq(orders.id, ord.id), eq(orders.status, current)))
      .returning({ id: orders.id });

    if (updated.length > 0) {
      const note = STATUS_NOTES[next];
      await db.insert(orderEvents).values({
        id: crypto.randomUUID(),
        orderId: ord.id,
        status: next,
        note,
        createdAt: eventTime,
      });
      emitter?.emit(`order:${ord.id}`, {
        orderId: ord.id,
        userId: ord.userId,
        status: next,
        note,
        at: eventTime.toISOString(),
      } satisfies OrderEventPayload);
      advanced++;
    } else {
      break;
    }
  }

  return advanced;
}

export class OrderSimulator extends EventEmitter {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly db: Database,
    private readonly stepSeconds = 30
  ) {
    super();
  }

  start(pollIntervalMs = 5000) {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, pollIntervalMs);
    this.timer.unref();
    // Catch up immediately on startup / cold-start wake
    void this.tick();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let advanced = 0;

    try {
      const now = new Date();
      const dueOrders = await this.db
        .select({ id: orders.id })
        .from(orders)
        .where(and(isNotNull(orders.nextTransitionAt), lte(orders.nextTransitionAt, now)))
        .limit(50);

      for (const ord of dueOrders) {
        advanced += await catchUpOrderTransitions(this.db, ord.id, this.stepSeconds, this);
      }
    } catch (err) {
      logger.error({ err }, "OrderSimulator tick failed");
    } finally {
      this.running = false;
    }
    return advanced;
  }
}
