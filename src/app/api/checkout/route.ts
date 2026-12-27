import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkoutSchema } from "@/lib/checkoutSchema";
import { HttpError } from "@/lib/httpError";
import { getSiteUrl } from "@/lib/siteUrl";
import { getSessionUser } from "@/middlewares/withAuth";
import { placeOrder } from "@/services/checkout.service";
import { whatsappService } from "@/services/whatsapp.service";

export async function POST(req: NextRequest) {
  const parsed = checkoutSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, message: parsed.error.issues[0].message }, { status: 400 });
  }

  try {
    const session = getSessionUser(req);
    const order = await prisma.$transaction((tx) => placeOrder(tx, parsed.data, session?.id), { timeout: 15000 });

    // Returns false on failure; the order stands either way
    await whatsappService.sendOrderConfirmation(
      parsed.data.shipping_address.phone,
      order.id,
      order.total,
      getSiteUrl()
    );

    return NextResponse.json({ success: true, orderId: order.id }, { status: 201 });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ success: false, message: error.message }, { status: error.status });
    }
    console.error("Checkout Error:", error);
    return NextResponse.json({ success: false, message: "Checkout failed. Please try again." }, { status: 500 });
  }
}
