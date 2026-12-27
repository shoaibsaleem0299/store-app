import type { Prisma } from "@/generated/client";
import { HttpError } from "@/lib/httpError";

export const ORDER_STATUSES = ["pending", "paid", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Stock is taken once, at checkout. It only moves again when an order is cancelled
 * or a cancelled order is revived. Must run inside a transaction.
 */
export async function changeOrderStatus(tx: Prisma.TransactionClient, orderId: string, status: OrderStatus) {
  const order = await tx.order.findUnique({ where: { id: orderId }, include: { orderItems: true } });
  if (!order) throw new HttpError("Order not found", 404);

  // Only apply if nobody changed the order since it was read
  const claimed = await tx.order.updateMany({
    where: { id: orderId, status: order.status },
    data: { status, ...(status === "paid" && { paymentStatus: "paid" }) },
  });
  if (claimed.count === 0) throw new HttpError("This order was just changed. Reload and try again.", 409);

  if (status === "cancelled" && order.status !== "cancelled") {
    for (const item of order.orderItems) {
      await tx.variant.update({ where: { id: item.variantId }, data: { stockQty: { increment: item.quantity } } });
    }
  } else if (status !== "cancelled" && order.status === "cancelled") {
    for (const item of order.orderItems) {
      const taken = await tx.variant.updateMany({
        where: { id: item.variantId, stockQty: { gte: item.quantity } },
        data: { stockQty: { decrement: item.quantity } },
      });
      if (taken.count === 0) throw new HttpError("Not enough stock to reopen this order", 409);
    }
  }

  return { id: orderId, status };
}
