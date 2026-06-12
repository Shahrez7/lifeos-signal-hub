import { db } from "@/db/client";
import { userRoles } from "@/db/schema";
import { eq, or, and } from "drizzle-orm";

export async function assignRoleOnSignup(userId: string): Promise<void> {
  // First registered user gets admin + operator; all others get viewer
  const existing = await db.select().from(userRoles).limit(1);
  const isFirst = existing.length === 0;

  if (isFirst) {
    await db.insert(userRoles).values([
      { userId, role: "admin" },
      { userId, role: "operator" },
    ]).onConflictDoNothing();
  } else {
    await db.insert(userRoles).values({ userId, role: "viewer" }).onConflictDoNothing();
  }
}

export async function getUserRoles(userId: string): Promise<string[]> {
  const rows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, userId));
  return rows.map((r) => r.role);
}

export async function isOperatorOrAdmin(userId: string): Promise<boolean> {
  const rows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(
      and(
        eq(userRoles.userId, userId),
        or(eq(userRoles.role, "admin"), eq(userRoles.role, "operator"))
      )
    )
    .limit(1);
  return rows.length > 0;
}

export async function isAdmin(userId: string): Promise<boolean> {
  const rows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(and(eq(userRoles.userId, userId), eq(userRoles.role, "admin")))
    .limit(1);
  return rows.length > 0;
}
