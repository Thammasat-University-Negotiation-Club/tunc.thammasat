// Integrated Owner Portal: Login, Visual Logo/Face Upload, Articles (Web + Google Docs), Direct GitHub Publish.
// Note: This login hides the editor UI. Actual security for live changes is your GitHub Personal Access Token.
const LOGIN_HASH = '10466f8b6d360fd8d01d4fa55e2f70612a9a1fe54f9838c6abafd58915b7ba44'; // SHA-256 of "username:password"
const DRAFT_KEY = 'tunc-draft';

let loggedIn = false;
let activeTab = 'articles'; // 'articles' | 'board' | 'brand' | 'publish'
let editingArticleId = null;
let pendingCoverImage = null; // null = keep existing, '' = remove, 'data:...' = replace

const box = document.createElement('div');
box.style.cssText = 'position:fixed;inset:0;z-index:90;background:#FFFFFF;overflow:auto;display:none';
document.body.appendChild(box);

// -------------------------------------------------------------------------
// SHA-256 Helper (works on HTTPS via WebCrypto AND locally on file://)
// -------------------------------------------------------------------------
async function sha256Hex(str) {
  const data = new TextEncoder().encode(str);
  if (window.crypto && window.crypto.subtle) {
    const hashBuf = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return sha256Fallback(data);
}

function sha256Fallback(bytes) {
  const K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const msg = new Uint8Array(paddedLen);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H = [
      (H[0] + a) >>> 0, (H[1] + b) >>> 0, (H[2] + c) >>> 0, (H[3] + d) >>> 0,
      (H[4] + e) >>> 0, (H[5] + f) >>> 0, (H[6] + g) >>> 0, (H[7] + h) >>> 0
    ];
  }
  return H.map(x => x.toString(16).padStart(8, '0')).join('');
}

// -------------------------------------------------------------------------
// Image Compression Helpers (Keeps data.js lightweight for GitHub API)
// -------------------------------------------------------------------------
function compressImageFile(file, opts) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select an image file (PNG, JPG, or WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      if (file.type === 'image/svg+xml' && opts.preserveTransparency) {
        resolve(reader.result);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        if (opts.cropRatio) {
          // Center-top crop for clean 4:5 portraits
          const targetW = opts.maxWidth || 480;
          const targetH = Math.round(targetW / opts.cropRatio);
          canvas.width = targetW;
          canvas.height = targetH;

          const srcRatio = img.width / img.height;
          let sx = 0, sy = 0, sw = img.width, sh = img.height;
          if (srcRatio > opts.cropRatio) {
            sw = img.height * opts.cropRatio;
            sx = (img.width - sw) / 2;
          } else {
            sh = img.width / opts.cropRatio;
            sy = Math.min((img.height - sh) * 0.2, img.height - sh); // bias toward top/face
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
          resolve(canvas.toDataURL('image/jpeg', opts.quality || 0.82));
        } else {
          // Aspect-preserving resize (logos or covers)
          const maxW = opts.maxWidth || 800;
          const maxH = opts.maxHeight || 800;
          let w = img.width;
          let h = img.height;
          const scale = Math.min(1, maxW / w, maxH / h);
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
          canvas.width = w;
          canvas.height = h;

          if (!opts.preserveTransparency) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
          }
          ctx.drawImage(img, 0, 0, w, h);
          const mime = opts.preserveTransparency ? 'image/png' : 'image/jpeg';
          resolve(canvas.toDataURL(mime, opts.quality || 0.82));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

// -------------------------------------------------------------------------
// Portal Helpers & Serialization
// -------------------------------------------------------------------------
const fileText = () =>
  '// All site content. The owner portal rewrites this file.\nwindow.SITE_DATA = ' +
  JSON.stringify(siteData, null, 2) + ';\n';

function dataSizeKB() {
  const bytes = new TextEncoder().encode(fileText()).length;
  return (bytes / 1024).toFixed(1);
}

function saveDraft(message) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(siteData));
  } catch (e) {
    showNotice('Saved in memory (browser draft storage full—publish or download data.js now).');
    draw();
    render();
    return;
  }
  draw();
  render();
  if (message) showNotice(message);
}

function openPortal() {
  box.style.display = 'block';
  draw();
}

