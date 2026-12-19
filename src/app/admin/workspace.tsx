"use client";
/* eslint-disable @next/next/no-img-element -- Authenticated draft images need the session cookie. */
import { useCallback, useEffect, useRef, useState } from "react";
import { HomePhotosEditor } from "./home-photos-editor";
import { RecordEditor } from "./record-editor";
import type { AdminImageUpload, RecordEditorState } from "./editor-types";
import { SiteInfoEditor, siteInfoSections, type SiteInfoSection } from "./site-info-editor";
import { descriptionImages } from "../../../public/detail-content.mjs";
import { adminImageURL } from "@/lib/admin/media-url";
import type {
  AdminInfo,
  Draft,
  Entry,
  HeroImage,
  Kind,
  ProjectGenre,
  SiteInfo,
  Workspace,
  WorkspaceConflict,
} from "@/lib/admin/types";

const categoryLabels: Record<string, string> = {
  seminar: "세미나",
  study: "스터디",
  event: "행사",
  community: "친목활동",
  academic: "학술활동",
  other: "기타",
};
const dirtyEntry = (item: Entry) => item.pending;
async function api(url: string, body?: unknown) {
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : {},
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "요청을 완료하지 못했습니다.");
  return result;
}
const emptyDraft = (kind: Kind): Draft => ({
  visibility: "public",
  record: {
    id: `${kind}-${Date.now().toString(36)}`,
    title: "",
    description: "",
    image: "",
    image_width: 1600,
    image_height: 900,
    ...(kind === "project"
      ? { categories: ["action"], tags: [], links: {} }
      : {
          categoryId: "seminar",
          generationNumbers: [11],
          dateStart: new Date().toLocaleDateString("sv-SE"),
          dateEnd: null,
          externalLinks: [],
        }),
  },
  ...(kind === "project"
    ? {
        detail: {
          introduction: "",
          facts: [],
          systems: [],
          development: [],
          milestones: [],
          features: [],
        },
        awards: [],
      }
    : {}),
});

