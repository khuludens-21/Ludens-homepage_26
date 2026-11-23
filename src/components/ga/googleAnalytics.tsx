'use client';

import Script from 'next/script';
import * as gtag from './gtag';

export default function GoogleAnalytics() {
    gtag.useGtag();
    if (!gtag.GA_ENABLED) return null;
    return (
        <>
            <Script
                strategy="afterInteractive"
                src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gtag.GA_TRACKING_ID!)}`}
            />
            <Script
                id="gtag-init"
                strategy="afterInteractive"
                dangerouslySetInnerHTML={{__html: `
                    window.dataLayer = window.dataLayer || [];
                    function gtag(){dataLayer.push(arguments);}
                    gtag('js', new Date());
                    gtag('config', ${JSON.stringify(gtag.GA_TRACKING_ID)}, {
                        page_path: window.location.pathname,
                    });
                `}}
            />
        </>
    );
}