function closePortal() {
  box.style.display = 'none';
  if (location.hash === '#owner' || location.hash === '#edit') {
    history.pushState(null, '', location.pathname + location.search);
  }
  render();
}

const field = (name, label, value = '', tag = 'input', type = 'text', placeholder = '', rows = 4) => `
  <label class="block text-xs font-semibold uppercase tracking-[0.08em] text-graphite mt-4">
    <span>${label}</span>
    ${tag === 'textarea'
      ? `<textarea name="${name}" rows="${rows}" placeholder="${esc(placeholder)}" class="mt-1.5 w-full border border-hairline focus:border-ink focus:outline-none p-2.5 text-sm font-normal normal-case tracking-normal text-ink bg-white">${esc(value)}</textarea>`
      : `<input name="${name}" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}" class="mt-1.5 w-full border border-hairline focus:border-ink focus:outline-none p-2.5 text-sm font-normal normal-case tracking-normal text-ink bg-white" />`}
  </label>
`;

// -------------------------------------------------------------------------
// Render Portal UI
// -------------------------------------------------------------------------
function draw() {
  if (!loggedIn) {
    box.innerHTML = `
      <div class="w-full h-[3px] bg-crimson"></div>
      <div class="max-w-[440px] mx-auto px-6 py-14">
        <button type="button" data-do="close" class="text-xs font-semibold uppercase tracking-[0.12em] text-graphite hover:text-ink">&larr; Return to site</button>
        <div class="mt-8 text-[11px] font-semibold uppercase tracking-[0.14em] text-crimson">${esc(siteData.brand.shortName)} Editorial Portal</div>
        <h2 class="mt-2 font-serif text-3xl font-medium text-ink">Owner Login</h2>
        <p class="mt-2 text-xs text-graphite leading-relaxed">Sign in to edit articles, upload your logo and board portraits, and publish updates directly to GitHub.</p>
        <form data-form="login" class="mt-6">
          ${field('user', 'Username', '', 'input', 'text', 'Enter username')}
          ${field('pass', 'Password', '', 'input', 'password', 'Enter password')}
          <button type="submit" class="mt-6 w-full py-3 bg-ink hover:bg-charcoal text-white text-xs font-semibold uppercase tracking-[0.12em]">Log In</button>
        </form>
      </div>
    `;
    return;
  }

  const tabs = [
    { id: 'articles', label: 'Articles' },
    { id: 'board', label: 'Board & Faces' },
    { id: 'brand', label: 'Brand & Logo' },
    { id: 'publish', label: 'Publish' }
  ];

  box.innerHTML = `
    <div class="w-full h-[3px] bg-crimson"></div>
    <div class="sticky top-0 z-10 bg-white border-b border-hairline">
      <div class="max-w-[880px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
        <div class="flex items-center gap-3">
          <span class="font-sans font-bold text-sm tracking-[0.08em] text-ink">${esc(siteData.brand.shortName)}</span>
          <span class="h-4 w-[1px] bg-hairline"></span>
          <span class="text-xs font-medium uppercase tracking-[0.1em] text-crimson">Editorial Portal</span>
        </div>
        <div class="flex items-center gap-4">
          <span class="hidden sm:inline text-[11px] text-graphite">data.js: ${dataSizeKB()} KB</span>
          <button type="button" data-do="close" class="px-4 py-1.5 border border-ink text-xs font-semibold uppercase tracking-[0.1em] hover:bg-stoneband">Preview Site</button>
        </div>
      </div>
      <div class="max-w-[880px] mx-auto px-5 sm:px-8 flex items-center gap-6 overflow-x-auto border-t border-hairline">
        ${tabs.map(t => `
          <button type="button" data-tab="${t.id}" class="py-3 text-xs font-semibold uppercase tracking-[0.1em] border-b-2 whitespace-nowrap ${
            activeTab === t.id ? 'border-crimson text-ink' : 'border-transparent text-graphite hover:text-ink'
          }">${t.label}</button>
        `).join('')}
      </div>
    </div>

    <div class="max-w-[880px] mx-auto px-5 sm:px-8 py-10">
      ${activeTab === 'articles' ? renderArticlesTab() : ''}
      ${activeTab === 'board' ? renderBoardTab() : ''}
      ${activeTab === 'brand' ? renderBrandTab() : ''}
      ${activeTab === 'publish' ? renderPublishTab() : ''}
    </div>
  `;
}

// -------------------------------------------------------------------------
// TAB 1: ARTICLES (Supports Google Docs OR Full Web Text OR Both)
// -------------------------------------------------------------------------
function renderArticlesTab() {
  const a = (siteData.articles || []).find(x => x.id === editingArticleId) || {};
  const previewCover = pendingCoverImage !== null ? pendingCoverImage : (a.coverImage || '');
  const takeawaysText = Array.isArray(a.takeaways) ? a.takeaways.join('\n') : '';

  return `
    <div class="border border-hairline p-6 sm:p-8 bg-white">
      <div class="flex items-center justify-between border-b border-hairline pb-4">
        <div>
          <div class="text-[10px] font-semibold uppercase tracking-[0.14em] text-crimson">${a.id ? 'Editing Publication' : 'New Publication'}</div>
          <h2 class="mt-1 font-serif text-2xl font-medium text-ink">${a.id ? 'Edit Article' : 'Add Monthly Article'}</h2>
        </div>
        ${a.id ? `<button type="button" data-do="new-article" class="px-3 py-1.5 border border-hairline text-xs font-semibold uppercase tracking-[0.08em] hover:border-ink">+ New Article</button>` : ''}
      </div>

      <form data-form="article" class="mt-2">
        ${field('title', 'Headline *', a.title || '', 'input', 'text', 'e.g., SIAC Rules 2025 and AI Tribunal Secretaries')}
        ${field('summary', 'Short Summary / Deck *', a.summary || '', 'textarea', 'text', 'Two-sentence overview displayed on the homepage and article header.', 3)}

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
          ${field('author', 'Author', a.author || '', 'input', 'text', 'e.g., Natdhanai Adulyteerakij')}
          <label class="block text-xs font-semibold uppercase tracking-[0.08em] text-graphite mt-4">
            <span>Category</span>
            <select name="category" class="mt-1.5 w-full border border-hairline focus:border-ink focus:outline-none p-2.5 text-sm font-normal normal-case tracking-normal text-ink bg-white">
              ${['Arbitration', 'Mediation', 'Negotiation', 'Guest Articles', 'Foreign Publications'].map(c => `<option ${a.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </label>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
          ${field('date', 'Publication Date', a.date || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }), 'input', 'text', 'e.g., 22 December 2026')}
          ${field('readTime', 'Read Time (optional)', a.readTime || '', 'input', 'text', 'e.g., 6 min read')}
        </div>

        <div class="mt-6 pt-5 border-t border-hairline">
          <div class="text-xs font-semibold uppercase tracking-[0.1em] text-ink">Option A: Link a Google Doc or PDF (Optional)</div>
<p class="mt-1 text-xs text-graphite">Paste a Google Docs or Google Drive PDF share link set to “Anyone with the link can view” (or any direct https:// PDF link).</p>
${field('docUrl', 'Google Docs or PDF URL', a.docUrl || '', 'input', 'url', 'https://docs.google.com/... or https://drive.google.com/file/d/.../view')}
          <p class="mt-1 text-xs text-graphite">Paste a Google Docs share link set to “Anyone with the link can view”. The site automatically pulls Page 1 as a cover and adds a “Read Full Paper” button.</p>
          ${field('docUrl', 'Google Docs URL', a.docUrl || '', 'input', 'url', 'https://docs.google.com/document/d/.../view')}
        </div>

        <div class="mt-6 pt-5 border-t border-hairline">
          <div class="text-xs font-semibold uppercase tracking-[0.1em] text-ink">Option B: Publish Text Directly on the Site (Optional)</div>
          <p class="mt-1 text-xs text-graphite">Leave blank if readers should read in Google Docs, or fill in below for native web reading.</p>
          ${field('takeaways', 'Key Takeaways (one bullet per line)', takeawaysText, 'textarea', 'text', 'First key takeaway\nSecond key takeaway', 3)}
          ${field('body', 'Full Article Text (separate paragraphs with a blank line)', a.body || '', 'textarea', 'text', 'Paragraph one...\n\nParagraph two...', 7)}
        </div>

        <div class="mt-6 pt-5 border-t border-hairline">
          <div class="text-xs font-semibold uppercase tracking-[0.1em] text-ink">Custom Cover Image (Optional)</div>
          <p class="mt-1 text-xs text-graphite">Overrides the automatic Google Docs cover thumbnail.</p>
          <div class="mt-3 flex flex-wrap items-center gap-4">
            ${previewCover ? `<img src="${esc(previewCover)}" alt="Cover preview" class="h-20 w-28 object-cover border border-hairline" />` : `<div class="h-20 w-28 border border-hairline bg-stoneband flex items-center justify-center text-[11px] text-graphite">No image</div>`}
            <div class="flex flex-wrap items-center gap-2">
              <label class="px-3.5 py-2 border border-ink text-xs font-semibold uppercase tracking-[0.08em] cursor-pointer hover:bg-stoneband">
                Upload Cover
                <input type="file" accept="image/*" data-upload="article-cover" class="hidden" />
              </label>
              ${previewCover ? `<button type="button" data-do="remove-cover" class="px-3.5 py-2 border border-hairline text-xs text-graphite hover:text-crimson hover:border-crimson">Remove</button>` : ''}
            </div>
          </div>
        </div>

        <label class="mt-6 flex items-center gap-2.5 text-sm text-ink cursor-pointer">
          <input type="checkbox" name="featured" ${a.featured || !a.id ? 'checked' : ''} class="w-4 h-4 accent-[#DB0011]" />
          <span>Feature as the Lead Analysis at the top of the homepage</span>
        </label>

        <div class="mt-7 pt-5 border-t border-hairline flex flex-wrap items-center gap-3">
          <button type="submit" class="px-6 py-2.5 bg-ink hover:bg-charcoal text-white text-xs font-semibold uppercase tracking-[0.12em]">
            ${a.id ? 'Save Changes' : 'Add Article'}
          </button>
          ${a.id ? `<button type="button" data-do="new-article" class="px-5 py-2.5 border border-hairline text-xs font-semibold uppercase tracking-[0.1em] hover:border-ink">Cancel</button>` : ''}
        </div>
      </form>
    </div>

    <div class="mt-12">
      <h3 class="font-serif text-xl font-medium text-ink border-b border-hairline pb-3">Published Articles (${(siteData.articles || []).length})</h3>
      <div class="divide-y divide-hairline">
        ${(siteData.articles || []).map(x => `
          <div class="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em]">
                <span class="text-crimson">${esc(x.category)}</span>
                ${x.featured ? '<span class="bg-ink text-white px-1.5 py-0.5">Lead</span>' : ''}
                ${safeUrl(x.docUrl) ? '<span class="text-graphite">&middot; Google Doc</span>' : ''}
              </div>
              <div class="mt-1 font-serif text-lg text-ink leading-snug">${esc(x.title)}</div>
              <div class="mt-0.5 text-xs text-graphite">${esc(x.author)} &middot; ${esc(x.date)}</div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${!x.featured ? `<button type="button" data-do="feature-article" data-id="${esc(x.id)}" class="px-3 py-1.5 border border-hairline text-xs hover:border-ink">Set Lead</button>` : ''}
              <button type="button" data-do="edit-article" data-id="${esc(x.id)}" class="px-3 py-1.5 border border-ink text-xs font-semibold hover:bg-stoneband">Edit</button>
              <button type="button" data-do="delete-article" data-id="${esc(x.id)}" class="px-3 py-1.5 border border-hairline text-xs text-graphite hover:text-crimson hover:border-crimson">Delete</button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

// -------------------------------------------------------------------------
// TAB 2: EDITORIAL BOARD & FACE PHOTOS
// -------------------------------------------------------------------------
function renderBoardTab() {
  const board = siteData.editorialBoard || [];
  return `
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-hairline pb-4">
      <div>
        <div class="text-[10px] font-semibold uppercase tracking-[0.14em] text-crimson">Officers & Portraits</div>
        <h2 class="mt-1 font-serif text-2xl font-medium text-ink">Editorial Board</h2>
        <p class="mt-1 text-xs text-graphite">Upload portraits directly from your device. Photos are automatically cropped to 4:5 and compressed for fast loading.</p>
      </div>
      <button type="button" data-do="add-member" class="px-4 py-2 bg-ink text-white text-xs font-semibold uppercase tracking-[0.1em] shrink-0">+ Add Officer</button>
    </div>

    <form data-form="board" class="mt-8 space-y-8">
      ${board.map((m, idx) => `
        <div class="border border-hairline p-5 sm:p-6 bg-white">
          <div class="flex flex-col sm:flex-row gap-6">
            <!-- Portrait Preview & Upload -->
            <div class="w-36 shrink-0">
              <div class="aspect-[4/5] w-full border border-hairline bg-stoneband overflow-hidden flex items-center justify-center">
                ${safeImgSrc(m.photo)
                  ? `<img src="${esc(m.photo)}" alt="${esc(m.name)}" class="w-full h-full object-cover object-top" />`
                  : `<span class="font-serif text-2xl text-graphite">${esc(getInitials(m.name))}</span>`}
              </div>
              <label class="mt-2.5 block text-center py-2 border border-ink text-[11px] font-semibold uppercase tracking-[0.08em] cursor-pointer hover:bg-stoneband">
                Upload Face
                <input type="file" accept="image/*" data-upload="member-photo" data-index="${idx}" class="hidden" />
              </label>
              ${safeImgSrc(m.photo) ? `
                <button type="button" data-do="remove-member-photo" data-index="${idx}" class="mt-1.5 w-full py-1.5 border border-hairline text-[11px] text-graphite hover:text-crimson hover:border-crimson">
                  Remove Photo
                </button>
              ` : ''}
            </div>

            <!-- Member Details -->
            <div class="flex-1 min-w-0">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-semibold uppercase tracking-[0.12em] text-graphite">Officer #${idx + 1}</span>
                ${board.length > 1 ? `<button type="button" data-do="delete-member" data-index="${idx}" class="text-xs text-graphite hover:text-crimson">Remove Officer</button>` : ''}
              </div>
              ${field(`name_${idx}`, 'Full Name', m.name)}
              ${field(`role_${idx}`, 'Title / Role', m.role)}
              ${field(`bio_${idx}`, 'Short Biography', m.bio, 'textarea', 'text', '', 3)}
            </div>
          </div>
        </div>
      `).join('')}

      <div class="pt-2">
        <button type="submit" class="px-6 py-2.5 bg-ink hover:bg-charcoal text-white text-xs font-semibold uppercase tracking-[0.12em]">Save Board Details</button>
      </div>
    </form>
  `;
}

// -------------------------------------------------------------------------
// TAB 3: BRAND, TUNC LOGO & SITE TEXT
// -------------------------------------------------------------------------
function renderBrandTab() {
  const b = siteData.brand || {};
  const logoSrc = safeImgSrc(b.logoImage);
  return `
    <div class="border-b border-hairline pb-4">
      <div class="text-[10px] font-semibold uppercase tracking-[0.14em] text-crimson">Identity & Metadata</div>
      <h2 class="mt-1 font-serif text-2xl font-medium text-ink">Brand &amp; TUNC Logo</h2>
      <p class="mt-1 text-xs text-graphite">Replace the default geometric mark with your official TUNC logo (PNG with transparent background works best) and edit publication details.</p>
    </div>

    <div class="mt-6 border border-hairline p-6 bg-stoneband flex flex-wrap items-center justify-between gap-5">
      <div class="flex items-center gap-4">
        <div class="h-14 min-w-[56px] px-3 bg-white border border-hairline flex items-center justify-center">
          ${renderBrandMark()}
        </div>
        <div>
          <div class="text-xs font-semibold uppercase tracking-[0.08em] text-ink">Header Logo</div>
          <div class="text-xs text-graphite mt-0.5">${logoSrc ? 'Custom TUNC logo active' : 'Using default geometric TUNC emblem'}</div>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <label class="px-4 py-2 bg-ink text-white text-xs font-semibold uppercase tracking-[0.1em] cursor-pointer hover:bg-charcoal">
          Upload TUNC Logo
          <input type="file" accept="image/*" data-upload="brand-logo" class="hidden" />
        </label>
        ${logoSrc ? `<button type="button" data-do="reset-logo" class="px-4 py-2 border border-hairline bg-white text-xs text-graphite hover:text-crimson hover:border-crimson">Reset Emblem</button>` : ''}
      </div>
    </div>

    <form data-form="brand" class="mt-4">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
        ${field('shortName', 'Organization Short Name', b.shortName)}
        ${field('publicationName', 'Publication Title', b.publicationName)}
      </div>
      ${field('clubFullName', 'Full Club Name (Copyright & Title)', b.clubFullName)}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-5">
        ${field('issueLabel', 'Current Issue Label', b.issueLabel, 'input', 'text', 'Issue No. 01 — December 2026')}
        ${field('scopeLabel', 'Topic Scope Label', b.scopeLabel, 'input', 'text', 'Arbitration • Mediation • Negotiation')}
      </div>
      ${field('footerDescription', 'Footer About Paragraph', b.footerDescription, 'textarea', 'text', '', 3)}
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-x-5">
        ${field('submissionEmail', 'Editorial Email', b.submissionEmail, 'input', 'email')}
        ${field('linkedinUrl', 'LinkedIn URL', b.linkedinUrl, 'input', 'url')}
        ${field('instagramUrl', 'Instagram URL', b.instagramUrl, 'input', 'url')}
      </div>

      <div class="mt-7 pt-5 border-t border-hairline">
        <button type="submit" class="px-6 py-2.5 bg-ink hover:bg-charcoal text-white text-xs font-semibold uppercase tracking-[0.12em]">Save Brand Settings</button>
      </div>
    </form>
  `;
}

// -------------------------------------------------------------------------
// TAB 4: PUBLISH TO GITHUB OR DOWNLOAD data.js
// -------------------------------------------------------------------------
function renderPublishTab() {
  const hasDraft = !!localStorage.getItem(DRAFT_KEY);
  return `
    <div class="border-b border-hairline pb-4">
      <div class="text-[10px] font-semibold uppercase tracking-[0.14em] text-crimson">Go Live</div>
      <h2 class="mt-1 font-serif text-2xl font-medium text-ink">Publish Updates to GitHub</h2>
      <p class="mt-1 text-xs text-graphite">Your edits are saved locally in this browser until you publish them to your GitHub repository. Current <code class="text-ink">data.js</code> size: <strong>${dataSizeKB()} KB</strong>.</p>
    </div>

    <div class="mt-6 border border-hairline p-6 sm:p-8 bg-white">
      <div class="text-xs font-semibold uppercase tracking-[0.1em] text-ink">Method 1: One-Click Publish (Recommended)</div>
      <p class="mt-1 text-xs text-graphite leading-relaxed">Updates <code class="text-ink">data.js</code> directly on GitHub without leaving this page. Your token is never saved in the browser.</p>
      <form data-form="publish" class="mt-2">
        ${field('repo', 'GitHub Repository (username/repo-name)', localStorage.getItem('tunc-repo') || '', 'input', 'text', 'e.g., tunc-tu/tunc-tu.github.io')}
        ${field('token', 'GitHub Personal Access Token (Contents: Read & Write)', '', 'input', 'password', 'github_pat_...')}
        <div class="mt-6 flex flex-wrap items-center gap-3">
          <button type="submit" id="publish-btn" class="px-6 py-2.5 bg-crimson hover:bg-crimsonDark text-white text-xs font-semibold uppercase tracking-[0.12em]">Publish to Live Website</button>
          <button type="button" data-do="download" class="px-5 py-2.5 border border-ink text-xs font-semibold uppercase tracking-[0.1em] hover:bg-stoneband">Download data.js Instead</button>
        </div>
      </form>
    </div>

    <div class="mt-6 border border-hairline p-6 bg-stoneband flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div>
        <div class="text-xs font-semibold uppercase tracking-[0.08em] text-ink">Method 2: Manual Upload</div>
        <p class="mt-1 text-xs text-graphite">Click “Download data.js Instead” above, then drag-and-drop <code class="text-ink">data.js</code> into your GitHub repository.</p>
      </div>
      ${hasDraft ? `<button type="button" data-do="discard-draft" class="px-4 py-2 border border-hairline bg-white text-xs text-graphite hover:text-crimson hover:border-crimson shrink-0">Discard Unpublished Draft</button>` : ''}
    </div>
  `;
}

// -------------------------------------------------------------------------
// GitHub Contents API Publisher
// -------------------------------------------------------------------------
async function publishToGitHub(repo, token) {
  if (!repo || !repo.includes('/')) {
    alert('Enter your repository in the format: username/repository-name (for example: tunc-tu/tunc-tu.github.io).');
    return;
  }
  if (!token) {
    alert('Paste your GitHub Personal Access Token.');
    return;
  }
  const btn = document.getElementById('publish-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Publishing...'; }

  const url = `https://api.github.com/repos/${repo}/contents/data.js`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json'
  };

  try {
    const old = await fetch(url, { headers, cache: 'no-store' });
    if (!old.ok) {
      throw new Error('Could not find data.js in that repository. Check the repository name and token.');
    }
    const { sha } = await old.json();
    const bytes = new TextEncoder().encode(fileText());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const content = btoa(binary);

    const res = await fetch(url, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ message: 'Update TUNC site content via Editorial Portal', content, sha })
    });
    if (!res.ok) {
      throw new Error('GitHub refused the update. Make sure the token has “Contents: Read and write” permission for this repository.');
    }
    localStorage.setItem('tunc-repo', repo);
    localStorage.removeItem(DRAFT_KEY);
    showNotice('Published! GitHub Pages will update in 1–2 minutes.');
    draw();
  } catch (e) {
    alert(e.message || 'Publish failed.');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Publish to Live Website'; }
  }
}

