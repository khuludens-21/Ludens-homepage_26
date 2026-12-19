/* eslint-disable @next/next/no-img-element -- Draft images require the session cookie. */
import { adminImageURL } from "@/lib/admin/media-url";
import type { Sponsor } from "@/lib/admin/types";
import type { AdminImageUpload } from "./editor-types";

export function SponsorsEditor({
  sponsors,
  readOnly,
  onChange,
  onUpload,
}: {
  sponsors: Sponsor[];
  readOnly: boolean;
  onChange: (sponsors: Sponsor[]) => void;
  onUpload: AdminImageUpload;
}) {
  function updateSponsor(id: string, patch: Partial<Sponsor>) {
    onChange(sponsors.map((sponsor) =>
      sponsor.id === id ? { ...sponsor, ...patch } : sponsor,
    ));
  }
  function addSponsor() {
    onChange([
      ...sponsors,
      {
        id: "sponsor-" + crypto.randomUUID(),
        name: "",
        url: "",
        web_image: "",
        width: 0,
        height: 0,
        suggested_surface: "light",
      },
    ]);
  }
  return (
    <fieldset disabled={readOnly}>
      <legend>후원사</legend>
      <div className="admin-sponsors-toolbar">
        <p className="admin-help">로고는 JPG · PNG · WebP / 최대 3MB</p>
        <button
          type="button"
          className="admin-button admin-secondary"
          onClick={addSponsor}
        >
          + 후원사 추가
        </button>
      </div>
      <div className="admin-content-grid">
        {sponsors.map((sponsor, index) => (
          <fieldset
            key={sponsor.id}
            className="admin-content-card admin-sponsor-card"
            aria-label={sponsor.name || `새 후원사 ${index + 1}`}
          >
            <div className="admin-card-media" data-surface={sponsor.suggested_surface}>
              {sponsor.web_image && (
                <img src={adminImageURL(sponsor.web_image)} alt={sponsor.name || "후원사 로고"} />
              )}
            </div>
            <div className="admin-card-copy">
              <label className="admin-field">
                후원사 이름
                <input
                  required
                  maxLength={200}
                  value={sponsor.name}
                  onChange={(event) => updateSponsor(sponsor.id, { name: event.target.value })}
                />
              </label>
              <label className="admin-field">
                공식 사이트
                <input
                  type="url"
                  required
                  placeholder="https://"
                  maxLength={2000}
                  value={sponsor.url}
                  onChange={(event) => updateSponsor(sponsor.id, { url: event.target.value })}
                />
              </label>
              {sponsor.web_image.startsWith("/assets/admin/") && (
                <label className="admin-field">
                  로고 배경
                  <select
                    value={sponsor.suggested_surface}
                    onChange={(event) =>
                      updateSponsor(sponsor.id, {
                        suggested_surface: event.target.value === "dark" ? "dark" : "light",
                      })
                    }
                  >
                    <option value="light">밝은 배경</option>
                    <option value="dark">어두운 배경</option>
                  </select>
                </label>
              )}
              <div className="admin-heading-actions">
                <label className="admin-button admin-secondary admin-upload">
                  {sponsor.web_image ? "로고 교체" : "로고 추가"}
                  <input
                    type="file"
                    aria-label={`${sponsor.name || `후원사 ${index + 1}`} 로고 업로드`}
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file)
                        void onUpload(file, ({ image, width, height }) => {
                          updateSponsor(sponsor.id, { web_image: image, width, height });
                        }, sponsor.web_image);
                      event.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="admin-button admin-quiet"
                  onClick={() =>
                    onChange(sponsors.filter(({ id }) => id !== sponsor.id))
                  }
                >
                  삭제
                </button>
              </div>
            </div>
          </fieldset>
        ))}
      </div>
    </fieldset>
  );
}
