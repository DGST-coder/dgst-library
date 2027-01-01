/*
 * Site settings. Edit this file after deployment - no rebuild needed.
 */
window.DGST_CONFIG = Object.assign({
  siteName: 'DGST Smart Video & Knowledge Library',
  shortName: 'DGST Library',
  // Public address of this website once deployed (used in YouTube descriptions,
  // pinned comments and share links). Example: 'https://library.dgstprofessionalsgroup.com'
  siteUrl: 'https://dgst-coder.github.io/dgst-library/',
  channelUrl: 'https://www.youtube.com/@DelhiGSTProfessionals',
  // Official DGST logo file placed in web/assets/ (leave empty to use assets/dgst-mark.svg)
  logo: 'assets/dgst-logo.png',
  // Picture for the right side of the home banner (for example web/assets/hero.jpg). Empty = DGST seal artwork.
  heroImage: 'assets/hero.jpg',
  // true = official YouTube embedded player inside the learning page
  embed: true,
  // true = show YouTube thumbnails (served by YouTube from i.ytimg.com)
  thumbnails: true,
  // Show AI drafts that are still awaiting DGST review (prototype only - keep false in production)
  showDrafts: false,
  // false hides the Admin page and its footer link on the public site
  showAdmin: false,
  // Optional server features (see worker/). Leave empty to run as a fully static site.
  askEndpoint: '',      // e.g. 'https://dgst-api.<account>.workers.dev/ask'
  logEndpoint: '',      // e.g. 'https://dgst-api.<account>.workers.dev/log'
  // Optional accounts (Supabase). Leave empty: bookmarks/notes are then kept on the viewer's own device.
  supabaseUrl: '',
  supabaseAnonKey: ''
}, window.DGST_CONFIG || {});
