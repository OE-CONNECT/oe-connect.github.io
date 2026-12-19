import Tify from 'https://cdn.jsdelivr.net/npm/tify@0.36.2/dist/tify.js';

const params = new URLSearchParams(window.location.search);
const msId = params.get('ms');
const cardContainer = document.getElementById('msContainer');

// Fallback values
const fallbackManifest = 'https://digitalcollections.universiteitleiden.nl/iiif_manifest/item:4167709/manifest';

const fallbackManuscript = {
  'OE-CONNECT ID': '',
  'SHELFMARK': 'Leiden, Leiden University Libraries, VLQ 106',
  'OE contents':
    'This is a fallback page, showing the amazing manuscript containing the Old English Leiden Riddle (and a little glossary of Old English elf names)',
  'IIIF Manifest': fallbackManifest,
  'Fragment or full': 'Full MS'
};

async function loadManuscript() {
  if (!msId || !msId.trim()) {
    renderCards([fallbackManuscript]);
    initViewer(fallbackManifest);
    return;
  }

  cardContainer.textContent = 'Loading manuscript…';

  try {
    const response = await fetch('assets/data/mss.csv');

    if (!response.ok) {
      throw new Error(`Could not load CSV: HTTP ${response.status}`);
    }

    const csvText = await response.text();

    Papa.parse(csvText, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const row = results.data.find(r =>
          r['OE-CONNECT ID']?.trim().toUpperCase() ===
          msId.trim().toUpperCase()
        );

        if (!row) {
          cardContainer.textContent = `Manuscript “${msId}” not found`;
          console.warn('No matching OE-CONNECT ID found:', msId);
          return;
        }

        // renderCards expects an array; supply just the selected row.
        renderCards([row]);

        const manifestUrl = (row['IIIF Manifest'] || '').trim();

        if (!manifestUrl) {
          const message = document.createElement('p');
          message.textContent =
            'No IIIF manifest is available for this manuscript. Use the card’s digital facsimile link, if available.';
          cardContainer.appendChild(message);
          return;
        }

        initViewer(manifestUrl);
      },
      error: (err) => {
        console.error('CSV parsing error:', err);
        cardContainer.textContent = 'Error loading manuscript list';
      }
    });
  } catch (err) {
    console.error('Failed to load CSV:', err);
    cardContainer.textContent = 'Error loading manuscript list';
  }
}

function initViewer(manifestUrl) {
  const tify = new Tify({
    container: '#tify',
    manifestUrl: manifestUrl,
    urlQueryKey: 'tify',
    urlQueryParams: ['pages', 'pan', 'zoom']
  });

  // Add the short-link button once Tify is ready.
  tify.ready.then(() => {
    addShareButton();

    // Re-add the button if Tify re-renders the header.
    const observer = new MutationObserver(addShareButton);
    observer.observe(document.querySelector('.tify') || document.body, {
      childList: true,
      subtree: true
    });
  });
}

function renderCards(list) {
  const container = document.getElementById('msContainer');
  if (list.length === 0) {
    container.innerHTML = '<p>No manuscripts match the current filters.</p>';
    return;
  }

  let html = '';
  list.forEach(m => {
    const id = m['OE-CONNECT ID'] || '';
    const type = (m['Fragment or full'] || '').trim();
    const icon = type === 'Fragment'
      ? 'assets/images/icon.fragment.png'
      : 'assets/images/icon.ms.png';

    const iiifManifest = (m['IIIF Manifest'] || '').trim();
    const secondary = [];
    if (m['Ker ID'] && m.URL_Searobend) {
      secondary.push(`<a href="${m.URL_Searobend}" target="_blank" rel="noopener">${m['Ker ID']}</a>`);
    }
    if (m.URL_GN) {
      const gnId = m.URL_GN.split('/').pop();
      secondary.push(`<a href="${m.URL_GN}" target="_blank" rel="noopener">Electronic Gneuss-Lapidge ${gnId}</a>`);
    }
    if (m.URL_ASMMF) {
      secondary.push(`<a href="${m.URL_ASMMF}" target="_blank" rel="noopener">ASMMF${m['ASMMF ID'] ? ` ${m['ASMMF ID']}` : ''}</a>`);
    }
    if (m['Studer-Joho']) {
      secondary.push(`<a href="https://glossenwiki.phil.uni-augsburg.de/wiki/images/StuderAEGG.pdf" target="_blank" rel="noopener">Studer-Joho ${m['Studer-Joho']}</a>`);
    }
    if (m.OEiS) {
      secondary.push(`<a href="https://doi.org/10.24894/978-3-7965-5205-2" target="_blank" rel="noopener"><i>OEiS</i> ${m.OEiS}</a>`);
    }
    if (iiifManifest) {
      secondary.push(`<a href="${m['IIIF Manifest']}" target="_blank" rel="noopener">IIIF Manifest</a>`);
    }
    if (iiifManifest && m.URL_DIGITAL) {
      secondary.push(`<a href="${m.URL_DIGITAL}" target="_blank" rel="noopener">Link to alternative portal</a>`);
    }

    html += `
      <div class="ms-card">
        <div class="ms-left">
          <h3 class="ms-id">${id}</h3>
          <img src="${icon}" alt="${type}" class="ms-icon">
        </div>
        <div class="ms-right">
          <h3>${m.SHELFMARK || 'Untitled'}</h3>
          <p>${(m['OE contents'] || '').replace(/target="_blank"/g, '')}</p>
          ${secondary.length ? `<div class="ms-links-secondary">${secondary.join(' · ')}</div>` : ''}
        </div>
      </div>
    `;
  });
  container.innerHTML = html;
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
