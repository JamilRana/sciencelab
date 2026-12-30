import NextAuth from "next-auth";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      username: string;
      role: string;
      name?: string;
      teacherId?: number;
      studentId?: number;
    };
  }
  interface User {
    teacherId?: number;
    studentId?: number;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    teacherId?: number;
    studentId?: number;
  }
}

const LOGIN_RATE_LIMIT_MAX = 10;
const LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const failedLoginAttempts = new Map<string, { count: number; resetAt: number }>();

function isLoginRateLimited(username: string): boolean {
  const key = username.trim().toLowerCase();
  const entry = failedLoginAttempts.get(key);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    failedLoginAttempts.delete(key);
    return false;
  }
  return entry.count >= LOGIN_RATE_LIMIT_MAX;
}

function recordFailedLogin(username: string) {
  const key = username.trim().toLowerCase();
  const now = Date.now();
  const entry = failedLoginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    failedLoginAttempts.set(key, { count: 1, resetAt: now + LOGIN_RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearFailedLogins(username: string) {
  failedLoginAttempts.delete(username.trim().toLowerCase());
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) {
          return null;
        }

        const username = (credentials.username as string).trim();
        if (isLoginRateLimited(username)) {
          console.warn(`[NextAuth] Rate-limited login attempt for user: ${username}`);
          return null;
        }

        try {
          const user = await prisma.user.findUnique({
            where: { username },
          });

          if (!user || !user.active) {
            recordFailedLogin(username);
            return null;
          }

          const isValidPassword = await bcrypt.compare(
            credentials.password as string,
            user.password
          );

          if (!isValidPassword) {
            recordFailedLogin(username);
            return null;
          }

          clearFailedLogins(username);

        // Look up teacher or student by userId or mobile/email
        let teacherId: number | undefined;
        let studentId: number | undefined;

        if (user.role === "TEACHER") {
          const teacher = await prisma.teacher.findFirst({
            where: { 
              OR: [
                { userId: user.id },
                { mobile: credentials.username as string }
              ]
            },
            select: { id: true }
          });
          teacherId = teacher?.id;
        } else if (user.role === "STUDENT") {
          const student = await prisma.student.findFirst({
            where: { 
              OR: [
                { userId: user.id },
                { mobile: credentials.username as string },
                { email: credentials.username as string }
              ]
            },
            select: { id: true }
          });
          studentId = student?.id;
        }

        return {
          id: user.id.toString(),
          username: user.username,
          role: user.role,
          name: user.name,
          teacherId,
          studentId,
        };
      } catch (authError) {
        console.error("[NextAuth authorize error - check DATABASE_URL]:", authError);
        return null;
      }
    },
  }),
],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.role = (user as { role: string }).role;
        token.username = (user as { username: string }).username;
        token.name = (user as { name?: string }).name || "";
        token.teacherId = (user as { teacherId?: number }).teacherId;
        token.studentId = (user as { studentId?: number }).studentId;
      } else if (token?.id) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: parseInt(token.id as string) },
            select: { active: true, role: true, username: true, name: true },
          });

          // Invalidate session if user was deleted or deactivated
          if (!dbUser || !dbUser.active) {
            return {} as any;
          }

          token.role = dbUser.role;
          token.username = dbUser.username;
          token.name = dbUser.name || "";
        } catch {
          // If DB check fails, fail safely
          return token;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (!token || !token.id) {
        return null as any;
      }

      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
        session.user.username = token.username as string;
        session.user.name = token.name as string;
        session.user.teacherId = token.teacherId;
        session.user.studentId = token.studentId;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
  secret: process.env.NEXTAUTH_SECRET,
};

const handler = NextAuth(authOptions);
export { handler };
