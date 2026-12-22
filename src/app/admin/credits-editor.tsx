import type { Credit } from "@/lib/admin/types";

export function CreditsEditor({
  title,
  credits,
  disabled,
  onChange,
}: {
  title: string;
  credits: Credit[];
  disabled: boolean;
  onChange: (credits: Credit[]) => void;
}) {
  function update(index: number, field: keyof Credit, value: string) {
    onChange(credits.map((credit, position) =>
      position === index ? { ...credit, [field]: value } : credit,
    ));
  }

  return (
    <fieldset disabled={disabled}>
      <legend>{title}</legend>
      <div className="admin-repeat-heading">
        <button
          type="button"
          className="admin-button admin-secondary"
          onClick={() => onChange([...credits, { name: "", url: "" }])}
        >
          + 이름 추가
        </button>
      </div>
      {credits.length === 0 && <p className="admin-help">등록된 크레딧이 없습니다.</p>}
      {credits.map((credit, index) => (
        <div className="admin-repeat-item" key={index}>
          <button
            type="button"
            className="admin-remove"
            aria-label={`${title} ${index + 1}번 삭제`}
            onClick={() => onChange(credits.filter((_, position) => position !== index))}
          >
            ×
          </button>
          <div className="admin-field-row">
            <label className="admin-field">
              이름
              <input required maxLength={200} value={credit.name} onChange={(event) => update(index, "name", event.target.value)} />
            </label>
            <label className="admin-field">
              링크 (선택)
              <input type="url" placeholder="https://" maxLength={2000} value={credit.url} onChange={(event) => update(index, "url", event.target.value)} />
            </label>
          </div>
        </div>
      ))}
    </fieldset>
  );
}
