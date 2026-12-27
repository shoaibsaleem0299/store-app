import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/middlewares/withAuth";

export function withRole(allowedRoles: string[]) {
  return async (req: NextRequest) => {
    const user = getSessionUser(req);
    if (!user) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }
    if (!allowedRoles.includes(user.role)) {
      return NextResponse.json({ success: false, message: "Forbidden: Insufficient permissions" }, { status: 403 });
    }
    return user;
  };
}
