/* eslint-disable @next/next/no-img-element -- Authenticated draft images need the session cookie. */
import type { FormEvent } from "react";
import { adminImageURL } from "@/lib/admin/media-url";
import type { DescriptionBlock, Draft, ProjectGenre } from "@/lib/admin/types";
import type { AdminImageUpload, RecordEditorState } from "./editor-types";
import { ActivityFields, ProjectFields } from "./fields";
import { DescriptionEditor } from "./description-editor";

export function RecordEditor({
  editor,
  genres,
  busy,
  unsaved,
  onSave,
  onBack,
  onChange,
  onAddGenre,
  onUpload,
  onTrash,
}: {
  editor: RecordEditorState;
  genres: Record<string, string> | undefined;
  busy: boolean;
  unsaved: boolean;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  onBack: () => void;
  onChange: (value: Draft) => void;
  onAddGenre: (genre: ProjectGenre) => void;
  onUpload: AdminImageUpload;
  onTrash: () => void;
}) {
  const { draft } = editor;
  const blocks = editor.kind === "activity" ? draft.record.descriptionBlocks : draft.detail?.descriptionBlocks;
  function updateBlocks(descriptionBlocks: DescriptionBlock[]) {
    onChange(editor.kind === "activity"
      ? { ...draft, record: { ...draft.record, descriptionBlocks } }
      : { ...draft, detail: { introduction: "", ...draft.detail, descriptionBlocks } });
  }
  return (
    <form onSubmit={onSave} className="admin-editor">
      <div className="admin-editor-bar">
        <button
          type="button"
          className="admin-back"
          onClick={onBack}
        >
          ← 목록
        </button>
        <span>
          {unsaved
            ? "저장하지 않은 변경 사항"
            : editor.isNew
              ? "새 기록"
              : "저장된 작업본"}
        </span>
        <div>
          {!editor.isNew && !unsaved && (
            <a
              className="admin-button admin-secondary"
              target="_blank"
              rel="noopener noreferrer"
              href={`/admin/preview/${editor.kind}/${editor.id}`}
            >
              미리보기 ↗
            </a>
          )}
          <button
            className="admin-button admin-primary"
            disabled={busy || (!editor.isNew && !unsaved)}
          >
            {busy ? "저장 중…" : "작업본 저장"}
          </button>
        </div>
      </div>
      <div className="admin-editor-columns">
        <div className="admin-editor-fields">
          <fieldset disabled={busy}>
            <legend>기본 정보</legend>
            <label className="admin-field">
              제목
              <input
                required
                maxLength={200}
                value={editor.draft.record.title}
                onChange={(e) =>
                  onChange({
                    ...editor.draft,
                    record: {
                      ...editor.draft.record,
                      title: e.target.value,
                    },
                  })
                }
                placeholder={
                  editor.kind === "activity"
                    ? "예: 12기 개강총회"
                    : "예: 새로운 게임 제목"
                }
              />
            </label>
            <label className="admin-field">
              간단한 소개
              <textarea
                required={editor.kind === "project"}
                rows={3}
                maxLength={600}
                value={editor.draft.record.description}
                onChange={(e) =>
                  onChange({
                    ...editor.draft,
                    record: {
                      ...editor.draft.record,
                      description: e.target.value,
                    },
                  })
                }
                placeholder="목록에 표시할 소개를 작성하세요."
              />
            </label>
            <label className="admin-field">
              주소 ID
              <input
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                disabled={!editor.isNew}
                value={editor.draft.record.id}
                onChange={(e) =>
                  onChange({
                    ...editor.draft,
                    record: {
                      ...editor.draft.record,
                      id: e.target.value,
                    },
                  })
                }
              />
              <small>
                영문 소문자·숫자·하이픈. 저장 후에는 변경할 수 없습니다.
              </small>
            </label>
            {editor.kind === "activity" ? (
              <ActivityFields value={editor.draft} onChange={onChange} />
            ) : (
              <ProjectFields
                value={editor.draft}
                genres={{
                  ...genres,
                  ...Object.fromEntries(
                    editor.addedGenres.map(({ id, label }) => [id, label]),
                  ),
                }}
                onChange={onChange}
                onAddGenre={onAddGenre}
              />
            )}
          </fieldset>
          <DescriptionEditor blocks={blocks} busy={busy} onChange={updateBlocks} onUpload={onUpload} />
        </div>
        <aside className="admin-editor-aside">
          <fieldset disabled={busy}>
            <legend>썸네일</legend>
            <div className="admin-thumbnail">
              {editor.draft.record.image ? (
                <img
                  src={adminImageURL(editor.draft.record.image)}
                  alt="선택한 썸네일"
                />
              ) : (
                <span>기록의 첫 장면을 올려주세요.</span>
              )}
            </div>
            <label className="admin-upload">
              사진 선택
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file)
                    void onUpload(file, (result) => {
                      onChange({
                        ...editor.draft,
                        record: {
                          ...editor.draft.record,
                          image: result.image,
                          image_width: result.width,
                          image_height: result.height,
                        },
                      });
                    }, editor.draft.record.image);
                  e.target.value = "";
                }}
              />
            </label>
            <p className="admin-help">
              JPG · PNG · WebP / 최대 3MB
              <br />
              가로 사진을 권장합니다. 자동으로 용량을 줄여 저장합니다.
            </p>
          </fieldset>
          {editor.kind === "project" && editor.draft.record.video !== undefined && (
            <fieldset disabled={busy}>
              <legend>미리보기 영상</legend>
              {editor.draft.record.video ? (
                <button
                  type="button"
                  className="admin-button admin-secondary"
                  onClick={() => onChange({
                    ...editor.draft,
                    record: { ...editor.draft.record, video: null },
                  })}
                >
                  영상 연결 해제
                </button>
              ) : (
                <p className="admin-help">작업본을 저장하면 영상 연결이 해제됩니다.</p>
              )}
            </fieldset>
          )}
          <fieldset disabled={busy}>
            <legend>공개 설정</legend>
            <label className="admin-field">
              반영 후 상태
              <select
                value={editor.draft.visibility}
                onChange={(e) =>
                  onChange({
                    ...editor.draft,
                    visibility: e.target.value as Draft["visibility"],
                  })
                }
              >
                <option value="public">공개</option>
                <option value="hidden">비공개 보관</option>
              </select>
            </label>
            <p className="admin-help">
              작업본 저장은 사이트를 바꾸지 않습니다. 목록의 ‘공개
              반영’에서 확인 후 적용하세요.
            </p>
          </fieldset>
          {!editor.isNew && (
            <button
              type="button"
              className="admin-button admin-danger"
              disabled={busy}
              onClick={onTrash}
            >
              휴지통으로 이동
            </button>
          )}
        </aside>
      </div>
    </form>
  );
}
