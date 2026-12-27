import { NextRequest, NextResponse } from "next/server";
import { changePasswordSchema } from "@/lib/authSchema";
import { HttpError } from "@/lib/httpError";
import { prisma } from "@/lib/prisma";
import { withAuth } from "@/middlewares/withAuth";
import { changePassword } from "@/services/password.service";

export async function POST(req: NextRequest) {
  const user = await withAuth(req);
  if (user instanceof NextResponse) return user;

  const parsed = changePasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ success: false, message: parsed.error.issues[0].message }, { status: 400 });
  }

  try {
    await changePassword(prisma, user.id, parsed.data.currentPassword, parsed.data.newPassword);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof HttpError) {
      return NextResponse.json({ success: false, message: error.message }, { status: error.status });
    }
    console.error("Change password error:", error);
    return NextResponse.json({ success: false, message: "Could not change the password" }, { status: 500 });
  }
}
