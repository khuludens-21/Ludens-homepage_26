import type { Draft, Kind, ProjectGenre } from "@/lib/admin/types";

export type AdminImageUpload = (
  file: File,
  done: (image: { image: string; width: number; height: number }) => void,
  replaces?: string,
) => Promise<void>;

export type RecordEditorState = {
  kind: Kind;
  id: string;
  draft: Draft;
  isNew: boolean;
  addedGenres: ProjectGenre[];
};
