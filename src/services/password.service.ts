import bcrypt from "bcrypt";
import type { Prisma } from "@/generated/client";
import { HttpError } from "@/lib/httpError";

export async function changePassword(
  db: Prisma.TransactionClient,
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await db.profile.findUnique({ where: { id: userId }, select: { password: true } });
  if (!user?.password || !(await bcrypt.compare(currentPassword, user.password))) {
    throw new HttpError("Current password is incorrect");
  }
  if (currentPassword === newPassword) {
    throw new HttpError("The new password must be different from the current one");
  }
  await db.profile.update({ where: { id: userId }, data: { password: await bcrypt.hash(newPassword, 10) } });
}