// -------------------------------------------------------------------------
// Event Delegation (Submits, Clicks, File Uploads)
// -------------------------------------------------------------------------
box.addEventListener('submit', async (e) => {
  e.preventDefault();
  const kind = e.target.dataset.form;
  const fd = new FormData(e.target);
  const v = Object.fromEntries(fd.entries());

  if (kind === 'login') {
    const hex = await sha256Hex(`${v.user}:${v.pass}`);
    loggedIn = (hex === LOGIN_HASH);
    if (!loggedIn) {
      showNotice('Wrong username or password.');
      return;
    }
    try {
      const draft = localStorage.getItem(DRAFT_KEY);
      if (draft && confirm('Resume your unpublished draft changes from this browser?')) {
        siteData = JSON.parse(draft);
        render();
      }
    } catch (err) {}
    draw();
    return;
  }

  if (kind === 'article') {
    const title = (v.title || '').trim();
    const summary = (v.summary || '').trim();
    const docUrl = (v.docUrl || '').trim();
    if (!title || !summary) {
      alert('Please enter both a Headline and a Short Summary.');
      return;
    }
    if (docUrl && !safeUrl(docUrl)) {
      alert('The Google Docs URL must start with https://');
      return;
    }

    const takeaways = (v.takeaways || '')
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean);
    const isFeatured = fd.get('featured') === 'on';
    const existing = (siteData.articles || []).find(x => x.id === editingArticleId);

    if (isFeatured) {
      (siteData.articles || []).forEach(x => { x.featured = false; });
    }

    const payload = {
      title,
      summary,
      author: (v.author || '').trim() || 'TUNC Editorial Desk',
      category: v.category || 'Arbitration',
      date: (v.date || '').trim() || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }),
      readTime: (v.readTime || '').trim(),
      docUrl,
      takeaways,
      body: (v.body || '').trim(),
      featured: isFeatured
    };

    if (pendingCoverImage !== null) {
      payload.coverImage = pendingCoverImage;
    } else if (!existing) {
      payload.coverImage = '';
    }

    if (existing) {
      Object.assign(existing, payload);
    } else {
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'article';
      siteData.articles.unshift({ id: `${slug}-${Date.now().toString(36)}`, ...payload });
    }

    editingArticleId = null;
    pendingCoverImage = null;
    saveDraft('Article saved locally. Go to the Publish tab when ready.');
    return;
  }

  if (kind === 'board') {
    siteData.editorialBoard = (siteData.editorialBoard || []).map((m, idx) => ({
      ...m,
      name: (v[`name_${idx}`] || '').trim() || m.name,
      role: (v[`role_${idx}`] || '').trim(),
      bio: (v[`bio_${idx}`] || '').trim()
    }));
    saveDraft('Editorial board saved locally. Publish when ready.');
    return;
  }

  if (kind === 'brand') {
    siteData.brand = {
      ...siteData.brand,
      shortName: (v.shortName || '').trim() || 'TUNC',
      publicationName: (v.publicationName || '').trim() || 'Research & Insights',
      clubFullName: (v.clubFullName || '').trim() || 'Thammasat University Negotiations Club',
      issueLabel: (v.issueLabel || '').trim(),
      scopeLabel: (v.scopeLabel || '').trim(),
      footerDescription: (v.footerDescription || '').trim(),
      submissionEmail: (v.submissionEmail || '').trim(),
      linkedinUrl: (v.linkedinUrl || '').trim(),
      instagramUrl: (v.instagramUrl || '').trim()
    };
    saveDraft('Brand settings saved locally. Publish when ready.');
    return;
  }

  if (kind === 'publish') {
    publishToGitHub((v.repo || '').trim(), (v.token || '').trim());
  }
});

