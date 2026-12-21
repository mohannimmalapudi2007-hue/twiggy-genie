import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { and, eq, isNotNull, lte } from "drizzle-orm";
import type { Database } from "../db/index.js";
import { orders, orderEvents } from "../db/schema.js";
import { nextOrderStatus } from "../domain/order.js";
import type { OrderStatus } from "../domain/types.js";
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
    // Catch up immediately on startup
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
        .select()
        .from(orders)
        .where(and(isNotNull(orders.nextTransitionAt), lte(orders.nextTransitionAt, now)))
        .limit(50);

      for (const ord of dueOrders) {
        const current = ord.status as OrderStatus;
        const next = nextOrderStatus(current);
        if (!next) {
          await this.db
            .update(orders)
            .set({ nextTransitionAt: null, updatedAt: now })
            .where(and(eq(orders.id, ord.id), eq(orders.status, current)));
          continue;
        }

        const nextAt =
          next === "DELIVERED" ? null : new Date(now.getTime() + this.stepSeconds * 1000);

        const updated = await this.db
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
          await this.db.insert(orderEvents).values({
            id: crypto.randomUUID(),
            orderId: ord.id,
            status: next,
            note,
          });
          this.emit(`order:${ord.id}`, {
            orderId: ord.id,
            userId: ord.userId,
            status: next,
            note,
            at: now.toISOString(),
          } satisfies OrderEventPayload);
          advanced++;
        }
      }
    } catch (err) {
      logger.error({ err }, "OrderSimulator tick failed");
    } finally {
      this.running = false;
    }
    return advanced;
  }
}
