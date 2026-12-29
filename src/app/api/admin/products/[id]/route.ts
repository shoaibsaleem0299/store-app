import { NextRequest, NextResponse } from "next/server";
import { withRole } from "@/middlewares/withRole";
import { updateProduct } from "@/services/product-save.service";
import { saveProductResponse } from "@/services/product-save.response";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await withRole(["admin"])(req);
  if (guard instanceof NextResponse) return guard;

  const { id } = await params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ success: false, message: "Product not found" }, { status: 404 });
  }
  return saveProductResponse(req, (tx, input) => updateProduct(tx, Number(id), input));
}
