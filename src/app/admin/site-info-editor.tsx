/* eslint-disable @next/next/no-img-element -- Draft images require the session cookie. */
import type { FormEvent } from "react";
import { Fragment } from "react";
import { adminImageURL } from "@/lib/admin/media-url";
import type { SiteInfo, Sponsor } from "@/lib/admin/types";
import type { AdminImageUpload } from "./editor-types";
import { BrandLogosEditor } from "./brand-logos-editor";

export function SiteInfoEditor({
  value,
  busy,
  unsaved,
  published,
  onReset,
  onChange,
  onSave,
  onUpload,
  onUploadLogo,
}: {
  value: SiteInfo;
  busy: boolean;
  unsaved: boolean;
  published: SiteInfo | null;
  onReset: () => void;
  onChange: (value: SiteInfo) => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onUpload: AdminImageUpload;
  onUploadLogo: AdminImageUpload;
}) {
  const readOnly = busy || Boolean(published);
  function updateHomeStat(index: number, patch: Partial<SiteInfo["homeStats"][number]>) {
    onChange({
      ...value,
      homeStats: value.homeStats.map((stat, position) =>
        position === index ? { ...stat, ...patch } : stat,
      ),
    });
  }
  function updateSponsor(id: string, patch: Partial<Sponsor>) {
    onChange({
      ...value,
      sponsors: value.sponsors.map((sponsor) =>
        sponsor.id === id ? { ...sponsor, ...patch } : sponsor,
      ),
    });
  }
  function addSponsor() {
    onChange({
      ...value,
      sponsors: [
        ...value.sponsors,
        {
          id: "sponsor-" + crypto.randomUUID(),
          name: "",
          url: "",
          web_image: "",
          width: 0,
          height: 0,
          suggested_surface: "light",
        },
      ],
    });
  }
  return (
    <form className="admin-editor" onSubmit={onSave}>
      <div className="admin-editor-bar">
        <span>
          {unsaved ? "저장하지 않은 변경 사항" : "홈페이지에 표시되는 정보"}
        </span>
        <button className="admin-button admin-primary" disabled={readOnly || !unsaved}>
          작업본 저장
        </button>
      </div>
      <div className="admin-site-info">
        {published && (
          <section className="admin-alert admin-error admin-site-conflict" aria-label="사이트 정보 충돌">
            <p>사이트 정보 공개본이 변경됐습니다. 최신 공개본을 확인한 후 작업본을 되돌릴 수 있어요.</p>
            <details>
              <summary>최신 공개본 보기</summary>
              <dl>
                <dt>회장 이름</dt><dd>{published.president.name || "—"}</dd>
                <dt>회장 링크</dt><dd>{published.president.url || "—"}</dd>
                <dt>공개 문의 이메일</dt><dd>{published.email}</dd>
                <dt>지원하기 링크</dt><dd>{published.applicationURL}</dd>
                {published.homeStats.map(({ label, value }, index) => (
                  <Fragment key={index}>
                    <dt>{label}</dt><dd>{value}</dd>
                  </Fragment>
                ))}
              </dl>
              {published.sponsors.length > 0 && (
                <ul>
                  {published.sponsors.map((sponsor) => (
                    <li key={sponsor.id}>
                      <img src={adminImageURL(sponsor.web_image)} alt="" width="56" height="32" loading="lazy" />
                      <div><strong>{sponsor.name}</strong><p>{sponsor.url}</p></div>
                    </li>
                  ))}
                </ul>
              )}
              {published.logos.length > 0 && (
                <p>다운로드 로고 {published.logos.map(({ name }) => name).join(", ")}</p>
              )}
            </details>
            <button type="button" className="admin-button admin-secondary" disabled={busy} onClick={onReset}>
              공개본으로 되돌리기
            </button>
          </section>
        )}
        <fieldset className="admin-field-row" disabled={readOnly}>
          <legend>회장·문의·지원 링크</legend>
          <label className="admin-field">
            회장 이름
            <input
              required
              maxLength={200}
              value={value.president.name}
              onChange={(event) =>
                onChange({ ...value, president: { ...value.president, name: event.target.value } })
              }
            />
          </label>
          <label className="admin-field">
            회장 이름에 연결할 링크
            <input
              type="url"
              placeholder="https://"
              maxLength={2000}
              value={value.president.url}
              onChange={(event) =>
                onChange({ ...value, president: { ...value.president, url: event.target.value } })
              }
            />
          </label>
          <label className="admin-field">
            공개 문의 이메일
            <input
              type="email"
              required
              maxLength={254}
              value={value.email}
              onChange={(event) => onChange({ ...value, email: event.target.value })}
            />
          </label>
          <label className="admin-field">
            지원하기 링크
            <input
              type="url"
              required
              placeholder="https://"
              maxLength={2000}
              value={value.applicationURL}
              onChange={(event) => onChange({ ...value, applicationURL: event.target.value })}
            />
          </label>
        </fieldset>
        {value.homeStats.length > 0 && (
          <fieldset disabled={readOnly}>
            <legend>홈 통계 카드</legend>
            {value.homeStats.map((stat, index) => (
              <div className="admin-field-row" key={index}>
                <label className="admin-field">
                  {index + 1}번 카드 제목
                  <input
                    required
                    maxLength={200}
                    value={stat.label}
                    onChange={(event) => updateHomeStat(index, { label: event.target.value })}
                  />
                </label>
                <label className="admin-field">
                  {index + 1}번 카드 표시값
                  <input
                    required
                    maxLength={200}
                    value={stat.value}
                    onChange={(event) => updateHomeStat(index, { value: event.target.value })}
                  />
                </label>
              </div>
            ))}
          </fieldset>
        )}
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
            {value.sponsors.map((sponsor, index) => (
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
                        onChange({
                          ...value,
                          sponsors: value.sponsors.filter(({ id }) => id !== sponsor.id),
                        })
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
        <BrandLogosEditor
          logos={value.logos}
          disabled={readOnly}
          onChange={(logos) => onChange({ ...value, logos })}
          onUpload={onUpload}
          onUploadLogo={onUploadLogo}
        />
      </div>
    </form>
  );
}
