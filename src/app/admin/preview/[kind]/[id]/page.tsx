import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Script from "next/script";
import { adminContext, publicWorkspace, storeFor } from "@/lib/admin/server";
import { adminImageURL } from "@/lib/admin/media-url";
import type { DescriptionBlock } from "@/lib/admin/types";
import {
  renderActivityDetail,
  renderProjectDetail,
} from "../../../../../../public/site-markup.mjs";
import "../../../admin.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "작업본 미리보기 — LUDENS",
  robots: { index: false, follow: false },
};
function previewBlocks(blocks: DescriptionBlock[] | undefined) {
  return blocks?.map((block) => block.type === "image" ? { ...block, image: adminImageURL(block.image) } : block);
}
export default async function Preview({
  params,
}: {
  params: Promise<{ kind: string; id: string }>;
}) {
  const context = await adminContext();
  if (!context.authorized) redirect("/admin");
  const { kind, id } = await params;
  if (!["project", "activity"].includes(kind)) notFound();
  const workspace = publicWorkspace(await storeFor(context).read());
  const item = workspace.items.find(
    (item: { kind: string; id: string; deleted: boolean }) =>
      item.kind === kind && item.id === id && !item.deleted,
  );
  if (!item) notFound();
  const { detail } = item.draft;
  const record = {
    ...item.draft.record,
    image: adminImageURL(item.draft.record.image),
    image_variants: undefined,
    descriptionBlocks: previewBlocks(item.draft.record.descriptionBlocks),
    detail: detail && { ...detail, descriptionBlocks: previewBlocks(detail.descriptionBlocks) },
  };
  const html =
    kind === "project"
      ? renderProjectDetail(record, item.draft.awards || [], {
          standalone: true,
          genreLabels: workspace.projectGenres,
        })
      : renderActivityDetail(record);
  return (
    <main>
      <div className="admin-preview-bar">
        <a href="/admin">← 콘텐츠 관리</a>
        <span>저장된 작업본 미리보기 · 방문객에게 보이지 않습니다</span>
      </div>
      <article
        className="project-dialog standalone-panel admin-preview-content"
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <Script src="/detail-media.js" type="module" strategy="afterInteractive" />
    </main>
  );
}
