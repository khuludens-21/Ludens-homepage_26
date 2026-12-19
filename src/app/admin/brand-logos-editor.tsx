/* eslint-disable @next/next/no-img-element -- Draft previews require the session cookie. */
import { adminImageURL } from "@/lib/admin/media-url";
import type { BrandLogo } from "@/lib/admin/types";
import type { AdminImageUpload } from "./editor-types";

export function BrandLogosEditor({
  logos,
  disabled,
  onChange,
  onUpload,
  onUploadLogo,
}: {
  logos: BrandLogo[];
  disabled: boolean;
  onChange: (logos: BrandLogo[]) => void;
  onUpload: AdminImageUpload;
  onUploadLogo: AdminImageUpload;
}) {
  function addLogo(file: File) {
    const name = file.name.replace(/\.ai$/i, "").replace(/[<>:"/\\|?*\p{Cc}]/gu, "_").trim();
    const filename = `${name.slice(0, 197).trim() || "logo"}.ai`;
    void onUploadLogo(file, ({ image }) => onChange([...logos, {
      id: crypto.randomUUID(),
      name: name.slice(0, 200) || "새 로고",
      file: image,
      filename,
      surface: "light",
    }]));
  }

  function updateLogo(id: string, patch: Partial<BrandLogo>) {
    onChange(logos.map((logo) => logo.id === id ? { ...logo, ...patch } : logo));
  }

  return (
    <fieldset disabled={disabled}>
      <legend>로고 다운로드</legend>
      <div className="admin-sponsors-toolbar">
        <p className="admin-help">AI 원본과 미리보기 이미지(선택)는 각각 최대 3MB입니다.</p>
        <label className="admin-button admin-secondary admin-upload">
          + 로고 추가
          <input
            type="file"
            accept=".ai"
            aria-label="다운로드 로고 AI 원본 추가"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) addLogo(file);
              event.target.value = "";
            }}
          />
        </label>
      </div>
      {logos.length > 0 ? (
        <div className="admin-content-grid">
          {logos.map((logo) => (
            <fieldset key={logo.id} className="admin-content-card admin-brand-logo-card" aria-label={logo.name || logo.filename}>
              {logo.preview && (
                <div className="admin-card-media" data-surface={logo.surface}>
                  <img src={adminImageURL(logo.preview)} alt="" loading="lazy" />
                </div>
              )}
              <div className="admin-card-copy">
                <label className="admin-field">
                  공개 페이지에 표시할 이름
                  <input
                    required
                    maxLength={200}
                    value={logo.name}
                    onChange={(event) => updateLogo(logo.id, { name: event.target.value })}
                  />
                </label>
                <p className="admin-help admin-logo-filename">{logo.filename}</p>
                {logo.preview && (
                  <label className="admin-field">
                    미리보기 배경
                    <select
                      value={logo.surface}
                      onChange={(event) => updateLogo(logo.id, {
                        surface: event.target.value === "dark" ? "dark" : "light",
                      })}
                    >
                      <option value="light">밝은 배경</option>
                      <option value="dark">어두운 배경</option>
                    </select>
                  </label>
                )}
                <div className="admin-heading-actions">
                  <label className="admin-button admin-secondary admin-upload">
                    {logo.preview ? "미리보기 교체" : "미리보기 추가"}
                    <input
                      type="file"
                      aria-label={`${logo.name || logo.filename} 미리보기 업로드`}
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void onUpload(file, ({ image }) => updateLogo(logo.id, { preview: image }), logo.preview);
                        event.target.value = "";
                      }}
                    />
                  </label>
                  {logo.preview && (
                    <button type="button" className="admin-button admin-quiet" onClick={() => updateLogo(logo.id, { preview: undefined })}>
                      미리보기 삭제
                    </button>
                  )}
                  <button
                    type="button"
                    className="admin-button admin-quiet"
                    onClick={() => onChange(logos.filter(({ id }) => id !== logo.id))}
                  >
                    로고 삭제
                  </button>
                </div>
              </div>
            </fieldset>
          ))}
        </div>
      ) : <p className="admin-help">등록된 로고가 없습니다.</p>}
    </fieldset>
  );
}
