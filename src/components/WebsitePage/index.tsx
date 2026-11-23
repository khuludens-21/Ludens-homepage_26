import Script from 'next/script';
import type { Metadata } from 'next';
import pages from '@/generated/website-pages.json';

export type WebsitePageName = keyof typeof pages;
export type WebsiteDocumentData = {html:string; className:string; title:string; description:string; image?:string};

export function documentMetadata(document:WebsiteDocumentData, pathname:string):Metadata {
  return {
    title:{absolute:document.title},description:document.description,
    alternates:{canonical:pathname},
    openGraph:{title:document.title,description:document.description,url:pathname,...(document.image ? {images:[{url:document.image,alt:document.title}]} : {})},
    twitter:{title:document.title,description:document.description,...(document.image ? {images:[document.image]} : {})},
  };
}

export function websiteMetadata(page: WebsitePageName, pathname: string): Metadata {
  return documentMetadata(pages[page],pathname);
}

export default function WebsitePage({ page }: { page: WebsitePageName }) {
  return <WebsiteDocument document={pages[page]} runtime={page} />;
}

export function WebsiteDocument({document,runtime='detail'}:{document:WebsiteDocumentData;runtime?:WebsitePageName|'detail'}) {
  const {html,className} = document;
  return (
    <>
      <div className={className} dangerouslySetInnerHTML={{ __html: html }} />
      <Script src={`/website-runtime-${runtime}.js`} type="module" strategy="afterInteractive" />
    </>
  );
}
