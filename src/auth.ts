import NextAuth, { type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { accounts, sessions, users, verificationTokens } from "@/lib/db/schema";

export function allowedEmails(): string[] {
  return (process.env.ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function isAllowed(email: string | null | undefined): boolean {
  return !!email && allowedEmails().includes(email.toLowerCase());
}

// Local-only escape hatch so the app can be exercised end-to-end without
// Google OAuth credentials. Hard-disabled on Vercel regardless of env vars.
export const devLoginEnabled =
  process.env.AUTH_DEV_LOGIN === "true" && !process.env.VERCEL;

function buildProviders(): NextAuthConfig["providers"] {
  const providers: NextAuthConfig["providers"] = [];

  if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
    providers.push(Google);
  }

  if (devLoginEnabled) {
    providers.push(
      Credentials({
        id: "dev-login",
        name: "Dev Login",
        credentials: {},
        async authorize() {
          const email = allowedEmails()[0];
          if (!email) return null;
          const existing = await db.select().from(users).where(eq(users.email, email));
          if (existing.length > 0) return existing[0];
          const inserted = await db
            .insert(users)
            .values({ email, name: "Dev User" })
            .returning();
          return inserted[0];
        },
      }),
    );
  }

  return providers;
}

// Lazy config: the adapter (and therefore the database) must not be touched
// at import time — build workers import this module while prerendering.
export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  session: { strategy: "jwt" },
  trustHost: true,
  providers: buildProviders(),
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    signIn({ user }) {
      return isAllowed(user.email) ? true : "/no-access";
    },
    jwt({ token, user }) {
      if (user?.id) token.id = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id as string;
      return session;
    },
  },
}));
