// Checks that only read the files. They find what a browser can't see: that one of several copies was changed alone.
import { HOME } from './browser.mjs';
import { AD_MEMORY, ALSO_SERVED, KEPT_OFF, PAGES, ROOT, TWINS, UNTOUCHED, addressOf, masked } from './table.mjs';

const same = (a, b) => a.length === b.length && a.every((line, i) => line === b[i]);
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

// The addresses and form numbers a page may name, and how often. Everything that leads to a form or a checkout.
const ADDRESSES = /(?:form\.typeform\.com\/to\/\w+|FORM_ID\s*=\s*['"]\w+|commas\.com\/checkout\/\w+|whop\.com\/checkout\/\w+|fanbasis\.com\/[\w/-]+|script\.google\.com\/[\w/.-]+|api\.web3forms\.com\/\w+)/g;
const plain = found => found.replace(/^FORM_ID\s*=\s*['"]/, 'form.typeform.com/to/');
// Pictures, styles, scripts and links in the page itself.
const NAMED = /(?:\s(?:data-)?(?:src|href|poster)=|url\()["']([^"'<>\s]+)["']/g;

export function fileChecks(site) {
  const checks = [];
  const check = (page, name, look) => checks.push({ page, name, readsFiles: true, run: async () => look() });
  const text = page => site.text(PAGES[page].file);

  // ── Every page is known ──
  check('all pages', 'every page of the site is in the table', () => [
    ...site.pages.filter(file => !Object.values(PAGES).some(page => page.file === file))
      .map(file => `${addressOf(file)} is new and not in the table: nobody checks what it passes on`),
    ...Object.entries(PAGES).filter(([, page]) => !site.has(page.file)).map(([page]) => `${page} is gone`),
  ]);

  // ── The addresses that vercel.json leads somewhere ──
  check('all pages', 'vercel.json serves the addresses in the table, and does nothing else', () => {
    const { rewrites = [], ...more } = JSON.parse(site.text('vercel.json'));
    const known = Object.entries(ALSO_SERVED).flatMap(([address, page]) => [[address, page], [address + '/', page]]);
    return [
      // Forwarding and headers change what a visitor gets, and the visits here run without them.
      ...Object.keys(more).filter(key => key !== '$schema').map(key => `vercel.json has "${key}", which these checks don't know: site.mjs has to learn it first`),
      ...known.filter(([address, page]) => (site.serve(address) || {}).file !== PAGES[page].file).map(([address, page]) => `${address} no longer opens ${page}`),
      ...rewrites.map(rule => rule.source.replace(':name', 'name')).filter(address => !known.some(([one]) => one === address)).map(address => `${address} is new and not in the table`),
    ];
  });

  // ── What lies beside the pages ──
  check('all pages', 'nothing in the root takes a page off the live site, or answers in its place', () => {
    const known = [...ROOT, ...Object.values(PAGES).map(page => page.file.split('/')[0])];
    return [
      ...site.inRoot.filter(name => !known.includes(name)).map(name => `${name} is new in the root and not in the table: once git holds it, it could change what the live site serves`),
      ...site.keptOff.filter(line => !KEPT_OFF.includes(line)).map(line => `.vercelignore keeps "${line}" off the live site, the table doesn't know that`),
      ...KEPT_OFF.filter(line => !site.keptOff.includes(line)).map(line => `.vercelignore no longer keeps ${line} off the live site`),
    ];
  });

  // ── Every file and page of ours that a page names ──
  for (const [page, row] of Object.entries(PAGES)) {
    check(page, 'every picture, file and page of ours that it names is there', () => {
      const named = [...text(page).matchAll(NAMED)].map(m => new URL(m[1], HOME + page)).filter(url => url.origin === HOME);
      return [...new Set(named.map(url => url.pathname))].filter(address => !site.serve(address)).map(address => `${address} is not there`);
    });
    // Meta's script sends the address of the page along, so a lead's name has to leave it first.
    if (row.named) check(page, 'takes the name out of the address before Meta\'s script is called', () => {
      const cleans = text(page).indexOf('history.replaceState('), calls = text(page).indexOf('connect.facebook.net/en_US/fbevents.js');
      return cleans !== -1 && cleans < calls ? [] : ['Meta\'s script is called first, and could still read the name'];
    });
  }

  // ── The page nobody touches ──
  for (const [page, fingerprint] of Object.entries(UNTOUCHED)) {
    check(page, 'nobody has touched this page', () => {
      const now = site.fingerprint(PAGES[page].file);
      return now === fingerprint ? [] : [`the file was changed: its fingerprint is ${now.slice(0, 12)}, not ${fingerprint.slice(0, 12)}. This page only changes when the owner asks for it`];
    });
  }

  // ── The copies of the ad memory ──
  const blockOf = page => {
    const all = text(page);
    const from = all.indexOf(AD_MEMORY.from), to = all.indexOf(AD_MEMORY.to);
    return from === -1 || to === -1 ? null : { lines: all.slice(from, to).split('\n'), start: lineOf(all, from) };
  };
  const copies = () => AD_MEMORY.pages.map(page => ({ page, block: site.has(PAGES[page].file) ? blockOf(page) : null }));
  const untouched = page => page in UNTOUCHED && site.fingerprint(PAGES[page].file) === UNTOUCHED[page];
  for (const page of AD_MEMORY.pages) {
    check(page, 'its copy of the ad memory is the same as on the other pages', () => {
      const all = copies();
      const mine = all.find(copy => copy.page === page).block;
      if (!mine) return ['the block that remembers the ad is gone'];
      // Which page was changed? Not the one that nobody may touch, as long as it is as it was. Otherwise the one that says
      // something else than most.
      const agree = block => all.filter(copy => copy.block && same(copy.block.lines, block.lines)).length;
      const sure = all.find(copy => copy.block && untouched(copy.page));
      if (sure ? same(mine.lines, sure.block.lines) : agree(mine) > all.length / 2) return [];
      const other = sure || all.filter(copy => copy.block && copy.page !== page).sort((a, b) => agree(b.block) - agree(a.block))[0];
      if (!other) return ['no other page has the block any more'];
      const at = [...mine.lines, undefined].findIndex((line, i) => line !== other.block.lines[i]);
      return [`line ${mine.start + at} is not the same as on ${other.page}: "${(mine.lines[at] || '').trim().slice(0, 90)}"${sure ? `. All copies change together, and ${other.page} only when the owner asks for it` : ''}`];
    });
  }
  check('all pages', 'no page has an ad memory the table does not know', () => site.pages.map(addressOf)
    .filter(page => PAGES[page] && !AD_MEMORY.pages.includes(page) && text(page).includes(AD_MEMORY.from))
    .map(page => `${page} has the block, but is not in the list of pages whose copies are compared`));

  // ── The two checkout pages ──
  const [one, two] = TWINS.pages;
  const plainLine = line => TWINS.words.reduce((out, word) => out.replace(word, '…'), line);
  for (const page of TWINS.pages) {
    const other = page === one ? two : one;
    check(page, `is still the twin of ${other}`, () => {
      const a = text(one).split('\n'), b = text(two).split('\n');
      const rows = [...Array(Math.max(a.length, b.length)).keys()].filter(i => a[i] !== b[i]);
      const wrong = rows.filter(i => a[i] === undefined || b[i] === undefined || plainLine(a[i]) !== plainLine(b[i]));
      if (!wrong.length && rows.length === TWINS.lines) return [];
      // Which one was changed? The one that is no longer as it was. If that can't be told, both are named.
      const changed = TWINS.pages.filter(p => !site.fingerprint(PAGES[p].file).startsWith(TWINS.asOf[p]));
      if (changed.length === 1 && changed[0] !== page) return [];
      return [wrong.length
        ? `line ${wrong[0] + 1} is not the same on both: ${one} "${(a[wrong[0]] || 'nothing').trim().slice(0, 80)}", ${two} "${(b[wrong[0]] || 'nothing').trim().slice(0, 80)}". What changes on one has to change on the other`
        : `price, checkout or page name differ in ${rows.length} lines, the table says ${TWINS.lines}: one of them was changed on one page only`];
    });
  }

  // ── When somebody sends the link in a chat ──
  // Facebook takes og:url for the page's real address: whoever taps the preview goes there.
  for (const [page, row] of Object.entries(PAGES)) {
    check(page, 'names itself, and a picture of this site, when it is shared', () => {
      const [address, picture] = ['og:url', 'og:image'].map(name => (text(page).match(new RegExp(`property="${name}" content="([^"]*)"`)) || [])[1]);
      const wrong = [];
      if (row.shared && !(address && picture)) wrong.push('the preview is gone');
      if (address && address !== HOME + page) wrong.push(`its own address is given as ${address}, not ${HOME}${page}`);
      if (picture && !(picture.startsWith(HOME + '/') && site.has(picture.slice(HOME.length + 1)))) wrong.push(`the picture is ${picture}, which is not one of this site`);
      return wrong;
    });
  }

  // ── Form and checkout numbers ──
  for (const [page, row] of Object.entries(PAGES)) {
    check(page, 'names only the form and the checkout from the table', () => {
      if (!site.has(row.file)) return ['the page is gone'];
      const all = text(page);
      const found = [...all.matchAll(ADDRESSES)].map(m => ({ address: masked(plain(m[0])), line: lineOf(all, m.index) }));
      const want = row.names || {};
      const strangers = found.filter(f => !(f.address in want)).map(f => `line ${f.line} names ${f.address}, the table says ${Object.keys(want).join(' or ') || 'none'}`);
      const counts = Object.entries(want).map(([address, times]) => [address, times, found.filter(f => f.address === address).length])
        .filter(([, times, now]) => times !== now).map(([address, times, now]) => `${address} stands here ${now} times, the table says ${times}`);
      return [...strangers, ...counts];
    });
  }

  return checks;
}
