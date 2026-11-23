import WebsitePage, { websiteMetadata } from '@/components/WebsitePage';

export const metadata = websiteMetadata('sponsor', '/sponsor');

export default function Page() {
  return <WebsitePage page="sponsor" />;
}
