import { NextRequest, NextResponse } from "next/server";
import { withRole } from "@/middlewares/withRole";
import { createProduct } from "@/services/product-save.service";
import { saveProductResponse } from "@/services/product-save.response";

export async function POST(req: NextRequest) {
  const guard = await withRole(["admin"])(req);
  if (guard instanceof NextResponse) return guard;

  return saveProductResponse(req, createProduct);
}
