import { useState } from "react";
import type {
  Award,
  Detail,
  Draft,
  Pair,
  ProjectGenre,
  Section,
} from "@/lib/admin/types";
const categoryLabels = {
  seminar: "세미나",
  study: "스터디",
  event: "행사",
  community: "친목활동",
  academic: "학술활동",
  other: "기타",
};
export function ActivityFields({
  value,
  onChange,
}: {
  value: Draft;
  onChange: (draft: Draft) => void;
}) {
  const record = value.record;
  return (
    <>
      <div className="admin-field-row">
        <label className="admin-field">
          분류
          <select
            value={record.categoryId}
            onChange={(e) =>
              onChange({
                ...value,
                record: { ...record, categoryId: e.target.value },
              })
            }
          >
            {Object.entries(categoryLabels).map(([id, label]) => (
              <option value={id} key={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="admin-field">
          기수
          <input
            required
            defaultValue={(record.generationNumbers || []).join(", ")}
            onChange={(e) =>
              onChange({
                ...value,
                record: {
                  ...record,
                  generationNumbers: e.target.value
                    .split(",")
                    .map((v) => Number(v.trim())),
                },
              })
            }
            placeholder="예: 11, 12"
          />
          <small>여러 기수는 쉼표로 구분하세요.</small>
        </label>
      </div>
      <div className="admin-field-row">
        <label className="admin-field">
          시작일
          <input
            type="date"
            required
            value={record.dateStart || ""}
            onChange={(e) =>
              onChange({
                ...value,
                record: { ...record, dateStart: e.target.value },
              })
            }
          />
        </label>
        <label className="admin-field">
          종료일
          <input
            type="date"
            min={record.dateStart}
            value={record.dateEnd || ""}
            onChange={(e) =>
              onChange({
                ...value,
                record: { ...record, dateEnd: e.target.value || null },
              })
            }
          />
        </label>
      </div>
      <PairFields
        title="관련 링크"
        labels={["버튼 이름", "https:// 주소"]}
        values={(record.externalLinks || []).map((l) => ({
          label: l.label,
          value: l.url,
        }))}
        onChange={(values) =>
          onChange({
            ...value,
            record: {
              ...record,
              externalLinks: values.map((v) => ({
                label: v.label,
                url: v.value,
              })),
            },
          })
        }
      />
    </>
  );
}
export function ProjectFields({
  value,
  genres,
  onChange,
  onAddGenre,
}: {
  value: Draft;
  genres: Record<string, string>;
  onChange: (draft: Draft) => void;
  onAddGenre: (genre: ProjectGenre) => void;
}) {
  const [genreName, setGenreName] = useState("");
  const [genreError, setGenreError] = useState("");
  function addGenre() {
    const label = genreName.trim();
    if (!label) return;
    const key = (text: string) =>
      text.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
    if (Object.values(genres).some((name) => key(name) === key(label))) {
      setGenreError("이미 등록된 프로젝트 장르입니다.");
      return;
    }
    onAddGenre({ id: `custom-${crypto.randomUUID()}`, label });
    setGenreName("");
    setGenreError("");
  }
  const record = value.record,
    detail = value.detail || { introduction: "" };
  const setDetail = (patch: Partial<Detail>) =>
    onChange({ ...value, detail: { ...detail, ...patch } });
  return (
    <>
      <div className="admin-field">
        <span>장르</span>
        <div className="admin-checkboxes">
          {Object.entries({
            ...genres,
            ...Object.fromEntries((record.categories ?? [])
              .filter((id) => !Object.hasOwn(genres, id))
              .map((id) => [id, `사용할 수 없는 장르 (${id})`])),
          }).map(([id, label]) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={record.categories?.includes(id) || false}
                onChange={(e) =>
                  onChange({
                    ...value,
                    record: {
                      ...record,
                      categories: e.target.checked
                        ? [...(record.categories || []), id]
                        : record.categories?.filter((c) => c !== id),
                    },
                  })
                }
              />
              {label}
            </label>
          ))}
        </div>
        <div className="admin-genre-add">
          <input
            aria-label="새 장르 이름"
            placeholder="새 장르 이름"
            maxLength={40}
            value={genreName}
            onChange={(e) => {
              setGenreName(e.target.value);
              setGenreError("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                addGenre();
              }
            }}
          />
          <button
            type="button"
            className="admin-button admin-secondary"
            disabled={!genreName.trim()}
            onClick={addGenre}
          >
            + 장르 추가
          </button>
        </div>
        {genreError && <small role="alert">{genreError}</small>}
      </div>
      <label className="admin-field">
        태그
        <input
          value={(record.tags || []).join(", ")}
          onChange={(e) =>
            onChange({
              ...value,
              record: {
                ...record,
                tags: e.target.value.split(",").map((t) => t.trim()),
              },
            })
          }
          placeholder="3D, 협동, 소울라이크"
        />
      </label>
      <PairFields
        title="게임·영상·저장소 링크"
        labels={["이름 (youtube, github, steam 등)", "https:// 주소"]}
        values={Object.entries(record.links || {}).map(([label, value]) => ({
          label,
          value,
        }))}
        onChange={(values) =>
          onChange({
            ...value,
            record: {
              ...record,
              links: Object.fromEntries(values.map((v) => [v.label, v.value])),
            },
          })
        }
      />
      <h2 className="admin-form-section">프로젝트 상세</h2>
      <label className="admin-field">
        상세 소개
        <textarea
          required
          rows={5}
          value={detail.introduction}
          onChange={(e) => setDetail({ introduction: e.target.value })}
          placeholder="세계관, 핵심 경험과 게임의 특징을 소개하세요."
        />
      </label>
      <PairFields
        title="개발·제작 정보"
        labels={["항목 (팀 구성, 제작 기간, 기술 스택 등)", "내용"]}
        values={detail.facts || []}
        multiline
        onChange={(facts) => setDetail({ facts })}
      />
      <label className="admin-field">
        기획 의도
        <textarea
          rows={4}
          value={detail.planning || ""}
          onChange={(e) => setDetail({ planning: e.target.value })}
        />
      </label>
      <label className="admin-field">
        플레이 방식
        <textarea
          rows={4}
          value={detail.gameplay || ""}
          onChange={(e) => setDetail({ gameplay: e.target.value })}
        />
      </label>
      <SectionFields
        title="핵심 시스템"
        values={detail.systems || []}
        onChange={(systems) => setDetail({ systems })}
      />
      <SectionFields
        title="개발 및 제작"
        values={detail.development || []}
        onChange={(development) => setDetail({ development })}
      />
      <label className="admin-field">
        주요 특징 <small>한 줄에 하나씩</small>
        <textarea
          rows={3}
          value={(detail.features || []).join("\n")}
          onChange={(e) => setDetail({ features: e.target.value.split("\n") })}
        />
      </label>
      <PairFields
        title="출시·전시 이력"
        labels={["일정 또는 행사", "내용"]}
        values={(detail.milestones || []).map((m) => ({
          label: m.label,
          value: m.body,
        }))}
        multiline
        onChange={(values) =>
          setDetail({
            milestones: values.map((v) => ({ label: v.label, body: v.value })),
          })
        }
      />
      <AwardFields
        values={value.awards || []}
        onChange={(awards) => onChange({ ...value, awards })}
      />
    </>
  );
}
function PairFields({
  title,
  labels,
  values,
  onChange,
  multiline = false,
}: {
  title: string;
  labels: [string, string];
  values: Pair[];
  onChange: (value: Pair[]) => void;
  multiline?: boolean;
}) {
  return (
    <div className="admin-repeat">
      <div className="admin-repeat-heading">
        <h3>{title}</h3>
        <button
          type="button"
          className="admin-button admin-quiet"
          onClick={() => onChange([...values, { label: "", value: "" }])}
        >
          + 추가
        </button>
      </div>
      {values.map((pair, index) => (
        <div className="admin-repeat-item" key={index}>
          <label className="admin-field">
            <span className="sr-only">
              {title} {index + 1} {labels[0]}
            </span>
            <input
              required
              placeholder={labels[0]}
              value={pair.label}
              onChange={(e) =>
                onChange(
                  values.map((v, i) =>
                    i === index ? { ...v, label: e.target.value } : v,
                  ),
                )
              }
            />
          </label>
          <label className="admin-field">
            <span className="sr-only">
              {title} {index + 1} {labels[1]}
            </span>
            {multiline ? (
              <textarea
                required
                placeholder={labels[1]}
                rows={3}
                value={pair.value}
                onChange={(e) =>
                  onChange(
                    values.map((v, i) =>
                      i === index ? { ...v, value: e.target.value } : v,
                    ),
                  )
                }
              />
            ) : (
              <input
                required
                placeholder={labels[1]}
                value={pair.value}
                onChange={(e) =>
                  onChange(
                    values.map((v, i) =>
                      i === index ? { ...v, value: e.target.value } : v,
                    ),
                  )
                }
              />
            )}
          </label>
          <button
            type="button"
            className="admin-remove"
            aria-label={`${title} ${index + 1} 삭제`}
            onClick={() => onChange(values.filter((_, i) => i !== index))}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
function SectionFields({
  title,
  values,
  onChange,
}: {
  title: string;
  values: Section[];
  onChange: (value: Section[]) => void;
}) {
  return (
    <PairFields
      title={title}
      labels={["소제목", "내용"]}
      multiline
      values={values.map((v) => ({ label: v.title, value: v.body }))}
      onChange={(values) =>
        onChange(values.map((v) => ({ title: v.label, body: v.value })))
      }
    />
  );
}
function AwardFields({
  values,
  onChange,
}: {
  values: Award[];
  onChange: (value: Award[]) => void;
}) {
  return (
    <div className="admin-repeat">
      <div className="admin-repeat-heading">
        <h3>수상 기록</h3>
        <button
          type="button"
          className="admin-button admin-quiet"
          onClick={() =>
            onChange([
              ...values,
              { year: new Date().getFullYear(), award: "", event: "" },
            ])
          }
        >
          + 추가
        </button>
      </div>
      <p className="admin-help">
        수상 이력이 있으면 썸네일에 왕관이 자동 표시됩니다.
      </p>
      {values.map((award, index) => (
        <div className="admin-repeat-item" key={index}>
          <label className="admin-field">
            연도
            <input
              required
              type="number"
              min={2021}
              max={2200}
              value={award.year}
              onChange={(e) =>
                onChange(
                  values.map((v, i) =>
                    i === index ? { ...v, year: Number(e.target.value) } : v,
                  ),
                )
              }
            />
          </label>
          <label className="admin-field">
            상 이름
            <input
              required
              value={award.award}
              onChange={(e) =>
                onChange(
                  values.map((v, i) =>
                    i === index ? { ...v, award: e.target.value } : v,
                  ),
                )
              }
            />
          </label>
          <label className="admin-field">
            대회·행사
            <input
              required
              value={award.event}
              onChange={(e) =>
                onChange(
                  values.map((v, i) =>
                    i === index ? { ...v, event: e.target.value } : v,
                  ),
                )
              }
            />
          </label>
          <button
            type="button"
            className="admin-remove"
            aria-label={`수상 기록 ${index + 1} 삭제`}
            onClick={() => onChange(values.filter((_, i) => i !== index))}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
