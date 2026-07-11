import { auth } from "@/auth";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";

/**
 * Resolve the authenticated user id and make sure the user row exists.
 *
 * JWT sessions live for 30 days with no database backing, so a session can
 * outlive its user row (e.g. after a local DB reset). Writes reference the
 * user via foreign keys, so re-insert the row from the session claims.
 */
export async function requireUserId(): Promise<string> {
  const session = await auth();
  const user = session?.user;
  if (!user?.id) throw new Error("Not authenticated");

  await db
    .insert(users)
    .values({ id: user.id, email: user.email ?? null, name: user.name ?? null })
    .onConflictDoNothing();

  return user.id;
}
