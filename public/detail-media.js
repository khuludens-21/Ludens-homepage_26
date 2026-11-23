import { youtubeVideoID } from '/detail-content.mjs';

document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('.detail-youtube-play');
  if (!link) return;
  const id = youtubeVideoID(link.href);
  const player = link.parentElement;
  if (!id || player.querySelector('iframe')) return;
  event.preventDefault();
  const frame = document.createElement('iframe');
  frame.className = 'detail-youtube-frame';
  frame.title = 'YouTube 동영상 플레이어';
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1`;
  player.append(frame);
  frame.focus({ preventScroll: true });
});
