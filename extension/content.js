// Shows a small DGST button only on videos of the DGST Professionals Group channel.
// It reads nothing except the channel link and video id on the page, and sends nothing anywhere.
const SITE = 'https://dgst-coder.github.io/dgst-library/';       // change to the deployed library address
const CHANNEL_HANDLE = '/@DelhiGSTProfessionals';
const CHANNEL_ID = 'UCQRdOyx4msMcj3StJ9KylnQ';
function onDgstVideo() {
  const a = document.querySelector('ytd-video-owner-renderer a[href], #owner a[href]');
  const href = a ? a.getAttribute('href') || '' : '';
  return href.includes(CHANNEL_HANDLE) || href.includes(CHANNEL_ID);
}
function place() {
  const id = new URLSearchParams(location.search).get('v');
  const old = document.getElementById('dgst-lib-btn');
  if (!id || location.pathname !== '/watch' || !onDgstVideo()) { if (old) old.remove(); return; }
  if (old && old.dataset.v === id) return;
  if (old) old.remove();
  const box = document.querySelector('#above-the-fold #title, ytd-watch-metadata #title');
  if (!box) return;
  const b = document.createElement('a');
  b.id = 'dgst-lib-btn'; b.dataset.v = id; b.target = '_blank'; b.rel = 'noopener';
  b.textContent = 'Open in DGST Library: notes, quiz, search in this lecture';
  b.style.cssText = 'display:inline-block;margin:8px 0;padding:6px 12px;border-radius:16px;background:#ffd84a;color:#101418;font:600 13px/1.4 sans-serif;text-decoration:none';
  b.addEventListener('click', () => {
    const t = Math.floor((document.querySelector('video') || {}).currentTime || 0);
    b.href = SITE + '?v=' + id + (t ? '&t=' + t : '');
  });
  b.href = SITE + '?v=' + id;
  box.after(b);
}
setInterval(place, 1500);
