import {activityURL} from './site-markup.mjs';

export function activityIDFromURL(value) {
  const url = new URL(value);
  const id = url.hash.startsWith('#activity=') ? url.hash.slice(10)
    : url.pathname.match(/^\/activity\/([^/]+)\/?$/)?.[1];
  try { return id ? decodeURIComponent(id) : null; } catch { return null; }
}

export function activityDetailURL(value, id) {
  const url = new URL(value);
  // Fixed-width preview documents keep their own URL for browser annotations.
  if (url.pathname.startsWith('/__mobile-')) return url.pathname + url.search + '#activity=' + encodeURIComponent(id);
  return activityURL(id) + url.search;
}

export function activityShareURL(value, id) {
  return new URL(activityURL(id),new URL(value).origin).href;
}
