import WebsitePage, { websiteMetadata } from '@/components/WebsitePage';

export const metadata = websiteMetadata('activity', '/activity');

export default function Page() {
  return <WebsitePage page="activity" />;
}
