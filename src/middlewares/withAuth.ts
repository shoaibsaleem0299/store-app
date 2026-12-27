import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "@/lib/jwt";

export interface SessionUser {
  id: string;
  email: string;
  role: string;
}

/** The signed-in user, or null for a visitor. */
export function getSessionUser(req: NextRequest): SessionUser | null {
  const authHeader = req.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.split(" ")[1] : null;
  const token = bearerToken || req.cookies.get("token")?.value;
  if (!token) return null;

  const secret = getJwtSecret();
  try {
    return jwt.verify(token, secret) as SessionUser;
  } catch {
    return null;
  }
}

export async function withAuth(req: NextRequest) {
  return getSessionUser(req) ?? NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
}
