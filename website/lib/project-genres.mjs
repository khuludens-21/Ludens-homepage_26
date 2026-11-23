import { z } from "zod";
import { categoryLabels } from "../../public/site-markup.mjs";

const genreDefinitions = z.array(
  z.object({
    id: z.string().max(60).refine((id) =>
      Object.hasOwn(categoryLabels, id) || /^custom-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id),
    ),
    label: z.string().trim().min(1).max(40),
  }),
);
const labelsFrom = (genres) =>
  Object.fromEntries(genres.map(({ id, label }) => [id, label]));

export function projectGenreLabels(settings = {}, changes = []) {
  return {
    ...categoryLabels,
    ...labelsFrom(settings.project_genres ?? []),
    ...labelsFrom(changes),
  };
}

export function parseProjectGenres(input, existing = categoryLabels) {
  const result = genreDefinitions.safeParse(input);
  if (!result.success)
    throw new Error("장르의 입력 형식을 확인하세요. 이름은 1자 이상 40자 이하입니다.");
  if (new Set(result.data.map(({ id }) => id)).size !== result.data.length)
    throw new Error("이미 등록된 프로젝트 장르입니다.");
  const key = (label) =>
    label.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
  const labels = Object.values({ ...existing, ...labelsFrom(result.data) });
  if (new Set(labels.map(key)).size !== labels.length)
    throw new Error("이미 등록된 프로젝트 장르입니다.");
  return result.data;
}

export function mergeProjectGenres(previous = [], changes = []) {
  return [
    ...new Map([...previous, ...changes].map((genre) => [genre.id, genre])).values(),
  ];
}
