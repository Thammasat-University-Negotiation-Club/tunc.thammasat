let siteData = window.SITE_DATA;

// Application State
let currentView = 'home'; // 'home' | 'article'
let activeArticleId = null;
let activeCategory = 'All';
let searchOpen = false;
let searchQuery = '';
let mobileNavOpen = false;
let submitModalOpen = false;
let statusMessageTimer = null;

// -------------------------------------------------------------------------
// Utility Helpers
// -------------------------------------------------------------------------
function esc(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getInitials(name) {
  if (!name) return 'TU';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function showNotice(message) {
  let el = document.getElementById('editorial-notice');
  if (!el) {
    el = document.createElement('div');
    el.id = 'editorial-notice';
    el.className = 'fixed bottom-6 right-6 z-[110] bg-charcoal text-white border-l-[3px] border-crimson px-5 py-3 text-xs font-sans tracking-wide max-w-sm';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.style.display = 'block';
  clearTimeout(statusMessageTimer);
  statusMessageTimer = setTimeout(() => {
    el.style.display = 'none';
  }, 3400);
}

function copyToClipboard(text, confirmMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => showNotice(confirmMsg),
      () => fallbackCopy(text, confirmMsg)
    );
    return;
  }
  fallbackCopy(text, confirmMsg);
}

function fallbackCopy(text, confirmMsg) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showNotice(confirmMsg);
  } catch (err) {
    showNotice('Unable to copy automatically.');
  }
  document.body.removeChild(ta);
}

function safeUrl(url) {
  const u = String(url || '').trim();
  return /^https?:\/\//i.test(u) ? u : '';
}

