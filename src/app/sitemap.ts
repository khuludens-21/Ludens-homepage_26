import type { MetadataRoute } from 'next';
import settings from '../../website/content/site-settings.json';
import projects from '../../website/content/projects.json';
import activities from '../../website/content/activities.json';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/project', '/activity', '/sponsor', '/join', '/logos',...projects.map(p=>`/project/${p.id}`),...activities.map(a=>`/activity/${a.id}`)].map(path => ({
    url: `${settings.site_url}${path}`,
    changeFrequency: 'monthly',
    priority: path === '' ? 1 : 0.8,
  }));
}
