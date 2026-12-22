export type Kind = "activity" | "project";
export type Pair = { label: string; value: string };
export type Section = { title: string; body: string };
export type Award = { year: number; award: string; event: string };
export type DescriptionBlock =
  | { type: "text"; text: string }
  | { type: "image"; image: string; alt: string; image_width: number; image_height: number }
  | { type: "youtube"; url: string };
export type RecordData = {
  id: string;
  title: string;
  description: string;
  descriptionBlocks?: DescriptionBlock[];
  image: string;
  image_width?: number;
  image_height?: number;
  video?: string | null;
  categoryId?: string;
  generationNumbers?: number[];
  dateStart?: string;
  dateEnd?: string | null;
  externalLinks?: { label: string; url: string }[];
  categories?: string[];
  tags?: string[];
  links?: Record<string, string>;
};
export type Detail = {
  introduction: string;
  descriptionBlocks?: DescriptionBlock[];
  planning?: string;
  gameplay?: string;
  features?: string[];
  facts?: Pair[];
  systems?: Section[];
  development?: Section[];
  milestones?: { label: string; body: string }[];
};
export type Draft = {
  visibility: "public" | "hidden";
  record: RecordData;
  detail?: Detail;
  awards?: Award[];
};
export type Entry = {
  kind: Kind;
  id: string;
  draft: Draft;
  published: Draft | null;
  deleted: boolean;
  pending: boolean;
  updatedAt?: string;
};
export type HeroImage = { image: string; alt: string; position?: string };
export type ProjectGenre = { id: string; label: string };
export type Sponsor = {
  id: string;
  name: string;
  url: string;
  web_image: string;
  width: number;
  height: number;
  suggested_surface: "light" | "dark";
};
export type BrandLogo = {
  id: string;
  name: string;
  file: string;
  filename: string;
  preview?: string;
  surface: "light" | "dark";
};
export type Credit = { name: string; url: string };
export type SiteInfo = {
  president: Credit;
  email: string;
  sponsors: Sponsor[];
  applicationURL: string;
  homeStats: { label: string; value: string }[];
  logos: BrandLogo[];
  brandColors: string[];
  logoDesignCredits: Credit[];
  siteCredits: Credit[];
};
export type WorkspaceConflict = { key: string; title: string; missingMedia?: string[] };
export type Workspace = {
  revision: string;
  items: Entry[];
  pending: number;
  publishable: number;
  conflicts: WorkspaceConflict[];
  heroImages: HeroImage[];
  heroImagesPending: boolean;
  joinImages: HeroImage[];
  joinImagesPending: boolean;
  heroImageLimit: number;
  projectGenres: Record<string, string>;
  projectGenresPending: boolean;
  siteInfo: SiteInfo;
  siteInfoPending: boolean;
  publishedSiteInfo: SiteInfo | null;
  lastPublishedAt: string | null;
};
export type AdminInfo = {
  name?: string | null;
  githubConfigured: boolean;
};
