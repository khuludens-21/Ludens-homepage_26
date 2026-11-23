export const MAX_DESCRIPTION_BLOCKS = 20;

/** @param {string} value */
export function youtubeVideoID(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const path = url.pathname.replace(/\/$/, '');
    let id;
    if (url.hostname === 'youtu.be') id = path.slice(1);
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname)) {
      id = path === '/watch' ? url.searchParams.get('v') : path.match(/^\/(?:shorts|live|embed)\/([^/]+)$/)?.[1];
    } else if (['youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(url.hostname)) {
      id = path.match(/^\/embed\/([^/]+)$/)?.[1];
    }
    return typeof id === 'string' && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** @param {readonly {type: string, image?: string}[] | undefined} blocks */
export function descriptionImages(blocks) {
  return (blocks ?? []).flatMap(block => block.type === 'image' && block.image ? [block.image] : []);
}