function safeImgSrc(src) {
  const s = String(src || '').trim();
  if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,/i.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

function docId(url) {
  const str = String(url || '').trim();
  const m = str.match(/\/d\/([\w-]{15,})/) || str.match(/[?&]id=([\w-]{15,})/);
  return m ? m[1] : '';
}

function coverHTML(article, variant = 'card') {
  const customCover = safeImgSrc(article.coverImage);
  const id = docId(article.docUrl);
  const src = customCover || (id ? `https://drive.google.com/thumbnail?id=${id}&sz=w1600` : '');
  if (!src) return '';

  const aspectClass = variant === 'lead'
    ? 'aspect-[16/10] max-h-[420px]'
    : variant === 'article'
      ? 'aspect-[16/10] max-h-[460px]'
      : 'aspect-[4/3]';

  const fallbackText = customCover
    ? 'Cover image could not be loaded.'
    : 'Cover preview unavailable. Set Google Doc sharing to “Anyone with the link can view”.';

  return `
    <div class="relative w-full ${aspectClass} border border-hairline bg-stoneband overflow-hidden">
      <span class="absolute inset-0 flex items-center justify-center p-4 text-center text-xs text-graphite">${fallbackText}</span>
      <img src="${esc(src)}" alt="Cover of ${esc(article.title)}" class="relative w-full h-full object-cover object-top" onerror="this.remove()" />
    </div>
  `;
}

// Minimalist geometric TUNC mark (sharp crimson-and-black SVG emblem)
function renderBrandMark() {
  const customLogo = safeImgSrc(siteData.brand.logoImage);
  if (customLogo) {
    return `<img src="${esc(customLogo)}" alt="${esc(siteData.brand.shortName)} Logo" class="h-7 w-auto max-w-[130px] object-contain shrink-0" />`;
  }
  return `
    <svg class="h-6 w-6 shrink-0" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="0" y="0" width="24" height="24" fill="#111111" />
      <polygon points="0,0 24,0 12,10" fill="#DB0011" />
      <rect x="10.5" y="10" width="3" height="10" fill="#FFFFFF" />
      <rect x="5" y="10" width="14" height="2.5" fill="#FFFFFF" />
    </svg>
  `;
}

function renderMetaLine(author, date, readTime) {
  const parts = [];
  if (author) parts.push(`<span class="font-medium text-ink">${esc(author)}</span>`);
  if (date) parts.push(`<span>${esc(date)}</span>`);
  if (readTime && readTime.trim()) parts.push(`<span>${esc(readTime.trim())}</span>`);
  return parts.join('<span>&middot;</span>');
}

// -------------------------------------------------------------------------
// Main Render Function
// -------------------------------------------------------------------------
function render() {
  document.title = `${siteData.brand.shortName} ${siteData.brand.publicationName} | ${siteData.brand.clubFullName}`;
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = `
   <!-- SINGLE-ROW INSTITUTIONAL MASTHEAD (DEEP RED) -->
    <header class="sticky top-0 z-30 bg-[#A31D24] text-white border-b border-[#80141B]">
      <div class="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div class="h-16 flex items-center justify-between gap-6">
          <!-- Brand Lockup -->
          <a href="#top" onclick="goHome(); return false;" class="flex items-center gap-3 min-w-0 group">
            ${renderBrandMark()}
            <span class="font-sans font-bold text-base tracking-[0.06em] text-white">${esc(siteData.brand.shortName)}</span>
            <span class="h-4 w-[1px] bg-white/35 shrink-0"></span>
            <span class="font-sans font-normal text-sm text-white/90 truncate group-hover:text-white transition-colors">${esc(siteData.brand.publicationName)}</span>
          </a>

          <!-- Desktop Navigation -->
          <div class="hidden lg:flex items-center gap-7">
            <nav class="flex items-center gap-6 text-[13px] font-medium text-white/90">
              <button type="button" onclick="navigateCategory('All')" class="hover:text-white transition-colors ${currentView === 'home' && activeCategory === 'All' ? 'text-white font-semibold' : ''}">All Research</button>
              <button type="button" onclick="navigateCategory('Arbitration')" class="hover:text-white transition-colors ${currentView === 'home' && activeCategory === 'Arbitration' ? 'text-white font-semibold' : ''}">Arbitration</button>
              <button type="button" onclick="navigateCategory('Mediation')" class="hover:text-white transition-colors ${currentView === 'home' && activeCategory === 'Mediation' ? 'text-white font-semibold' : ''}">Mediation</button>
              <button type="button" onclick="navigateCategory('Negotiation')" class="hover:text-white transition-colors ${currentView === 'home' && activeCategory === 'Negotiation' ? 'text-white font-semibold' : ''}">Negotiation</button>
              <button type="button" onclick="scrollToSection('editorial-board')" class="hover:text-white transition-colors">Editorial Board</button>
              <button type="button" onclick="openSubmitModal()" class="hover:text-white transition-colors">Submit</button>
            </nav>

            <!-- Inline Search Bar -->
            <div class="flex items-center border-l border-white/25 pl-5">
              ${searchOpen ? `
                <div class="flex items-center border-b border-white/75 pb-0.5">
                  <input
                    id="masthead-search"
                    type="text"
                    value="${esc(searchQuery)}"
                    oninput="updateSearch(this.value)"
                    placeholder="Search archive..."
                    class="w-40 text-xs text-white bg-transparent focus:outline-none placeholder:text-white/75"
                  />
                  <button type="button" onclick="toggleSearch(false)" class="text-white/80 hover:text-white ml-1.5 text-xs" aria-label="Close search">&times;</button>
                </div>
              ` : `
                <button type="button" onclick="toggleSearch(true)" class="text-white/85 hover:text-white transition-colors p-1" aria-label="Search">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
                    <circle cx="11" cy="11" r="7" />
                    <path stroke-linecap="square" d="M20 20l-3.5-3.5" />
                  </svg>
                </button>
              `}
            </div>
          </div>

          <!-- Mobile Menu Trigger -->
          <button type="button" onclick="toggleMobileNav()" class="lg:hidden p-2 text-white" aria-label="Menu">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.75" viewBox="0 0 24 24">
              <path stroke-linecap="square" d="${mobileNavOpen ? 'M6 6l12 12M6 18L18 6' : 'M4 7h16M4 12h16M4 17h16'}" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Mobile Navigation Drawer -->
      ${mobileNavOpen ? `
        <div class="lg:hidden border-t border-white/20 bg-[#8E181E] px-5 py-5 space-y-4">
          <div class="border-b border-white/20 pb-3">
            <input
              type="text"
              value="${esc(searchQuery)}"
              oninput="updateSearch(this.value)"
              placeholder="Search research archive..."
              class="w-full border border-white/30 bg-white/10 px-3 py-2 text-sm text-white placeholder:text-white/70 focus:outline-none focus:border-white"
            />
          </div>
          <nav class="flex flex-col space-y-3 text-sm font-medium text-white/90">
            <button type="button" onclick="navigateCategory('All'); toggleMobileNav();" class="text-left hover:text-white">All Research</button>
            <button type="button" onclick="navigateCategory('Arbitration'); toggleMobileNav();" class="text-left hover:text-white">Arbitration</button>
            <button type="button" onclick="navigateCategory('Mediation'); toggleMobileNav();" class="text-left hover:text-white">Mediation</button>
            <button type="button" onclick="navigateCategory('Negotiation'); toggleMobileNav();" class="text-left hover:text-white">Negotiation</button>
            <button type="button" onclick="scrollToSection('editorial-board'); toggleMobileNav();" class="text-left hover:text-white">Editorial Board</button>
            <button type="button" onclick="openSubmitModal(); toggleMobileNav();" class="text-left text-white font-semibold">Submit a Manuscript</button>
          </nav>
        </div>
      ` : ''}
    </header>

    <!-- MAIN CONTENT -->
    <main id="top" class="flex-grow">
      ${currentView === 'article' ? renderArticleReadingView() : renderHomeView()}
    </main>

    <!-- CHARCOAL INSTITUTIONAL FOOTER -->
    <footer class="bg-charcoal text-neutral-300 mt-auto">
      <div class="max-w-[1200px] mx-auto px-5 sm:px-8 pt-14 pb-10">
        <div class="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-neutral-800">
          <div class="md:col-span-5">
            <div class="flex items-center gap-2.5 text-white">
              <span class="w-2.5 h-2.5 bg-crimson inline-block"></span>
              <span class="font-sans font-bold text-sm tracking-[0.08em]">${esc(siteData.brand.shortName)}</span>
              <span class="text-neutral-600">|</span>
              <span class="font-sans text-sm text-neutral-300">${esc(siteData.brand.publicationName)}</span>
            </div>
            <p class="mt-4 text-xs leading-relaxed text-neutral-400 max-w-md">
              ${esc(siteData.brand.footerDescription)}
            </p>
          </div>

          <div class="md:col-span-4">
            <h3 class="text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-400 mb-4">Research Desks</h3>
            <ul class="space-y-2.5 text-xs text-neutral-300">
              <li><button type="button" onclick="navigateCategory('Arbitration')" class="hover:text-white transition-colors">International Arbitration</button></li>
              <li><button type="button" onclick="navigateCategory('Mediation')" class="hover:text-white transition-colors">Commercial Mediation</button></li>
              <li><button type="button" onclick="navigateCategory('Negotiation')" class="hover:text-white transition-colors">Strategic Negotiation</button></li>
              <li><button type="button" onclick="scrollToSection('editorial-board')" class="hover:text-white transition-colors">Editorial Board</button></li>
            </ul>
          </div>

          <div class="md:col-span-3">
            <h3 class="text-[11px] font-semibold uppercase tracking-[0.12em] text-neutral-400 mb-4">Channels</h3>
            <ul class="space-y-2.5 text-xs text-neutral-300">
              ${safeUrl(siteData.brand.linkedinUrl) ? `<li><a href="${esc(safeUrl(siteData.brand.linkedinUrl))}" target="_blank" rel="noopener noreferrer" class="hover:text-white transition-colors">LinkedIn</a></li>` : ''}
              ${safeUrl(siteData.brand.instagramUrl) ? `<li><a href="${esc(safeUrl(siteData.brand.instagramUrl))}" target="_blank" rel="noopener noreferrer" class="hover:text-white transition-colors">Instagram</a></li>` : ''}
              ${siteData.brand.submissionEmail ? `<li><a href="mailto:${esc(siteData.brand.submissionEmail)}" class="hover:text-white transition-colors">${esc(siteData.brand.submissionEmail)}</a></li>` : ''}
            </ul>
          </div>
        </div>

        <div class="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-neutral-500">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <p id="copyright-trigger" class="select-none">&copy; 2026 ${esc(siteData.brand.clubFullName)}. All rights reserved.</p>
            <a href="#owner" class="text-neutral-600 hover:text-neutral-300 transition-colors">Editorial Portal</a>
          </div>
          <p>Academic commentary only; does not constitute formal legal advice.</p>
        </div>
      </div>
    </footer>

    <!-- MODALS -->
    ${submitModalOpen ? renderSubmitModal() : ''}
  `;

  // Hidden triple-click trigger on copyright text
  const cp = document.getElementById('copyright-trigger');
  if (cp) {
    cp.addEventListener('click', (e) => {
      if (e.detail === 3 && typeof openPortal === 'function') openPortal();
    });
  }
}

// -------------------------------------------------------------------------
// HOME VIEW (Issue Lead Grid + Archive Index + Editorial Board)
// -------------------------------------------------------------------------
function renderHomeView() {
  const articles = Array.isArray(siteData.articles) ? siteData.articles : [];
  const leadArticle = articles.find(a => a.featured) || articles[0] || null;
  const latestBriefs = articles.filter(a => !leadArticle || a.id !== leadArticle.id).slice(0, 3);

  const q = searchQuery.trim().toLowerCase();
  const filtered = articles.filter(a => {
    const matchCat = activeCategory === 'All' || a.category === activeCategory;
    const matchQuery = !q ||
      (a.title || '').toLowerCase().includes(q) ||
      (a.summary || '').toLowerCase().includes(q) ||
      (a.author || '').toLowerCase().includes(q) ||
      (a.category || '').toLowerCase().includes(q);
    return matchCat && matchQuery;
  });

  const leadCover = leadArticle ? coverHTML(leadArticle, 'lead') : '';

  return `
    <!-- EDITORIAL ISSUE LEAD GRID -->
    <section class="bg-white border-b border-hairline">
      <div class="max-w-[1200px] mx-auto px-5 sm:px-8">
        <!-- Thin Metadata Strip -->
        <div class="py-3 border-b border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] uppercase tracking-[0.12em] text-graphite font-medium">
          <span>${esc(siteData.brand.issueLabel)}</span>
          <span>${esc(siteData.brand.scopeLabel)}</span>
        </div>

        <!-- Asymmetric 12-Column Grid -->
        <div class="grid grid-cols-1 lg:grid-cols-12">
          <!-- Left 8 Columns: Lead Analysis -->
          <div class="lg:col-span-8 py-10 lg:py-12 lg:pr-10 border-b lg:border-b-0 lg:border-r border-hairline">
            ${leadArticle ? `
              <article class="group">
                <div class="text-[11px] font-semibold uppercase tracking-[0.14em] text-crimson">
                  ${esc(leadArticle.category)}
                </div>
                <h1 onclick="openArticle('${esc(leadArticle.id)}')" class="mt-3 font-serif font-medium text-[32px] sm:text-[40px] lg:text-[42px] leading-[1.14] tracking-[-0.015em] text-ink cursor-pointer group-hover:underline decoration-1 underline-offset-4">
                  ${esc(leadArticle.title)}
                </h1>
                <p class="mt-5 font-serif text-lg leading-relaxed text-graphite max-w-2xl">
                  ${esc(leadArticle.summary)}
                </p>
                <div class="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-graphite">
                  ${renderMetaLine(leadArticle.author, leadArticle.date, leadArticle.readTime)}
                </div>

                ${leadCover ? `<div class="mt-7 cursor-pointer" onclick="openArticle('${esc(leadArticle.id)}')">${leadCover}</div>` : ''}

                <div class="mt-7">
                  <button type="button" onclick="openArticle('${esc(leadArticle.id)}')" class="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-ink hover:text-crimson transition-colors">
                    <span>Read analysis</span>
                    <span aria-hidden="true">&rarr;</span>
                  </button>
                </div>
              </article>
            ` : `
              <p class="text-sm text-graphite">No articles published yet.</p>
            `}
          </div>

          <!-- Right 4 Columns: Latest Briefs -->
          <div class="lg:col-span-4 py-10 lg:py-12 lg:pl-9 flex flex-col">
            <div class="text-[11px] font-semibold uppercase tracking-[0.14em] text-graphite pb-4 border-b border-hairline">
              Latest Briefs
            </div>
            <div class="divide-y divide-hairline">
              ${latestBriefs.map(brief => `
                <article onclick="openArticle('${esc(brief.id)}')" class="py-5 first:pt-5 last:pb-0 cursor-pointer group">
                  <div class="text-[10px] font-semibold uppercase tracking-[0.14em] text-crimson">
                    ${esc(brief.category)}
                  </div>
                  <h2 class="mt-1.5 font-serif font-medium text-[19px] leading-[1.3] text-ink group-hover:underline decoration-1 underline-offset-4">
                    ${esc(brief.title)}
                  </h2>
                  <div class="mt-2.5 flex flex-wrap items-center gap-x-2 text-[11px] text-graphite">
                    ${renderMetaLine(brief.author, brief.date, '')}
                  </div>
                </article>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- RESEARCH ARCHIVE INDEX -->
    <section id="research-archive" class="bg-white py-16">
      <div class="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div class="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-hairline pb-4">
          <div>
            <h2 class="font-serif text-2xl sm:text-[28px] font-medium text-ink">Research Archive</h2>
          </div>

          <!-- Filter Bar with Sharp Active Underline -->
          <div class="flex flex-wrap items-center justify-between md:justify-end gap-6">
            <div class="flex flex-wrap items-center gap-x-6 gap-y-2 -mb-[17px]">
              ${['All', 'Arbitration', 'Mediation', 'Negotiation', 'Guest Articles', 'Foreign Publications'].map(cat => `
                <button
                  type="button"
                  onclick="setCategory('${cat}')"
                  class="pb-4 text-xs font-medium uppercase tracking-[0.1em] border-b-2 transition-colors ${
                    activeCategory === cat
                      ? 'border-crimson text-ink font-semibold'
                      : 'border-transparent text-graphite hover:text-ink'
                  }"
                >
                  ${cat}
                </button>
              `).join('')}
            </div>
            <span class="text-[11px] uppercase tracking-[0.1em] text-graphite hidden sm:inline">
              ${filtered.length} ${filtered.length === 1 ? 'Article' : 'Articles'}
            </span>
          </div>
        </div>

        ${searchQuery.trim() ? `
          <div class="pt-5 flex items-center justify-between text-xs text-graphite">
            <span>Showing results for "<strong class="text-ink">${esc(searchQuery)}</strong>"</span>
            <button type="button" onclick="clearSearch()" class="text-crimson hover:underline">Clear search</button>
          </div>
        ` : ''}
        <!-- 3-Column Hairline Editorial Grid -->
        ${filtered.length > 0 ? `
          <div class="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-9 gap-y-12">
            ${filtered.map(art => {
              const cardCover = coverHTML(art, 'card');
              return `
                <article onclick="openArticle('${esc(art.id)}')" class="border-t border-hairline pt-5 cursor-pointer group flex flex-col justify-between">
                  <div>
                    ${cardCover ? `<div class="mb-4">${cardCover}</div>` : ''}
                    <div class="text-[10px] font-semibold uppercase tracking-[0.14em] text-crimson">
                      ${esc(art.category)}
                    </div>
                    <h3 class="mt-2 font-serif font-medium text-[21px] leading-[1.28] text-ink group-hover:underline decoration-1 underline-offset-4">
                      ${esc(art.title)}
                    </h3>
                    <p class="mt-3 text-sm leading-relaxed text-graphite clamp-3">
                      ${esc(art.summary)}
                    </p>
                  </div>
                  <div class="mt-5 flex flex-wrap items-center gap-x-2 text-[11px] text-graphite">
                    ${renderMetaLine(art.author, art.date, '')}
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="py-16 text-center border-b border-hairline">
            <p class="font-serif text-lg text-graphite">No publications match the current filter.</p>
            <button type="button" onclick="resetArchive()" class="mt-4 text-xs font-semibold uppercase tracking-[0.12em] text-crimson hover:underline">
              View all research
            </button>
          </div>
        `}
      </div>
    </section>

    <!-- EDITORIAL BOARD DIRECTORY (Stone Band) -->
    <section id="editorial-board" class="bg-stoneband border-t border-b border-hairline py-16">
      <div class="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div class="max-w-xl pb-10">
          <div class="text-[11px] font-semibold uppercase tracking-[0.14em] text-crimson">Governance</div>
          <h2 class="mt-2 font-serif text-2xl sm:text-[28px] font-medium text-ink">Editorial Board</h2>
          <p class="mt-2 text-sm text-graphite leading-relaxed">
            Academic officers overseeing manuscript selection, legal verification, and monthly publication standards.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-x-9 gap-y-12">
          ${(siteData.editorialBoard || []).map(member => {
            const photoSrc = safeImgSrc(member.photo);
            return `
              <div class="board-card flex flex-col">
                <div class="aspect-[4/5] w-full bg-white border border-hairline overflow-hidden flex items-center justify-center">
                  ${photoSrc ? `
                    <img
                      src="${esc(photoSrc)}"
                      alt="${esc(member.name)}"
                      class="board-portrait w-full h-full object-cover object-top"
                    />
                  ` : `
                    <div class="w-full h-full bg-[#ECECE9] flex items-center justify-center">
                      <span class="font-serif text-4xl font-normal tracking-wider text-graphite">${esc(getInitials(member.name))}</span>
                    </div>
                  `}
                </div>
                <div class="pt-4 mt-4 border-t border-hairline">
                  <h3 class="font-serif text-[21px] font-medium text-ink leading-snug">${esc(member.name)}</h3>
                  <div class="mt-1 text-[11px] font-semibold uppercase tracking-[0.11em] text-crimson">${esc(member.role)}</div>
                  <p class="mt-3 text-xs leading-relaxed text-graphite">${esc(member.bio)}</p>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </section>
  `;
}

// -------------------------------------------------------------------------
// ARTICLE READING VIEW
// -------------------------------------------------------------------------
function renderArticleReadingView() {
  const article = (siteData.articles || []).find(a => a.id === activeArticleId);
  if (!article) {
    goHome();
    return '';
  }

  const paragraphs = (article.body || '').split(/\n\s*\n/).filter(p => p.trim().length > 0);
  const takeaways = Array.isArray(article.takeaways) ? article.takeaways.filter(t => t.trim().length > 0) : [];
  const artCover = coverHTML(article, 'article');
  const externalDoc = safeUrl(article.docUrl);

  return `
    <article class="bg-white py-12 sm:py-16">
      <div class="max-w-[680px] mx-auto px-5 sm:px-6">
        <button type="button" onclick="goHome()" class="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-graphite hover:text-ink transition-colors">
          <span aria-hidden="true">&larr;</span>
          <span>Back to Research</span>
        </button>

        <div class="mt-8 text-[11px] font-semibold uppercase tracking-[0.14em] text-crimson">
          ${esc(article.category)}
        </div>
        <h1 class="mt-3 font-serif font-medium text-[32px] sm:text-[42px] leading-[1.15] tracking-[-0.015em] text-ink">
          ${esc(article.title)}
        </h1>
        <p class="mt-4 font-serif text-lg sm:text-xl leading-relaxed text-graphite">
          ${esc(article.summary)}
        </p>

        <div class="mt-7 py-3.5 border-t border-b border-hairline flex flex-wrap items-center justify-between gap-2 text-xs text-graphite">
          <div>
            By <span class="font-semibold text-ink">${esc(article.author)}</span>
          </div>
          <div class="flex items-center gap-2.5">
            ${article.date ? `<span>${esc(article.date)}</span>` : ''}
            ${article.date && article.readTime && article.readTime.trim() ? '<span>&middot;</span>' : ''}
            ${article.readTime && article.readTime.trim() ? `<span>${esc(article.readTime.trim())}</span>` : ''}
          </div>
        </div>

        ${artCover ? `<div class="mt-8">${artCover}</div>` : ''}

        ${externalDoc ? `
          <a href="${esc(externalDoc)}" target="_blank" rel="noopener noreferrer" class="mt-6 flex items-center justify-center gap-2 bg-crimson hover:bg-crimsonDark text-white py-3.5 px-6 text-xs font-semibold uppercase tracking-[0.12em] transition-colors">
            <span>${/\.pdf(\?|$)/i.test(externalDoc) || /drive\.google\.com\/file/i.test(externalDoc) ? 'Read Full Paper (PDF)' : 'Read Full Paper on Google Docs'}</span>
            <span aria-hidden="true">&nearr;</span>
          </a>
        ` : ''}

        ${takeaways.length > 0 ? `
          <aside class="my-9 bg-stoneband border-l-[3px] border-crimson p-6">
            <div class="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink mb-3">Key Takeaways</div>
            <ul class="space-y-2.5 text-sm leading-relaxed text-ink list-disc pl-4">
              ${takeaways.map(item => `<li>${esc(item)}</li>`).join('')}
            </ul>
          </aside>
        ` : ''}

        ${paragraphs.length > 0 ? `
          <div class="article-prose mt-8">
            ${paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}
          </div>
        ` : ''}

        <div class="mt-12 pt-6 border-t border-hairline flex flex-wrap items-center justify-between gap-4">
          <button type="button" onclick="goHome()" class="text-xs font-semibold uppercase tracking-[0.12em] text-graphite hover:text-ink">
            &larr; Return to Archive
          </button>
          <div class="flex items-center gap-5">
            <button type="button" onclick="copyCitation('${esc(article.id)}')" class="text-xs font-semibold uppercase tracking-[0.12em] text-ink hover:text-crimson transition-colors">
              Copy Citation
            </button>
            <span class="text-hairline">|</span>
            <button type="button" onclick="copyArticleLink()" class="text-xs font-semibold uppercase tracking-[0.12em] text-ink hover:text-crimson transition-colors">
              Copy Link
            </button>
          </div>
        </div>
      </div>
    </article>
  `;
}

// -------------------------------------------------------------------------
// SUBMIT A MANUSCRIPT MODAL
// -------------------------------------------------------------------------
function renderSubmitModal() {
  return `
    <div class="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onclick="if(event.target===this) closeSubmitModal()">
      <div class="bg-white border border-ink max-w-lg w-full p-7 sm:p-9">
        <div class="flex items-start justify-between border-b border-hairline pb-4">
          <div>
            <div class="text-[10px] font-semibold uppercase tracking-[0.14em] text-crimson">Editorial Desk</div>
            <h2 class="mt-1 font-serif text-2xl font-medium text-ink">Submit a Manuscript</h2>
          </div>
          <button type="button" onclick="closeSubmitModal()" class="text-graphite hover:text-ink text-xl leading-none" aria-label="Close">&times;</button>
        </div>
        <div class="mt-5 space-y-4 text-sm text-graphite leading-relaxed">
          <p>
            ${esc(siteData.brand.shortName)} ${esc(siteData.brand.publicationName)} welcomes concise analytical briefs, case notes, and strategic commentary on <strong class="text-ink font-medium">international arbitration, mediation, and negotiation</strong>.
          </p>
          <div class="bg-stoneband border-l-[3px] border-crimson p-4 text-xs text-ink space-y-1.5">
            <div><span class="font-semibold">Length:</span> 800 to 1,500 words</div>
<div><span class="font-semibold">Format:</span> PDF (.pdf), Microsoft Word (.docx), or Google Docs link</div>            
<div><span class="font-semibold">Required:</span> Headline, 2–3 key takeaways, and author affiliation</div>
          </div>
          <p class="text-xs">
            Direct submissions and editorial inquiries to:
            <a href="mailto:${esc(siteData.brand.submissionEmail)}" class="text-crimson font-medium underline ml-1">${esc(siteData.brand.submissionEmail)}</a>
          </p>
        </div>
        <div class="mt-7 pt-4 border-t border-hairline flex justify-end">
          <button type="button" onclick="closeSubmitModal()" class="px-5 py-2 bg-ink text-white text-xs font-semibold uppercase tracking-[0.12em] hover:bg-charcoal">
            Close
          </button>
        </div>
      </div>
    </div>
  `;
}

// -------------------------------------------------------------------------
// Navigation & Interactions
// -------------------------------------------------------------------------
function goHome() {
  if (location.hash) {
    history.pushState(null, '', location.pathname + location.search);
  }
  currentView = 'home';
  activeArticleId = null;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openArticle(id) {
  activeArticleId = id;
  currentView = 'article';
  history.pushState(null, '', '#' + id);
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function navigateCategory(cat) {
  activeCategory = cat;
  currentView = 'home';
  activeArticleId = null;
  if (location.hash && location.hash !== '#owner') {
    history.pushState(null, '', location.pathname + location.search);
  }
  render();
  const target = document.getElementById('research-archive');
  if (target) target.scrollIntoView({ behavior: 'smooth' });
}

function setCategory(cat) {
  activeCategory = cat;
  render();
}

function scrollToSection(sectionId) {
  if (currentView !== 'home') {
    currentView = 'home';
    activeArticleId = null;
    render();
  }
  setTimeout(() => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }, 20);
}

function toggleSearch(open) {
  searchOpen = open;
  if (!open) searchQuery = '';
  render();
  if (open) {
    const input = document.getElementById('masthead-search');
    if (input) input.focus();
  }
}

function updateSearch(val) {
  searchQuery = val;
  if (currentView !== 'home') {
    currentView = 'home';
    activeArticleId = null;
  }
  render();
  const input = document.getElementById('masthead-search');
  if (input) {
    input.focus();
    input.setSelectionRange(val.length, val.length);
  }
}

function clearSearch() {
  searchQuery = '';
  render();
}

function resetArchive() {
  activeCategory = 'All';
  searchQuery = '';
  render();
}

function toggleMobileNav() {
  mobileNavOpen = !mobileNavOpen;
  render();
}

function openSubmitModal() {
  submitModalOpen = true;
  render();
}

function closeSubmitModal() {
  submitModalOpen = false;
  render();
}

function copyCitation(id) {
  const a = (siteData.articles || []).find(x => x.id === id);
  if (!a) return;
  const cite = `${a.author}, "${a.title}," ${siteData.brand.shortName} ${siteData.brand.publicationName} (${a.date}).`;
  copyToClipboard(cite, 'Citation copied.');
}

function copyArticleLink() {
  copyToClipboard(window.location.href, 'Link copied.');
}

function route() {
  const hash = location.hash.slice(1);
  if (hash === 'owner' || hash === 'edit') {
    currentView = 'home';
    activeArticleId = null;
    render();
    if (typeof openPortal === 'function') openPortal();
    return;
  }
  const found = (siteData.articles || []).some(a => a.id === hash);
  currentView = found ? 'article' : 'home';
  activeArticleId = found ? hash : null;
  render();
}

window.addEventListener('hashchange', route);
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
    e.preventDefault();
    if (typeof openPortal === 'function') openPortal();
  }
});
