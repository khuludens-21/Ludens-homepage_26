/* eslint-disable @next/next/no-img-element -- Draft images require the session cookie. */
import type { FormEvent } from "react";
import { Fragment } from "react";
import { adminImageURL } from "@/lib/admin/media-url";
import type { Credit, SiteInfo } from "@/lib/admin/types";
import type { AdminImageUpload } from "./editor-types";
import { BrandLogosEditor } from "./brand-logos-editor";
import { CreditsEditor } from "./credits-editor";
import { SponsorsEditor } from "./sponsors-editor";

export const siteInfoSections = {
  general: { label: "사이트 정보", icon: "ⓘ" },
  sponsors: { label: "후원", icon: "◇" },
  logos: { label: "로고", icon: "⬡" },
};
export type SiteInfoSection = keyof typeof siteInfoSections;
const brandColorPattern = /^#[0-9a-fA-F]{6}$/;
const describeCredits = (credits: Credit[]) =>
  credits.map(({ name, url }) => url ? `${name} (${url})` : name).join(", ") || "—";

export function SiteInfoEditor({
  section,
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
  section: SiteInfoSection;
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
  function updateBrandColor(index: number, color: string) {
    const brandColors: SiteInfo["brandColors"] = [...value.brandColors];
    brandColors[index] = color;
    onChange({ ...value, brandColors });
  }
  return (
    <form className="admin-editor" onSubmit={onSave}>
      <div className="admin-editor-bar">
        <span>
          {unsaved ? "저장하지 않은 변경 사항" : siteInfoSections[section].label}
        </span>
        <button className="admin-button admin-primary" disabled={readOnly || !unsaved}>
          작업본 저장
        </button>
      </div>
      <div className="admin-site-info">
        {published && (
          <section className="admin-alert admin-error admin-site-conflict" aria-label="사이트 설정 충돌">
            <p>사이트 설정의 공개본이 변경됐습니다. 되돌리면 사이트 정보, 후원, 로고의 저장된 변경이 함께 삭제됩니다.</p>
            <details>
              <summary>최신 공개본 보기</summary>
              <dl>
                <dt>회장 이름</dt><dd>{published.president.name || "—"}</dd>
                <dt>회장 링크</dt><dd>{published.president.url || "—"}</dd>
                <dt>공개 문의 이메일</dt><dd>{published.email}</dd>
                <dt>지원하기 링크</dt><dd>{published.applicationURL}</dd>
                <dt>루덴스 컬러</dt><dd>{published.brandColors.join(", ") || "등록된 컬러 없음"}</dd>
                <dt>사이트 제작자 크레딧</dt><dd>{describeCredits(published.siteCredits)}</dd>
                <dt>로고 크레딧</dt><dd>{describeCredits(published.logoDesignCredits)}</dd>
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
        {section === "general" && (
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
        )}
        {section === "general" && value.homeStats.length > 0 && (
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
        {section === "general" && (
          <CreditsEditor
            title="사이트 제작자 크레딧"
            credits={value.siteCredits}
            disabled={readOnly}
            onChange={(siteCredits) => onChange({ ...value, siteCredits })}
          />
        )}
        {section === "sponsors" && (
          <SponsorsEditor
            sponsors={value.sponsors}
            readOnly={readOnly}
            onChange={(sponsors) => onChange({ ...value, sponsors })}
            onUpload={onUpload}
          />
        )}
        {section === "logos" && (
          <>
            <fieldset disabled={readOnly}>
              <legend>루덴스 컬러</legend>
              <div className="admin-repeat-heading">
                <button
                  type="button"
                  className="admin-button admin-secondary"
                  onClick={() => onChange({ ...value, brandColors: [...value.brandColors, "#000000"] })}
                >
                  + 컬러 추가
                </button>
              </div>
              {value.brandColors.length === 0 && <p className="admin-help">등록된 컬러가 없습니다.</p>}
              <div className="admin-field-row">
                {value.brandColors.map((color, index) => (
                  <div className="admin-field" key={index}>
                    <label htmlFor={`brand-color-${index}`}>컬러 {index + 1} HEX 코드</label>
                    <div className="admin-brand-color-controls">
                      <input
                        type="color"
                        aria-label={`컬러 ${index + 1} 선택`}
                        value={color.length === 7 && brandColorPattern.test(color) ? color.toLowerCase() : "#000000"}
                        onChange={(event) => updateBrandColor(index, event.target.value)}
                      />
                      <input
                        id={`brand-color-${index}`}
                        type="text"
                        required
                        maxLength={7}
                        pattern={brandColorPattern.source}
                        title="#으로 시작하는 6자리 HEX 코드"
                        value={color}
                        onChange={(event) => updateBrandColor(index, event.target.value)}
                      />
                      <button
                        type="button"
                        className="admin-button admin-quiet"
                        aria-label={`컬러 ${index + 1} 삭제`}
                        onClick={() => onChange({
                          ...value,
                          brandColors: value.brandColors.filter((_, position) => position !== index),
                        })}
                      >
                        삭제
                      </button>
                    </div>
                  </div>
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
            <CreditsEditor
              title="로고 크레딧"
              credits={value.logoDesignCredits}
              disabled={readOnly}
              onChange={(logoDesignCredits) => onChange({ ...value, logoDesignCredits })}
            />
          </>
        )}
      </div>
    </form>
  );
}
