import Tify from 'https://cdn.jsdelivr.net/npm/tify@0.36.2/dist/tify.js';

const params = new URLSearchParams(window.location.search);
const msId = params.get('ms');
const titleElement = document.getElementById('manuscript-title');

// Fallback values
let manifest = 'https://digitalcollections.universiteitleiden.nl/iiif_manifest/item:4167709/manifest';
let title = 'Leiden, Leiden University Libraries, VLQ 106';
let oe-contents = 'This is a fallback page, showing the amazing manuscript containing the Old English Leiden Riddle (and a little glossary of Old English elf names)';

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
          oeContents = row['OE Contents']?.trim() || oeContents;
          
          initViewer(manifest, title, oeContents);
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

oeContents = oeContents.replace(/target="_blank"/g, '');

function initViewer(manifestUrl, manuscriptTitle, oeContents) {
  document.getElementById('manuscript-title').textContent = 'Viewing ' + manuscriptTitle;
  document.getElementById('oe-contents').innerHTML = oeContents;
  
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
  btn.title = 'Copy short link to this view';
  btn.textContent = 'Short link';         
  btn.style.fontSize = '0.9em';
  btn.style.padding = '0 10px';
  btn.style.fontWeight = 'bold';
  btn.style.color = '#9E2A2B';

  btn.addEventListener('click', createShortLink);

  group.appendChild(btn);
}

async function createShortLink() {
  const btn = document.querySelector('.oe-short-link-btn');
  if (!btn) return;

  const originalText = btn.textContent;
  btn.textContent = 'Creating…';
  btn.disabled = true;

  try {
    const longUrl = window.location.href;

    // Try to create a meaningful slug from the ms parameter
    const urlParams = new URLSearchParams(window.location.search);
    const msId = urlParams.get('ms');

    let slug = null;
    if (msId) {
      // Clean the manuscript ID and create a nice prefix
      const cleanId = msId.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
      // Add a short random part so multiple views of the same manuscript get unique links
      const randomPart = Math.random().toString(36).substring(2, 6);
      slug = `ms${cleanId}-${randomPart}`;   // e.g. ms040-x7k2
    }

    const response = await fetch('https://link.oe-connect.workers.dev', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: longUrl,
        slug: slug          // send the custom slug
      })
    });

    const data = await response.json();

    if (data.shortUrl) {
      await navigator.clipboard.writeText(data.shortUrl);
      showToast('Short link copied!');
      btn.textContent = 'Copied!';
    } else {
      throw new Error('No shortUrl returned');
    }
  } catch (err) {
    console.error(err);
    showToast('Failed to create short link', true);
    btn.textContent = 'Error';
  }

  setTimeout(() => {
    btn.textContent = originalText;
    btn.disabled = false;
  }, 2000);
}

// Toast notification
function showToast(message, isError = false) {
  // Remove existing toast if any
  const existing = document.querySelector('.oe-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = 'oe-toast';
  toast.textContent = message;

  Object.assign(toast.style, {
    position: 'fixed',
    top: '20px',
    left: '50%',
    transform: 'translateX(-50%)',
    background: isError ? '#c62828' : '#2e7d32',
    color: 'white',
    padding: '10px 20px',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: '500',
    zIndex: '99999',
    boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
    opacity: '0',
    transition: 'opacity 0.3s ease',
  });

  document.body.appendChild(toast);

  // Fade in
  requestAnimationFrame(() => {
    toast.style.opacity = '1';
  });

  // Fade out and remove
  setTimeout(() => {
    toast.style.opacity = '0';
    setTimeout(() => toast.remove(), 300);
  }, 2500);
}

loadManuscript();
