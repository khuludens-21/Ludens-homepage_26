/* eslint-disable @next/next/no-html-link-for-pages -- The public HTML controllers require document navigation. */
import type { Metadata } from "next";
import { signIn, signOut } from "@/auth";
import { adminContext } from "@/lib/admin/server";
import AdminWorkspace from "./workspace";
import "./admin.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "콘텐츠 관리 — LUDENS",
  robots: { index: false, follow: false },
};
export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const context = await adminContext(),
    { error } = await searchParams;
  if (context.authorized)
    return (
      <AdminWorkspace
        info={context}
        logout={async () => {
          "use server";
          await signOut({ redirectTo: "/admin" });
        }}
      />
    );
  return (
    <main className="admin-shell admin-welcome">
      {/* The public HTML site owns document-scoped controllers. Cross this
          boundary with a full navigation, including browser back/forward. */}
      <a className="admin-wordmark" href="/">
        LUDENS <span>관리자</span>
      </a>
      <section className="admin-login">
        <h1>
          루덴스 홈페이지
          <br />
          관리자 전용
        </h1>
        <p>
          활동과 프로젝트를 작성하고,
          <br />
          미리보기로 확인한 뒤 공개하세요.
        </p>
        {error && (
          <p role="alert" className="admin-error">
            로그인하지 못했습니다. 지정된 관리자 계정인지 확인하세요.
          </p>
        )}
        {context.configured ? (
          <form
            action={async () => {
              "use server";
              await signIn("google", { redirectTo: "/admin" });
            }}
          >
            <button className="admin-button admin-primary">
              Google 계정으로 로그인 <span aria-hidden="true">↗</span>
            </button>
            <small>지정된 운영진 한 명만 접근할 수 있습니다.</small>
          </form>
        ) : (
          <form>
            <button className="admin-button admin-primary" disabled>
              Google 계정으로 로그인 <span aria-hidden="true">↗</span>
            </button>
          </form>
        )}
        <a className="admin-back" href="/">
          ← 홈페이지로 돌아가기
        </a>
      </section>
      <p className="admin-welcome-note">
        LUDENS · 함께 만든 경험을 기록합니다.
      </p>
    </main>
  );
}
