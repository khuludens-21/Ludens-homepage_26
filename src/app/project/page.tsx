import WebsitePage, { websiteMetadata } from '@/components/WebsitePage';

export const metadata = websiteMetadata('project', '/project');

export default function Page() {
  return <WebsitePage page="project" />;
}
