import WebsitePage, { websiteMetadata } from '@/components/WebsitePage';

export const metadata = websiteMetadata('logos', '/logos');

export default function Page() {
  return <WebsitePage page="logos" />;
}
