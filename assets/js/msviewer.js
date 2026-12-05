import Tify from 'https://cdn.jsdelivr.net/npm/tify@0.36.2/dist/tify.js';

const params = new URLSearchParams(window.location.search);
const msId = params.get('ms');
const titleElement = document.getElementById('manuscript-title');

// Fallback values
let manifest = 'https://digitalcollections.universiteitleiden.nl/iiif_manifest/item:4167709/manifest';
let title = 'Leiden, Leiden University Libraries, VLQ 106';

async function loadManuscript() {
  if (!msId) {
    initViewer(manifest, title);
    return;
  }

  titleElement.textContent = 'Loading facsimile…';

  try {
    const response = await fetch('assets/data/mss.csv');
    const csvText = await response.text();

    Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const row = results.data.find(r =>
          r['OE-CONNECT ID']?.trim().toUpperCase() === msId.trim().toUpperCase()
        );

        if (row) {
          title = row['SHELFMARK']?.trim() || title;
          manifest = row['IIIF Manifest']?.trim() || manifest;
          initViewer(manifest, title);
        } else {
          titleElement.textContent = `Manuscript “${msId}” not found`;
          console.warn('No matching OE-CONNECT ID found:', msId);
        }
      },
      error: (err) => {
        console.error('CSV parsing error:', err);
        titleElement.textContent = 'Error loading manuscript list';
      }
    });
  } catch (err) {
    console.error('Failed to load CSV:', err);
    titleElement.textContent = 'Error loading manuscript list';
  }
}

function initViewer(manifestUrl, manuscriptTitle) {
  document.getElementById('manuscript-title').textContent = 'Viewing ' + manuscriptTitle;

  const tify = new Tify({
    container: '#tify',
    manifestUrl: manifestUrl,
    urlQueryKey: 'tify',
    urlQueryParams: ['pages', 'pan', 'zoom']
  });

  // Add the short-link button once TIFY is ready
  tify.ready.then(() => {
    addShareButton();
    
    // Re-add the button if TIFY re-renders the header
    const observer = new MutationObserver(addShareButton);
    observer.observe(document.querySelector('.tify') || document.body, {
      childList: true,
      subtree: true
    });
  });
}

function addShareButton() {
  const group = document.querySelector('.tify-header-button-group');
  if (!group || group.querySelector('.oe-short-link-btn')) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'tify-header-button oe-short-link-btn';
  btn.title = 'Copy short link';
  btn.innerHTML = '🔗';
  btn.style.fontSize = '1.1em';

  btn.addEventListener('click', createShortLink);

  group.appendChild(btn);
}

async function createShortLink() {
  const btn = document.querySelector('.oe-short-link-btn');
  const originalText = btn.innerHTML;
  btn.innerHTML = '…';
  btn.disabled = true;

  try {
    // Current full URL (includes the current page / pan / zoom)
    const longUrl = window.location.href;

    const response = await fetch('https://link.oe-connect.workers.dev', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: longUrl })
    });

    const data = await response.json();

    if (data.shortUrl) {
      await navigator.clipboard.writeText(data.shortUrl);
      btn.innerHTML = '✓';
      btn.title = 'Short link copied!';
      
      // Optional: show a small notification
      alert('Short link copied:\n' + data.shortUrl);
    } else {
      throw new Error('No shortUrl returned');
    }
  } catch (err) {
    console.error(err);
    btn.innerHTML = '✕';
    alert('Failed to create short link');
  }

  // Reset button after 2 seconds
  setTimeout(() => {
    btn.innerHTML = originalText;
    btn.title = 'Copy short link';
    btn.disabled = false;
  }, 2000);
}

loadManuscript();
