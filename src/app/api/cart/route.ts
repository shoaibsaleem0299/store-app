import { NextRequest, NextResponse } from "next/server";
import { CartModel } from "@/models/cart.model";
import { CartController } from "@/controllers/cart.controller";
import { cartItemSchema } from "@/lib/checkoutSchema";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/middlewares/withAuth";

export async function GET(req: NextRequest) {
  const user = await withAuth(req);
  if (user instanceof NextResponse) return user;

  const controller = new CartController(new CartModel());
  const { status, body } = await controller.getForUser(user.id);
  return NextResponse.json(body, { status });
}

export async function POST(req: NextRequest) {
  const user = await withAuth(req);
  if (user instanceof NextResponse) return user;

  const parsed = cartItemSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, message: parsed.error.issues[0].message }, { status: 400 });
  }
  const { variant_id, quantity } = parsed.data;

  const variant = await prisma.variant.findFirst({
    where: { id: BigInt(variant_id), isActive: true },
    select: { id: true },
  });
  if (!variant) {
    return NextResponse.json({ success: false, message: "Item not found" }, { status: 404 });
  }

  const controller = new CartController(new CartModel());
  const { status, body } = await controller.create({ user_id: user.id, variant_id, quantity });
  return NextResponse.json(body, { status });
}
