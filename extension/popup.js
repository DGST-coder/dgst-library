const SITE = 'https://dgst-coder.github.io/dgst-library/';
document.getElementById('f').addEventListener('submit', e => { e.preventDefault(); chrome.tabs.create({ url: SITE + '?q=' + encodeURIComponent(document.getElementById('q').value) }); });
