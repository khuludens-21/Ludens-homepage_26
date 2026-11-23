import type { MetadataRoute } from 'next';
import settings from '../../website/content/site-settings.json';

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow:['/admin','/api/admin','/api/auth'] }, sitemap: `${settings.site_url}/sitemap.xml` };
}
