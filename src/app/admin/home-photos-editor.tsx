/* eslint-disable @next/next/no-img-element -- Authenticated draft images need the session cookie. */
import type { FormEvent } from "react";
import { adminImageURL } from "@/lib/admin/media-url";
import type { HeroImage } from "@/lib/admin/types";
import type { AdminImageUpload } from "./editor-types";

export function HomePhotosEditor({
  area,
  photos,
  limit,
  busy,
  unsaved,
  onSave,
  onUpload,
  onAdd,
  onUpdate,
  onSelectArea,
}: {
  area: "hero" | "join";
  photos: HeroImage[];
  limit: number;
  busy: boolean;
  unsaved: boolean;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onUpload: AdminImageUpload;
  onAdd: (image: string) => void;
  onUpdate: (index: number, patch: Partial<HeroImage>) => void;
  onSelectArea: (area: "hero" | "join") => void;
}) {
  return (
    <form className="admin-home-photos" onSubmit={onSave}>
      <div className="admin-home-photos-bar">
        <div className="admin-tabs" role="group" aria-label="사진이 표시되는 위치">
          <button type="button" aria-pressed={area === "hero"} disabled={busy} onClick={() => area !== "hero" && onSelectArea("hero")}>상단 인트로</button>
          <button type="button" aria-pressed={area === "join"} disabled={busy} onClick={() => area !== "join" && onSelectArea("join")}>하단 지원 영역</button>
        </div>
        <div className="admin-heading-actions">
          <label className="admin-button admin-secondary admin-upload admin-photo-add">
            + 사진 추가
            <input
              type="file"
              aria-label="홈 화면 사진 추가"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy || photos.length >= limit}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onUpload(file, ({ image }) => onAdd(image));
                e.target.value = "";
              }}
            />
          </label>
          <button
            className="admin-button admin-primary"
            disabled={busy || !unsaved}
          >
            작업본 저장
          </button>
        </div>
      </div>
      <div className="admin-content-grid">
        {photos.map((photo, index) => (
          <fieldset
            className="admin-content-card admin-home-photo"
            key={index}
            disabled={busy}
            aria-label={`홈 화면 사진 ${index + 1}`}
          >
            <div className="admin-card-media">
              <img
                src={adminImageURL(photo.image)}
                alt={photo.alt}
                loading="lazy"
                style={{ objectPosition: photo.position }}
              />
            </div>
            <div className="admin-card-copy">
              <label className="admin-upload">
                사진 교체
                <input
                  type="file"
                  aria-label={`홈 화면 사진 ${index + 1} 교체`}
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file)
                      void onUpload(file, (result) => {
                        onUpdate(index, { image: result.image });
                      }, photo.image);
                    e.target.value = "";
                  }}
                />
              </label>
              <label className="admin-field">
                사진 설명
                <input
                  required
                  maxLength={200}
                  value={photo.alt}
                  onChange={(e) =>
                    onUpdate(index, { alt: e.target.value })
                  }
                />
              </label>
            </div>
          </fieldset>
        ))}
      </div>
      <p className="admin-help">
        JPG · PNG · WebP / 최대 3MB · {photos.length}/{limit}장
      </p>
    </form>
  );
}
