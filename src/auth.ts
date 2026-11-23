import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import {
  isAuthorizedGoogleAdmin,
  isAllowedAuthURL,
} from "../website/lib/admin-security.mjs";

export const googleConfigured = () =>
  Boolean(
    isAllowedAuthURL(process.env.AUTH_URL, process.env) &&
    process.env.AUTH_GOOGLE_ID &&
    process.env.AUTH_GOOGLE_SECRET &&
    (process.env.AUTH_SECRET?.length || 0) >= 32,
  );
export const { handlers, auth, signIn, signOut } = NextAuth(() => ({
  secret: process.env.AUTH_SECRET,
  session: { strategy: "jwt", maxAge: 60 * 60 * 8 },
  pages: { signIn: "/admin", error: "/admin" },
  providers: googleConfigured()
    ? [Google({ authorization: { params: { prompt: "select_account" } } })]
    : [],
  callbacks: {
    signIn({ account, profile }) {
      return isAuthorizedGoogleAdmin(account?.provider, profile);
    },
    jwt({ token, account, profile }) {
      if (account) token.adminProvider = account.provider;
      if (profile) token.verified = profile.email_verified === true;
      return token;
    },
    session({ session, token }) {
      const allowed = isAuthorizedGoogleAdmin(token.adminProvider, {
        email: token.email,
        email_verified: token.verified,
      });
      if (!allowed) session.user = undefined as never;
      return session;
    },
  },
}));