export default function AdminWorkspace({
  info,
  logout,
}: {
  info: AdminInfo;
  logout: () => Promise<void>;
}) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null),
    [kind, setKind] = useState<Kind>("activity"),
    [trash, setTrash] = useState(false),
    [query, setQuery] = useState("");
  const [editor, setEditor] = useState<RecordEditorState | null>(null),
    [heroEditor, setHeroEditor] = useState<HeroImage[] | null>(null),
    [photoArea, setPhotoArea] = useState<"hero" | "join">("hero"),
    [genreEditor, setGenreEditor] = useState<Record<string, string> | null>(null),
    [siteInfoEditor, setSiteInfoEditor] = useState<SiteInfo | null>(null),
    [siteInfoSection, setSiteInfoSection] = useState<SiteInfoSection>("general"),
    [unsaved, setUnsaved] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const [confirm, setConfirm] = useState<
    "publish" | "trash" | "discard" | "reset-site-info" | "reset-conflict" | null
  >(null);
  const [conflictToReset, setConflictToReset] = useState<WorkspaceConflict | null>(null);
  const [editorVersion, setEditorVersion] = useState(0);
  const pendingAction = useRef<(() => void) | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pendingUploads = useRef(new Set<string>());
  const uploadSession = useRef<string | null>(null);
  function editorUploadSession() {
    return uploadSession.current ??= crypto.randomUUID();
  }
  const refresh = useCallback(async () => {
    setError("");
    try {
      setWorkspace(await api("/api/admin/workspace"));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (unsaved) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [unsaved]);
  useEffect(() => {
    if (confirm) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [confirm]);
  function navigate(action: () => void) {
    if (busy) return;
    if (unsaved) {
      pendingAction.current = action;
      setConfirm("discard");
    } else action();
  }
  function open(item?: Entry) {
    if (busy) return;
    setEditorVersion((version) => version + 1);
    setEditor(
      item
        ? {
            kind: item.kind,
            id: item.id,
            draft: structuredClone(item.draft),
            isNew: false,
            addedGenres: [],
          }
        : {
            kind,
            id: "",
            draft: emptyDraft(kind),
            isNew: true,
            addedGenres: [],
          },
    );
    setUnsaved(false);
    setError("");
    setMessage("");
  }
  function update(value: Draft) {
    setEditor((current) => (current ? { ...current, draft: value } : current));
    setUnsaved(true);
  }
  function openSiteInfo(section: SiteInfoSection = "general") {
    if (!workspace) return;
    setSiteInfoEditor(structuredClone(workspace.siteInfo));
    setSiteInfoSection(section);
    setTrash(false);
    setEditor(null);
    setHeroEditor(null);
    setGenreEditor(null);
    setError("");
    setMessage("");
  }
  function switchSiteInfoSection(section: SiteInfoSection) {
    if (busy) return;
    if (!siteInfoEditor) {
      navigate(() => openSiteInfo(section));
      return;
    }
    if (siteInfoSection === section) return;
    setSiteInfoSection(section);
    setError("");
    setMessage("");
  }
  function openHomePhotos(area: "hero" | "join" = "hero") {
    if (!workspace) return;
    setPhotoArea(area);
    setHeroEditor(structuredClone(area === "hero" ? workspace.heroImages : workspace.joinImages));
    setTrash(false);
    setEditor(null);
    setGenreEditor(null);
    setSiteInfoEditor(null);
    setError("");
    setMessage("");
  }
  function openHeldDraft({ key, missingMedia }: WorkspaceConflict) {
    if (key === "site-info") {
      if (!missingMedia?.length) return switchSiteInfoSection("general");
      const hasMissingSponsorLogo = workspace?.siteInfo.sponsors.some(
        (sponsor) => missingMedia.includes(sponsor.web_image),
      );
      return switchSiteInfoSection(hasMissingSponsorLogo ? "sponsors" : "logos");
    }
    navigate(() => {
      if (key === "hero-images" || key === "join-images") {
        openHomePhotos(key === "hero-images" ? "hero" : "join");
        return;
      }
      const item = workspace?.items.find((item) => !item.deleted && `${item.kind}:${item.id}` === key);
      if (!item) return;
      setKind(item.kind);
      setTrash(false);
      setHeroEditor(null);
      setGenreEditor(null);
      setSiteInfoEditor(null);
      open(item);
    });
  }
  function confirmPublication() {
    navigate(() => {
      setGenreEditor(null);
      if (unsaved && workspace) {
        if (heroEditor) setHeroEditor(structuredClone(photoArea === "hero" ? workspace.heroImages : workspace.joinImages));
        if (siteInfoEditor) setSiteInfoEditor(structuredClone(workspace.siteInfo));
        if (editor) {
          const saved = workspace.items.find((item) =>
            !item.deleted && item.kind === editor.kind && item.id === editor.id,
          );
          if (saved) open(saved);
          else setEditor(null);
        }
      }
      setConfirm("publish");
    });
  }
  function addProjectGenre(genre: ProjectGenre) {
    setEditor(
      (current) =>
        current && {
          ...current,
          addedGenres: [...current.addedGenres, genre],
          draft: {
            ...current.draft,
            record: {
              ...current.draft.record,
              categories: [...(current.draft.record.categories ?? []), genre.id],
            },
          },
        },
    );
    setUnsaved(true);
  }
  async function mutation(
    action: string,
    fields: Record<string, unknown> = {},
  ) {
    if (!workspace || busy) return null;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await api("/api/admin/workspace", {
        revision: workspace.revision,
        uploadSession: editorUploadSession(),
        action,
        ...fields,
      });
      setWorkspace(result.workspace);
      setMessage(result.message);
      return result.workspace as Workspace;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editor) return;
    const success = await mutation("save", {
      item: {
        create: editor.isNew,
        kind: editor.kind,
        id: editor.draft.record.id,
        ...editor.draft,
        ...(editor.kind === "project" && editor.draft.record.video === null &&
          { removePreviewVideo: true }),
        ...(editor.addedGenres.length && { addedGenres: editor.addedGenres }),
      },
    });
    if (success) {
      const saved = success.items.find((item) =>
        item.kind === editor.kind && item.id === editor.draft.record.id,
      );
      setEditor({
        ...editor,
        id: editor.draft.record.id,
        draft: saved ? structuredClone(saved.draft) : editor.draft,
        isNew: false,
        addedGenres: [],
      });
      pendingUploads.current.clear();
      setUnsaved(false);
    }
  }
  async function upload(
    file: File,
    onUploaded: Parameters<AdminImageUpload>[1],
    replaces?: string,
    format?: "ai",
  ) {
    if (!workspace || busy) return;
    const fileLabel = format === "ai" ? "AI 파일" : "이미지";
    setBusy(true);
    setError("");
    try {
      if (file.size > 3 * 1024 * 1024)
        throw new Error(`${fileLabel} 크기는 3MB 이하여야 합니다.`);
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error(`${fileLabel}을 읽지 못했습니다.`));
        reader.readAsDataURL(file);
      });
      const images = editor ? [
        editor.draft.record.image,
        ...descriptionImages(editor.draft.record.descriptionBlocks),
        ...descriptionImages(editor.draft.detail?.descriptionBlocks),
      ]
        : heroEditor ? heroEditor.map(({ image }) => image)
        : [
          ...(siteInfoEditor?.sponsors ?? []).map(({ web_image }) => web_image),
          ...(siteInfoEditor?.logos ?? []).flatMap(({ file, preview }) => preview ? [file, preview] : [file]),
        ];
      const replaceIndex = replaces ? images.indexOf(replaces) : -1;
      const keepImages = new Set(images.filter((image, index) => image && index !== replaceIndex));
      const result = await api("/api/admin/upload", {
        revision: workspace.revision,
        data,
        format,
        keepImages: [...keepImages],
        uploadSession: editorUploadSession(),
      });
      setWorkspace({ ...workspace, revision: result.revision });
      for (const image of pendingUploads.current)
        if (!keepImages.has(image)) pendingUploads.current.delete(image);
      pendingUploads.current.add(result.image);
      onUploaded(result);
      setMessage("업로드를 완료했습니다. 작업본 저장을 눌러 적용하세요.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function updateHero(index: number, patch: Partial<HeroImage>) {
    setHeroEditor(
      (current) =>
        current?.map((photo, i) =>
          i === index ? { ...photo, ...patch } : photo,
        ) ?? null,
    );
    setUnsaved(true);
  }
  function addHero(image: string) {
    setHeroEditor((current) => current && [...current, { image, alt: "" }]);
    setUnsaved(true);
  }
  async function saveHero(e: React.FormEvent) {
    e.preventDefault();
    if (!heroEditor || !unsaved) return;
    if (await mutation(`save-${photoArea}-images`, { images: heroEditor })) {
      pendingUploads.current.clear();
      setUnsaved(false);
    }
  }
  async function saveSiteInfo(e: React.FormEvent) {
    e.preventDefault();
    if (!siteInfoEditor || !unsaved || busy || workspace?.publishedSiteInfo) return;
    if (siteInfoEditor.sponsors.some((sponsor) => !sponsor.web_image)) {
      setSiteInfoSection("sponsors");
      setError("모든 후원사의 로고를 추가하세요.");
      return;
    }
    const saved = await mutation("save-site-info", { siteInfo: siteInfoEditor });
    if (saved) {
      setSiteInfoEditor(structuredClone(saved.siteInfo));
      pendingUploads.current.clear();
      setUnsaved(false);
    }
  }
  function updateGenreName(id: string, label: string) {
    if (!genreEditor || !workspace) return;
    const names = { ...genreEditor, [id]: label };
    setGenreEditor(names);
    setUnsaved(
      Object.entries(names).some(
        ([key, name]) => name.trim() !== workspace.projectGenres[key],
      ),
    );
  }
  async function saveGenreNames(e: React.FormEvent) {
    e.preventDefault();
    if (!genreEditor || !workspace || !unsaved) return;
    const genres = Object.entries(genreEditor)
      .filter(([id, label]) => label.trim() !== workspace.projectGenres[id])
      .map(([id, label]) => ({ id, label }));
    if (await mutation("save-project-genres", { genres })) {
      setGenreEditor(null);
      setUnsaved(false);
    }
  }
  const items =
    workspace?.items.filter(
      (item) =>
        item.kind === kind &&
        item.deleted === trash &&
        `${item.draft.record.title} ${item.draft.record.description}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    ) || [];
  const conflicts = workspace?.conflicts ?? [];
  const conflictKeys = new Set(conflicts.map(({ key }) => key));
  const pending = workspace?.items.filter((item) =>
    dirtyEntry(item) && !conflictKeys.has(`${item.kind}:${item.id}`),
  ) || [];
  const publishedSiteInfo = workspace?.publishedSiteInfo ?? null;
  const publishableCount = workspace?.publishable ?? 0;
  return (
    <div className="admin-shell">
      <header className="admin-header">
        <a href="/admin" className="admin-wordmark">
          LUDENS <span>관리자</span>
        </a>
        <div className="admin-header-actions">
          <a href="/" target="_blank" rel="noopener noreferrer">
            사이트 보기 ↗
          </a>
          <span>{info.name}</span>
          <form action={logout}>
            <button className="admin-button admin-quiet">로그아웃</button>
          </form>
        </div>
      </header>
      <div className="admin-layout">
        <aside className="admin-sidebar">
          <p className="admin-nav-label">콘텐츠</p>
          {(["activity", "project"] as Kind[]).map((value) => (
            <button
              key={value}
              className={
                kind === value && !trash && !heroEditor && !siteInfoEditor ? "is-active" : ""
              }
              onClick={() =>
                navigate(() => {
                  setKind(value);
                  setTrash(false);
                  setEditor(null);
                  setHeroEditor(null);
                  setGenreEditor(null);
                  setSiteInfoEditor(null);
                })
              }
            >
              <span aria-hidden="true">{value === "activity" ? "▤" : "▦"}</span>
              {value === "activity" ? "활동 기록" : "포트폴리오"}
              <small>
                {workspace?.items.filter(
                  (item) => item.kind === value && !item.deleted,
                ).length || "—"}
              </small>
            </button>
          ))}
          <button
            className={heroEditor ? "is-active" : ""}
            disabled={!workspace}
            onClick={() => navigate(() => openHomePhotos())}
          >
            <span aria-hidden="true">▧</span>홈 화면 사진
          </button>
          {(Object.keys(siteInfoSections) as SiteInfoSection[]).map((section) => {
            const active = siteInfoEditor !== null && siteInfoSection === section;
            const { label, icon } = siteInfoSections[section];
            return (
              <button
                key={section}
                className={active ? "is-active" : ""}
                aria-current={active ? "page" : undefined}
                disabled={!workspace || busy}
                onClick={() => switchSiteInfoSection(section)}
              >
                <span aria-hidden="true">{icon}</span>{label}
              </button>
            );
          })}
          <button
            className={trash ? "is-active" : ""}
            onClick={() =>
              navigate(() => {
                setTrash(true);
                setEditor(null);
                setHeroEditor(null);
                setGenreEditor(null);
                setSiteInfoEditor(null);
              })
            }
          >
            <span aria-hidden="true">↺</span>휴지통
          </button>
        </aside>
        <main className="admin-main" id="admin-main">
          <div className="admin-page-heading">
            <div>
              <h1>
                {siteInfoEditor
                  ? siteInfoSections[siteInfoSection].label
                  : genreEditor
                  ? "프로젝트 장르 편집"
                  : heroEditor
                    ? "홈 화면 사진"
                    : trash
                      ? "휴지통"
                      : kind === "activity"
                        ? "활동"
                        : "프로젝트"}
              </h1>
              {trash && <p>삭제한 항목은 복원할 수 있습니다.</p>}
            </div>
            <div className="admin-heading-actions">
              {!trash && !heroEditor && !genreEditor && !siteInfoEditor && (
                <button
                  className="admin-button admin-primary"
                  disabled={busy || !workspace}
                  onClick={() => navigate(() => open())}
                >
                  + {kind === "activity" ? "활동" : "프로젝트"} 추가
                </button>
              )}
              {kind === "project" && !trash && !editor && !heroEditor && !genreEditor && !siteInfoEditor && (
                <button
                  className="admin-button admin-secondary"
                  disabled={busy || !workspace}
                  onClick={() => {
                    if (!workspace) return;
                    setGenreEditor({ ...workspace.projectGenres });
                    setError("");
                    setMessage("");
                  }}
                >
                  장르 편집
                </button>
              )}
              <button
                className="admin-button admin-secondary"
                disabled={
                  busy || !publishableCount || !info.githubConfigured
                }
                onClick={confirmPublication}
              >
                공개 반영 {publishableCount > 0 && <span>{publishableCount}</span>}
              </button>
            </div>
          </div>
          {error && (
            <div className="admin-alert admin-error" role="alert">
              {error}{" "}
              <button
                disabled={busy}
                onClick={() =>
                  navigate(() => {
                    setEditor(null);
                    setHeroEditor(null);
                    setGenreEditor(null);
                    setSiteInfoEditor(null);
                    void refresh();
                  })
                }
              >
                목록 다시 불러오기
              </button>
            </div>
          )}
          {message && (
            <div className="admin-alert admin-success" role="status">
              {message}
            </div>
          )}
          {publishedSiteInfo && !siteInfoEditor && (
            <div className="admin-alert admin-error" role="status">
              사이트 정보 공개본이 변경됐습니다.{" "}
              <button disabled={busy} onClick={() => navigate(openSiteInfo)}>
                사이트 정보 열기
              </button>
            </div>
          )}
          {conflicts.length > 0 && (
            <section className="admin-alert admin-error admin-workspace-conflicts" aria-label="공개 반영 대기">
              <p>다음 작업본은 확인이 필요합니다.</p>
              <ul>
                {conflicts.map((conflict) => (
                  <li key={conflict.key}>
                    <div>
                      <strong>{conflict.title}</strong>
                      <small>
                        {conflict.missingMedia
                          ? `파일을 찾을 수 없습니다. ${conflict.missingMedia.join(", ")}`
                          : "최신 공개본과 충돌합니다."}
                      </small>
                    </div>
                    <div className="admin-heading-actions">
                      {conflict.missingMedia && (
                        <button
                          className="admin-button admin-secondary"
                          disabled={busy}
                          onClick={() => openHeldDraft(conflict)}
                        >
                          <span className="sr-only">{conflict.title} </span>작업본 열기
                        </button>
                      )}
                      <button
                        className="admin-button admin-secondary"
                        disabled={busy}
                        onClick={() => {
                          setConflictToReset(conflict);
                          setConfirm("reset-conflict");
                        }}
                      >
                        <span className="sr-only">{conflict.title} </span>최신 공개본으로 되돌리기
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {siteInfoEditor ? (
            <SiteInfoEditor
              section={siteInfoSection}
              value={siteInfoEditor}
              busy={busy}
              unsaved={unsaved}
              published={publishedSiteInfo}
              onReset={() => setConfirm("reset-site-info")}
              onChange={(value) => {
                setSiteInfoEditor(value);
                setUnsaved(true);
              }}
              onSave={saveSiteInfo}
              onUpload={upload}
              onUploadLogo={(file, onUploaded) => upload(file, onUploaded, undefined, "ai")}
            />
          ) : genreEditor ? (
            <form className="admin-editor" onSubmit={saveGenreNames}>
              <div className="admin-editor-bar">
                <button
                  type="button"
                  className="admin-back"
                  disabled={busy}
                  onClick={() => navigate(() => setGenreEditor(null))}
                >
                  ← 목록
                </button>
                <div>
                  <button
                    className="admin-button admin-primary"
                    disabled={busy || !unsaved}
                  >
                    작업본 저장
                  </button>
                </div>
              </div>
              <fieldset
                className="admin-genre-editor admin-field-row"
                disabled={busy}
              >
                {Object.entries(genreEditor).map(([id, label]) => (
                  <label className="admin-field" key={id}>
                    {workspace?.projectGenres[id]}
                    <input
                      required
                      maxLength={40}
                      value={label}
                      onChange={(e) => updateGenreName(id, e.target.value)}
                    />
                  </label>
                ))}
              </fieldset>
            </form>
          ) : heroEditor ? (
            <HomePhotosEditor
              area={photoArea}
              photos={heroEditor}
              limit={workspace?.heroImageLimit ?? 0}
              busy={busy}
              unsaved={unsaved}
              onSave={saveHero}
              onUpload={upload}
              onAdd={addHero}
              onUpdate={updateHero}
              onSelectArea={(area) => navigate(() => openHomePhotos(area))}
            />
          ) : editor ? (
            <RecordEditor
              key={editorVersion}
              editor={editor}
              genres={workspace?.projectGenres}
              busy={busy}
              unsaved={unsaved}
              onSave={save}
              onBack={() => navigate(() => {
                setEditor(null);
                setUnsaved(false);
              })}
              onChange={update}
              onAddGenre={addProjectGenre}
              onUpload={upload}
              onTrash={() => setConfirm("trash")}
            />
          ) : (
            <>
              <div className="admin-list-tools">
                <div className="admin-tabs">
                  {trash &&
                    (["activity", "project"] as Kind[]).map((value) => (
                      <button
                        key={value}
                        onClick={() => setKind(value)}
                        aria-pressed={kind === value}
                      >
                        {value === "activity" ? "활동" : "프로젝트"}
                      </button>
                    ))}
                  <span>
                    {items.length}개 {trash ? "보관됨" : "기록"}
                  </span>
                </div>
                <label className="admin-search">
                  <span className="sr-only">관리 콘텐츠 검색</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="제목이나 내용으로 검색"
                  />
                  <span aria-hidden="true">⌕</span>
                </label>
              </div>
              {!workspace && !error ? (
                <div className="admin-empty" role="status">
                  기록을 불러오는 중…
                </div>
              ) : items.length ? (
                <div className="admin-content-grid">
                  {items.map((item) => (
                    <article
                      className="admin-content-card"
                      key={`${item.kind}:${item.id}`}
                    >
                      <button
                        className="admin-card-open"
                        disabled={busy || trash}
                        onClick={() => open(item)}
                        aria-label={`${item.draft.record.title} 수정`}
                      >
                        <div className="admin-card-media">
                          <img
                            src={adminImageURL(item.draft.record.image)}
                            alt=""
                            loading="lazy"
                          />
                          <span
                            className={`admin-badge ${dirtyEntry(item) ? "pending" : ""}`}
                          >
                            {trash
                              ? "휴지통"
                              : dirtyEntry(item)
                                ? item.published
                                  ? "수정 중"
                                  : "새 작업본"
                                : item.published
                                  ? "공개됨"
                                  : "비공개"}
                          </span>
                        </div>
                        <div className="admin-card-copy">
                          <p>
                            {item.kind === "activity"
                              ? categoryLabels[
                                  item.draft.record.categoryId || "other"
                                ]
                              : (item.draft.record.categories || [])
                                  .map((c) => workspace?.projectGenres[c] ?? c)
                                  .join(" · ")}
                            {item.kind === "activity" &&
                              ` · ${(item.draft.record.generationNumbers || []).map((n) => n + "기").join(", ")}`}
                          </p>
                          <h2>{item.draft.record.title}</h2>
                          <p>
                            {item.kind === "activity"
                              ? item.draft.record.dateStart
                              : item.draft.record.description}
                          </p>
                        </div>
                      </button>
                      <div className="admin-card-footer">
                        {trash ? (
                          <>
                            <small>
                              {item.published
                                ? "삭제 반영 대기"
                                : "공개 사이트에서 제외됨"}
                            </small>
                            <button
                              className="admin-button admin-quiet"
                              disabled={busy}
                              onClick={() =>
                                void mutation("restore", {
                                  kind: item.kind,
                                  id: item.id,
                                })
                              }
                            >
                              복원 ↺
                            </button>
                          </>
                        ) : (
                          <>
                            <small>
                              {dirtyEntry(item)
                                ? "반영 전 미리보기를 확인하세요"
                                : "현재 공개 상태와 일치합니다"}
                            </small>
                            <button
                              className="admin-button admin-quiet"
                              onClick={() => open(item)}
                            >
                              수정 →
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="admin-empty">
                  <span aria-hidden="true">✦</span>
                  <h2>
                    {query
                      ? "검색 결과가 없습니다"
                      : trash
                        ? "휴지통이 비어 있습니다"
                        : "첫 기록을 기다립니다"}
                  </h2>
                  <p>
                    {query
                      ? "다른 검색어를 입력해보세요."
                      : "새로운 이야기를 추가해보세요."}
                  </p>
                </div>
              )}
            </>
          )}
        </main>
      </div>
      <dialog
        ref={dialogRef}
        className="admin-confirm"
        onCancel={() => setConfirm(null)}
      >
        <p className="admin-kicker">
          {confirm === "publish" ? "PUBLISH" : "CONFIRM"}
        </p>
        <h2>
          {confirm === "publish"
            ? "변경 사항을 반영할까요?"
            : confirm === "trash"
              ? "휴지통으로 옮길까요?"
              : confirm === "reset-site-info"
                ? "사이트 설정 작업본을 되돌릴까요?"
                : confirm === "reset-conflict"
                  ? "선택한 작업본을 되돌릴까요?"
                : "저장하지 않고 이동할까요?"}
        </h2>
        <p>
          {confirm === "publish"
            ? publishedSiteInfo || conflicts.length
              ? "아래 변경을 반영합니다. 확인이 필요한 작업본은 보관됩니다."
              : "아래 변경을 반영합니다. 배포가 완료되면 방문객에게 표시됩니다."
            : confirm === "trash"
              ? "휴지통에서 복원할 수 있습니다. 공개된 항목은 ‘공개 반영’ 후 사이트에서 내려갑니다."
              : confirm === "reset-site-info"
                ? "사이트 정보, 후원, 로고의 저장된 변경을 되돌리고 최신 공개본을 불러옵니다."
                : confirm === "reset-conflict"
                  ? `‘${conflictToReset?.title}’ 작업본을 지우고 최신 공개본을 불러옵니다. 이 항목의 저장 전 수정도 함께 사라집니다.`
                : "아직 저장하지 않은 수정 내용은 사라집니다."}
        </p>
        {confirm === "publish" && (
          <ul>
            {workspace?.heroImagesPending && !conflictKeys.has("hero-images") && (
              <li>
                <span>수정</span>홈 상단 사진
              </li>
            )}
            {workspace?.joinImagesPending && !conflictKeys.has("join-images") && (
              <li>
                <span>수정</span>홈 하단 지원 사진
              </li>
            )}
            {workspace?.projectGenresPending && !conflictKeys.has("project-genres") && (
              <li>
                <span>변경</span>프로젝트 장르
              </li>
            )}
            {workspace?.siteInfoPending && !publishedSiteInfo && !conflictKeys.has("site-info") && (
              <li>
                <span>수정</span>사이트 설정 (사이트 정보·후원·로고)
              </li>
            )}
            {pending.map((item) => (
              <li key={`${item.kind}:${item.id}`}>
                <span>
                  {item.deleted
                    ? "삭제"
                    : item.draft.visibility === "hidden"
                      ? "비공개"
                      : item.published
                        ? "수정"
                        : "추가"}
                </span>
                {item.draft.record.title}
              </li>
            ))}
          </ul>
        )}
        <div>
          <button
            className="admin-button admin-secondary"
            disabled={busy}
            onClick={() => setConfirm(null)}
          >
            취소
          </button>
          <button
            className="admin-button admin-primary"
            disabled={busy}
            onClick={async () => {
              if (confirm === "discard") {
                const action = pendingAction.current;
                pendingAction.current = null;
                const images = [...pendingUploads.current];
                if (images.length) await mutation("discard-uploads", { images });
                pendingUploads.current.clear();
                setUnsaved(false);
                setConfirm(null);
                action?.();
              } else if (confirm === "trash" && editor) {
                if (
                  await mutation("trash", { kind: editor.kind, id: editor.id })
                ) {
                  pendingUploads.current.clear();
                  setEditor(null);
                  setUnsaved(false);
                  setConfirm(null);
                }
              } else if (confirm === "publish") {
                await mutation("publish");
                setConfirm(null);
              } else if (confirm === "reset-site-info") {
                const saved = await mutation("discard-site-info");
                if (saved) {
                  pendingUploads.current.clear();
                  setSiteInfoEditor(structuredClone(saved.siteInfo));
                  setUnsaved(false);
                }
                setConfirm(null);
              } else if (confirm === "reset-conflict" && conflictToReset) {
                const { key } = conflictToReset;
                const resettingEditor =
                  (key === `${photoArea}-images` && heroEditor) ||
                  (key === "site-info" && siteInfoEditor) ||
                  (editor && key === `${editor.kind}:${editor.id}`);
                const images = resettingEditor ? [...pendingUploads.current] : [];
                const saved = await mutation("discard-conflict", { key, images });
                if (saved && resettingEditor) pendingUploads.current.clear();
                if (saved && key === `${photoArea}-images` && heroEditor) {
                  setHeroEditor(structuredClone(photoArea === "hero" ? saved.heroImages : saved.joinImages));
                  setUnsaved(false);
                } else if (saved && key === "project-genres" && genreEditor) {
                  setGenreEditor({ ...saved.projectGenres });
                  setUnsaved(false);
                } else if (saved && key === "site-info" && siteInfoEditor) {
                  setSiteInfoEditor(structuredClone(saved.siteInfo));
                  setUnsaved(false);
                } else if (saved && editor && key === `${editor.kind}:${editor.id}`) {
                  const item = saved.items.find((item) => key === `${item.kind}:${item.id}`);
                  if (item) open(item);
                  else {
                    setEditor(null);
                    setUnsaved(false);
                  }
                }
                setConfirm(null);
                setConflictToReset(null);
              }
            }}
          >
            {busy
              ? "처리 중…"
              : confirm === "publish"
                ? "공개 데이터 반영"
                : confirm === "trash"
                  ? "휴지통으로 이동"
                  : confirm === "reset-site-info" || confirm === "reset-conflict"
                    ? "작업본 되돌리기"
                    : "이동"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
