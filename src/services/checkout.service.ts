import type { Prisma } from "@/generated/client";
import { HttpError } from "@/lib/httpError";
import type { CheckoutInput } from "@/lib/checkoutSchema";
import { shippingFee } from "@/utils/shipping";

const MAX_ORDERS_PER_HOUR = 5;

/**
 * A signed-in customer orders on their own account. Everyone else is a guest identified
 * by phone number; guest profiles have no password, so nobody can log in to them.
 */
async function resolveBuyer(
  tx: Prisma.TransactionClient,
  sessionUserId: string | undefined,
  address: CheckoutInput["shipping_address"]
): Promise<string> {
  if (sessionUserId) {
    const account = await tx.profile.findFirst({
      where: { id: sessionUserId, role: "customer" },
      select: { id: true },
    });
    if (account) return account.id;
  }

  // Older records may hold the same number in international form
  const local = address.phone;
  const known = await tx.profile.findFirst({
    where: { phone: { in: [local, `92${local.slice(1)}`, `+92${local.slice(1)}`] }, role: "customer" },
    select: { id: true },
  });
  if (known) return known.id;

  const guest = await tx.profile.create({
    data: {
      id: crypto.randomUUID(),
      // The typed email stays on the order, so it remains free for that person to register with
      email: local,
      phone: local,
      password: null,
      fullName: address.fullName,
      addressLine: address.addressLine,
      city: address.city,
      state: address.state,
      postalCode: address.zipCode,
      country: address.country,
      role: "customer",
    },
    select: { id: true },
  });
  return guest.id;
}

/** Must run inside a transaction, so that a refused order leaves nothing behind. */
export async function placeOrder(
  tx: Prisma.TransactionClient,
  { cartItems, shipping_address }: CheckoutInput,
  sessionUserId?: string
) {
  const buyerId = await resolveBuyer(tx, sessionUserId, shipping_address);

  const recentOrders = await tx.order.count({
    where: { buyerId, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (recentOrders >= MAX_ORDERS_PER_HOUR) {
    throw new HttpError("Too many orders in the last hour. Please try again later.", 429);
  }

  const quantities = new Map<number, number>();
  for (const item of cartItems) {
    quantities.set(item.variant_id, (quantities.get(item.variant_id) ?? 0) + item.quantity);
  }

  let subtotal = 0;
  const lines: { variantId: bigint; quantity: number; unitPrice: number }[] = [];

  // A fixed order stops two checkouts from deadlocking on the same rows
  for (const [id, quantity] of [...quantities].sort(([a], [b]) => a - b)) {
    const variant = await tx.variant.findUnique({
      where: { id: BigInt(id) },
      select: {
        id: true,
        price: true,
        promoPrice: true,
        isActive: true,
        product: { select: { name: true, status: true } },
      },
    });
    if (!variant || !variant.isActive || variant.product.status !== "active") {
      throw new HttpError("An item in your cart is no longer available. Please remove it and try again.", 409);
    }

    // Check and subtract in one statement, so two buyers cannot take the same last piece
    const claimed = await tx.variant.updateMany({
      where: { id: variant.id, stockQty: { gte: quantity } },
      data: { stockQty: { decrement: quantity } },
    });
    if (claimed.count === 0) {
      throw new HttpError(`Not enough stock left for "${variant.product.name}". Please update your cart.`, 409);
    }

    // Prices always come from the database, never from the browser
    const unitPrice = Number(variant.promoPrice ?? variant.price);
    subtotal += unitPrice * quantity;
    lines.push({ variantId: variant.id, quantity, unitPrice });
  }

  const total = subtotal + shippingFee(subtotal);
  const order = await tx.order.create({
    data: {
      buyerId,
      totalAmount: total,
      shippingAddress: shipping_address,
      status: "pending",
      paymentType: "cod",
      paymentStatus: "pending",
      orderNumber: `ORD-${Date.now()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
      orderItems: { create: lines },
    },
    select: { id: true },
  });

  return { id: order.id, total };
}
