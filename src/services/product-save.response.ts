import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@/generated/client";
import { HttpError } from "@/lib/httpError";
import { prisma } from "@/lib/prisma";
import { firstProblem, productSchema, type ProductInput } from "@/lib/productSchema";

/** Validates the request, saves inside one transaction and turns failures into readable messages. */
export async function saveProductResponse(
  req: NextRequest,
  save: (tx: Prisma.TransactionClient, input: ProductInput) => Promise<number>
) {
  const parsed = productSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, message: firstProblem(parsed.error) }, { status: 400 });
  }

  try {
    const id = await prisma.$transaction((tx) => save(tx, parsed.data), { timeout: 30_000, maxWait: 10_000 });
    return NextResponse.json({ success: true, data: { id } });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ success: false, message: error.message }, { status: error.status });
    }
    if ((error as { code?: string }).code === "P2002") {
      return NextResponse.json({ success: false, message: "Two items would share an item code" }, { status: 409 });
    }
    console.error("Product save error:", error);
    return NextResponse.json({ success: false, message: "Could not save the product. Please try again." }, { status: 500 });
  }
}
