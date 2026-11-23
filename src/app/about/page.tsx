import WebsitePage, { websiteMetadata } from '@/components/WebsitePage';

// Keep old bookmarks usable, including browsers that cached the old / → /about redirect.
export const metadata = websiteMetadata('home', '/');

export default function Page() {
  return <WebsitePage page="home" />;
}
