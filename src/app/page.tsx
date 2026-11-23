import WebsitePage, { websiteMetadata } from '@/components/WebsitePage';

export const metadata = websiteMetadata('home', '/');

export default function Page() {
  return <WebsitePage page="home" />;
}