box.addEventListener('click', (e) => {
  const tabBtn = e.target.closest('[data-tab]');
  if (tabBtn) {
    activeTab = tabBtn.dataset.tab;
    draw();
    box.scrollTop = 0;
    return;
  }

  const btn = e.target.closest('[data-do]');
  if (!btn) return;
  const action = btn.dataset.do;
  const id = btn.dataset.id;
  const idx = Number(btn.dataset.index);

  if (action === 'close') closePortal();
  if (action === 'new-article') {
    editingArticleId = null;
    pendingCoverImage = null;
    draw();
  }
  if (action === 'edit-article') {
    editingArticleId = id;
    pendingCoverImage = null;
    draw();
    box.scrollTop = 0;
  }
  if (action === 'feature-article') {
    siteData.articles.forEach(x => { x.featured = (x.id === id); });
    saveDraft('Lead article updated.');
  }
  if (action === 'delete-article' && confirm('Delete this article?')) {
    siteData.articles = siteData.articles.filter(x => x.id !== id);
    if (editingArticleId === id) {
      editingArticleId = null;
      pendingCoverImage = null;
    }
    saveDraft('Article deleted locally.');
  }
  if (action === 'remove-cover') {
    pendingCoverImage = '';
    draw();
  }
  if (action === 'add-member') {
    siteData.editorialBoard.push({
      id: 'eb-' + Date.now().toString(36),
      name: 'New Officer',
      role: 'Editor',
      bio: 'Faculty of Law, Thammasat University.',
      photo: ''
    });
    saveDraft('Officer added.');
  }
  if (action === 'delete-member' && confirm('Remove this board member?')) {
    siteData.editorialBoard.splice(idx, 1);
    saveDraft('Officer removed.');
  }
  if (action === 'remove-member-photo') {
    if (siteData.editorialBoard[idx]) {
      siteData.editorialBoard[idx].photo = '';
      saveDraft('Portrait removed.');
    }
  }
  if (action === 'reset-logo') {
    siteData.brand.logoImage = '';
    saveDraft('Reverted to default geometric TUNC emblem.');
  }
  if (action === 'download') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([fileText()], { type: 'text/javascript' }));
    link.download = 'data.js';
    link.click();
    showNotice('Downloaded data.js');
  }
  if (action === 'discard-draft' && confirm('Discard local unpublished edits and reload the live site data?')) {
    localStorage.removeItem(DRAFT_KEY);
    location.reload();
  }
});

