import { notFound, redirect } from 'next/navigation';
import activities from '../../../../website/content/activities.json';
import pages from '@/generated/activity-pages.json';
import {WebsiteDocument,documentMetadata} from '@/components/WebsitePage';

export function generateStaticParams() { return Object.keys(pages).map(id => ({id})); }
function find(id:string) { const page=pages[id as keyof typeof pages]; if (!page) notFound(); return page; }
export async function generateMetadata({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const activity=activities.find(a=>a.id===id || a.sourceId===id);
  if (!activity) notFound();
  return documentMetadata(find(activity.id),`/activity/${activity.id}`);
}

export default async function ActivityDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const activity = activities.find(item => item.sourceId === id || item.id === id);
  if (!activity) notFound();
  if (activity.id !== id) redirect(`/activity/${activity.id}`);
  return <WebsiteDocument document={find(activity.id)} />;
}
