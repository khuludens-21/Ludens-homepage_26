/* eslint-disable @next/next/no-img-element -- Draft images use the authenticated media route. */
import { adminImageURL } from "@/lib/admin/media-url";
import type { DescriptionBlock } from "@/lib/admin/types";
import { MAX_DESCRIPTION_BLOCKS, youtubeVideoID } from "../../../public/detail-content.mjs";
import type { AdminImageUpload } from "./editor-types";

const labels = { text: "문단", image: "사진", youtube: "YouTube 영상" };

export function DescriptionEditor({
  blocks = [],
  busy,
  onChange,
  onUpload,
}: {
  blocks?: DescriptionBlock[];
  busy: boolean;
  onChange: (blocks: DescriptionBlock[]) => void;
  onUpload: AdminImageUpload;
}) {
  const full = blocks.length >= MAX_DESCRIPTION_BLOCKS;
  const append = (block: DescriptionBlock) => onChange([...blocks, block]);
  const update = (index: number, block: DescriptionBlock) =>
    onChange(blocks.map((current, position) => position === index ? block : current));
  function move(from: number, to: number) {
    const next = [...blocks];
    const [block] = next.splice(from, 1);
    next.splice(to, 0, block);
    onChange(next);
  }
  return (
    <fieldset className="admin-description-editor" disabled={busy}>
      <legend>설명 콘텐츠</legend>
      <div className="admin-description-actions" role="group" aria-label="설명에 콘텐츠 추가">
        <button type="button" className="admin-button admin-secondary" disabled={full} onClick={() => append({ type: "text", text: "" })}>+ 문단</button>
        <label className="admin-button admin-secondary admin-upload admin-photo-add">
          + 사진
          <input
            type="file"
            aria-label="설명에 사진 추가"
            accept="image/jpeg,image/png,image/webp"
            disabled={full}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onUpload(file, ({ image, width, height }) =>
                append({ type: "image", image, alt: "", image_width: width, image_height: height }));
              event.target.value = "";
            }}
          />
        </label>
        <button type="button" className="admin-button admin-secondary" disabled={full} onClick={() => append({ type: "youtube", url: "" })}>+ YouTube 영상</button>
      </div>
      <p className="admin-help">JPG · PNG · WebP / 사진당 최대 3MB</p>
      <div className="admin-description-blocks">
        {blocks.map((block, index) => (
          <fieldset className="admin-description-block" key={index} aria-label={`${index + 1}번 ${labels[block.type]}`}>
            <div className="admin-description-block-heading">
              <strong>{labels[block.type]}</strong>
              <div className="admin-description-actions">
                <button type="button" className="admin-button admin-secondary admin-description-move" aria-label={`${index + 1}번 콘텐츠 위로 이동`} disabled={index === 0} onClick={() => move(index, index - 1)}>↑</button>
                <button type="button" className="admin-button admin-secondary admin-description-move" aria-label={`${index + 1}번 콘텐츠 아래로 이동`} disabled={index === blocks.length - 1} onClick={() => move(index, index + 1)}>↓</button>
                <button type="button" className="admin-remove" aria-label={`${index + 1}번 콘텐츠 삭제`} onClick={() => onChange(blocks.filter((_, position) => position !== index))}>삭제</button>
              </div>
            </div>
            {block.type === "text" ? (
              <label className="admin-field">
                문단 내용
                <textarea required rows={4} maxLength={4000} value={block.text} onChange={(event) => update(index, { ...block, text: event.target.value })} />
              </label>
            ) : block.type === "image" ? (
              <>
                <img src={adminImageURL(block.image)} alt={block.alt} loading="lazy" width={block.image_width} height={block.image_height} />
                <label className="admin-field">
                  사진 설명
                  <input required maxLength={200} value={block.alt} onChange={(event) => update(index, { ...block, alt: event.target.value })} />
                </label>
              </>
            ) : (
              <label className="admin-field">
                YouTube 동영상 주소
                <input type="url" required maxLength={2000} placeholder="https://youtu.be/…" value={block.url}
                  aria-invalid={Boolean(block.url && !youtubeVideoID(block.url.trim()))}
                  onChange={(event) => update(index, { ...block, url: event.target.value })}
                />
              </label>
            )}
          </fieldset>
        ))}
      </div>
    </fieldset>
  );
}
