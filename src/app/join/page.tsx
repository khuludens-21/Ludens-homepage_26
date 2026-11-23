import WebsitePage, { websiteMetadata } from '@/components/WebsitePage';

export const metadata = websiteMetadata('join', '/join');

export default function Page() {
  return <WebsitePage page="join" />;
}