box.addEventListener('change', async (e) => {
  const input = e.target;
  const uploadType = input.dataset && input.dataset.upload;
  if (!uploadType || !input.files || !input.files[0]) return;

  const file = input.files[0];
  try {
    if (uploadType === 'brand-logo') {
      const dataUrl = await compressImageFile(file, { maxWidth: 420, maxHeight: 160, preserveTransparency: true });
      siteData.brand.logoImage = dataUrl;
      saveDraft('TUNC logo uploaded! Publish when ready.');
    } else if (uploadType === 'member-photo') {
      const idx = Number(input.dataset.index);
      const dataUrl = await compressImageFile(file, { maxWidth: 480, cropRatio: 0.8, quality: 0.82 });
      if (siteData.editorialBoard[idx]) {
        siteData.editorialBoard[idx].photo = dataUrl;
        saveDraft('Portrait uploaded! Publish when ready.');
      }
    } else if (uploadType === 'article-cover') {
      const dataUrl = await compressImageFile(file, { maxWidth: 960, maxHeight: 720, quality: 0.82 });
      pendingCoverImage = dataUrl;
      draw();
      showNotice('Cover ready—click Save Changes / Add Article to apply.');
    }
  } catch (err) {
    alert(err.message || 'Image upload failed.');
  }
});

// Boot the site
route();
