import { notFound } from 'next/navigation';
import pages from '@/generated/project-pages.json';
import {WebsiteDocument,documentMetadata} from '@/components/WebsitePage';

export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(pages).map(id => ({id})); }
function find(id:string) { const page=pages[id as keyof typeof pages]; if (!page) notFound(); return page; }
export async function generateMetadata({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  return documentMetadata(find(id),`/project/${id}`);
}

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <WebsiteDocument document={find(id)} />;
}
