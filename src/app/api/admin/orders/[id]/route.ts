import { NextRequest, NextResponse } from "next/server";
import { OrderModel } from "@/models/order.model";
import { OrderController } from "@/controllers/order.controller";
import { withRole } from "@/middlewares/withRole";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/httpError";
import { changeOrderStatus, ORDER_STATUSES } from "@/services/order-status.service";
import { z } from "zod";

// Status is the only thing that can be changed
const patchSchema = z.object({ id: z.string().uuid(), status: z.enum(ORDER_STATUSES) });

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await withRole(["admin"])(req);
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;
  const controller = new OrderController(new OrderModel());
  
  const { status, body } = await controller.getWithItems(id);
  return NextResponse.json(body, { status });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await withRole(["admin"])(req);
  if (guard instanceof NextResponse) return guard;

  const parsed = patchSchema.safeParse({ ...(await req.json().catch(() => null)), id: (await params).id });
  if (!parsed.success) {
    return NextResponse.json({ success: false, message: "Invalid order or status" }, { status: 400 });
  }

  try {
    const { id, status } = parsed.data;
    const data = await prisma.$transaction((tx) => changeOrderStatus(tx, id, status));
    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ success: false, message: error.message }, { status: error.status });
    }
    console.error("Order update error:", error);
    return NextResponse.json({ success: false, message: "Failed to update order" }, { status: 500 });
  }
}
