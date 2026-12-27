import { NextRequest, NextResponse } from "next/server";
import { CartModel } from "@/models/cart.model";
import { CartController } from "@/controllers/cart.controller";
import { cartItemSchema } from "@/lib/checkoutSchema";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/middlewares/withAuth";

type Context = { params: Promise<{ id: string }> };

/** Resolves the cart row only if it belongs to the signed-in user. */
async function ownCartItem(req: NextRequest, { params }: Context) {
  const user = await withAuth(req);
  if (user instanceof NextResponse) return user;

  const { id } = await params;
  const item = /^\d+$/.test(id)
    ? await prisma.cartItem.findFirst({ where: { id: BigInt(id), userId: user.id }, select: { id: true } })
    : null;

  // Same answer for "missing" and "someone else's", so ids cannot be probed
  return item ? id : NextResponse.json({ success: false, message: "Item not found" }, { status: 404 });
}

export async function GET(req: NextRequest, context: Context) {
  const id = await ownCartItem(req, context);
  if (id instanceof NextResponse) return id;

  const controller = new CartController(new CartModel());
  const { status, body } = await controller.getById(id);
  return NextResponse.json(body, { status });
}

export async function PUT(req: NextRequest, context: Context) {
  const id = await ownCartItem(req, context);
  if (id instanceof NextResponse) return id;

  // Quantity is the only field a customer may change
  const parsed = cartItemSchema.pick({ quantity: true }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, message: parsed.error.issues[0].message }, { status: 400 });
  }

  const controller = new CartController(new CartModel());
  const { status, body } = await controller.update(id, parsed.data);
  return NextResponse.json(body, { status });
}

export async function DELETE(req: NextRequest, context: Context) {
  const id = await ownCartItem(req, context);
  if (id instanceof NextResponse) return id;

  const controller = new CartController(new CartModel());
  const { status, body } = await controller.remove(id);
  return NextResponse.json(body, { status });
}
