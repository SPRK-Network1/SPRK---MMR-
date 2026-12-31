// The proof that every check can turn red.
//
// Each fault below is built into the pages while they are read (never into a file), then the checks run that have to
// find it. A check counts as proven when it is green on the pages as they are and turns red with the complaint that
// belongs to the fault. At the end no check may be left that was never seen red.
//
// A page was changed and a fault "can't be built in" any more? Then its text has to be looked up again here.
import { allChecks, idOf, runAll, runAndLookAgain } from './checks.mjs';
import { openSite } from './site.mjs';
import { AD_MEMORY, PAGES, VISITS, addressOf } from './table.mjs';

const OLD_FORM = 'https://form.typeform.com/to/csiL88ZN';
const FILES = Object.fromEntries(Object.entries(PAGES).map(([page, row]) => [page, row.file]));
const PARTNERS = ['/ID1', '/ID2', '/ID3', '/ID4', '/ID5', '/ID6', '/ID7', '/ID8'];
const FUNNELS = ['/Funnel1', '/Funnel2'];

const edit = (page, find, put, times = 1) => ({ file: FILES[page], find, put, times });
const everywhere = (pages, find, put, times) => pages.map(page => edit(page, find, put, times));
// [page, how the check's name begins, the complaint]
const rows = (pages, names, complaint) => pages.flatMap(page => names.map(name => [page, name, complaint]));

const [PAID, PLACEMENT, EXTRA, COMPUTER, SECOND, BIO, NO_TAGS, LATER, NOTHING_KEPT, BLOCKED, NO_SCRIPTS] = Object.keys(VISITS);
const visitsOf = page => Object.keys(PAGES[page].arrives);
const OPENS = 'opens cleanly', NAMES = 'names only the form', PRESS = 'tells Meta of a press once';

const READ_TAB = `try { saved = JSON.parse(sessionStorage.getItem(STORE) || '{}'); } catch (e) {}`;
const NEW_AD_WINS = 'if (inUrl && !handed && rank(inUrl) >= rank(kept.tags)) {';

export const FAULTS = [
  // ── Files ──
  { name: 'a new page that nobody put into the table', edits: [{ file: 'New/index.html', newFile: true, put: '<!doctype html><title>New</title>' }],
    red: [['all pages', 'every page of the site', /^\/New is new/]] },
  { name: 'one word changed on /slp', edits: [edit('/slp', 'Not everyone gets in.', 'Not everybody gets in.')],
    red: [['/slp', 'nobody has touched', /the file was changed/]] },
  ...AD_MEMORY.pages.map(page => ({
    name: `the ad memory is changed on ${page} only`, edits: [edit(page, 'var MAX_AGE   = 90 * DAY;', 'var MAX_AGE   = 30 * DAY;')],
    red: [[page, 'its copy of the ad memory', /MAX_AGE {3}= 30 \* DAY/]], green: AD_MEMORY.pages.filter(other => other !== page).map(other => [other, 'its copy of the ad memory']),
  })),
  { name: 'a page gets the ad memory without being put into the list', edits: [edit('/test', '<!-- ═══ Attribution passthrough', `${AD_MEMORY.from} -->\n  <!-- ═══ Attribution passthrough`)],
    red: [['all pages', 'no page has an ad memory', /^\/test has the block/]] },
  ...FUNNELS.map((page, i) => ({
    name: `a repair goes into ${page} only`, edits: [edit(page, `fbc = readCookie('_fbc') || '';`, `fbc = readCookie('_fbc') || 'none';`)],
    red: [[page, 'is still the twin', /is not the same on both/]], green: [[FUNNELS[1 - i], 'is still the twin']],
  })),
  { name: 'one button of /Funnel2 leads to the $1 checkout', edits: [edit('/Funnel2', 'data-cta="close" href="https://commas.com/checkout/V2ZDOAOhU9Wh0"', 'data-cta="close" href="https://commas.com/checkout/NK1MpM9wC0vOQys"')],
    red: [['/Funnel2', 'is still the twin', /changed on one page only/], ['/Funnel2', NAMES, /stands here 6 times, the table says 7/], ['/Funnel2', NO_SCRIPTS, /^close: leads to .*NK1MpM9wC0vOQys/]], green: [['/Funnel1', 'is still the twin']] },
  { name: 'one button of /Funnel1 leads to the $37 checkout', edits: [edit('/Funnel1', 'data-cta="nav" href="https://commas.com/checkout/NK1MpM9wC0vOQys"', 'data-cta="nav" href="https://commas.com/checkout/V2ZDOAOhU9Wh0"')],
    red: [['/Funnel1', NAMES, /names commas\.com\/checkout\/V2ZDOAOhU9Wh0/], ['/Funnel1', NO_SCRIPTS, /^nav: leads to .*V2ZDOAOhU9Wh0/]] },
  { name: 'every page gets a button to the old form', edits: everywhere(Object.keys(PAGES), '</body>', `<a href="${OLD_FORM}">Apply</a></body>`),
    red: [...rows(Object.keys(PAGES), [NAMES], /names form\.typeform\.com\/to\/csiL88ZN/), ...rows(Object.keys(PAGES), [OPENS], /form\.typeform\.com\/to\/csiL88ZN: 1 on the page, the table says 0/)] },
  { name: 'only one of the four form numbers on /form is changed', edits: [edit('/form', 'id="fallback-link" href="https://form.typeform.com/to/Z4tVuE1O"', `id="fallback-link" href="${OLD_FORM}"`)],
    red: [['/form', NAMES, /line \d+ names form\.typeform\.com\/to\/csiL88ZN/]] },
  { name: 'only the form number in the script of /form is changed', edits: [edit('/form', `var FORM_ID  = 'Z4tVuE1O';`, `var FORM_ID  = 'csiL88ZN';`)],
    red: [['/form', NAMES, /line \d+ names/], ...rows(['/form', '/', '/test'], [PAID], /leads to the form csiL88ZN in the page/)] },
  { name: 'only the form number in the script of /slp is changed', edits: [edit('/slp', `var FORM_ID     = 'Z4tVuE1O';`, `var FORM_ID     = 'csiL88ZN';`)],
    red: [['/slp', NAMES, /line \d+ names/], ['/slp', PAID, /leads to the form csiL88ZN in a popup/], ['/slp', BLOCKED, /leads to https:\/\/form\.typeform\.com\/to\/csiL88ZN/]] },

  { name: 'the ad memory is changed on two pages, but not on /slp', edits: everywhere(['/', '/form'], 'var MAX_AGE   = 90 * DAY;', 'var MAX_AGE   = 30 * DAY;'),
    red: rows(['/', '/form'], ['its copy of the ad memory'], /not the same as on \/slp: .*only when the owner asks for it/), green: [['/slp', 'its copy of the ad memory']] },
  { name: 'every page names a picture that isn\'t there', edits: everywhere(Object.keys(PAGES), '</body>', '<link rel="prefetch" href="/images/gone.png"></body>'),
    red: rows(Object.keys(PAGES), ['every picture, file and page'], /^\/images\/gone\.png is not there/) },
  { name: 'a picture behind "Load more" is gone', edits: [edit('/welcome', 'sprk-result-15.jpg', 'gone.jpg')],
    red: [['/welcome', 'every picture, file and page', /gone\.jpg is not there/]] },
  { name: 'Meta\'s script is called before the name has left the address', edits: everywhere(['/special', '/welcome'], '<head>\n', '<head>\n<script async src="https://connect.facebook.net/en_US/fbevents.js"></script>\n'),
    red: rows(['/special', '/welcome'], ['takes the name out of the address'], /could still read the name/) },

  { name: 'every page names the old address when it is shared', edits: [
    edit('/', 'content="https://www.sprknetwork.com/"', 'content="https://sprk-mmr.vercel.app/"'), edit('/test', 'content="https://www.sprknetwork.com/test"', 'content="https://sprk-mmr.vercel.app/"'),
    ...FUNNELS.map(page => edit(page, `content="https://www.sprknetwork.com${page}"`, 'content="https://sprk-mmr.vercel.app/"')),
    ...everywhere(Object.keys(PAGES).filter(page => !PAGES[page].shared), '</title>', '</title><meta property="og:url" content="https://sprk-mmr.vercel.app/" />')],
    red: rows(Object.keys(PAGES), ['names itself'], /its own address is given as https:\/\/sprk-mmr\.vercel\.app/) },
  { name: 'shared pages show a picture that isn\'t there', edits: everywhere(['/', '/test', ...FUNNELS], 'content="https://www.sprknetwork.com/images/Sprknetwork.png"', 'content="https://www.sprknetwork.com/images/sprknetwork.png"'),
    red: rows(['/', '/test', ...FUNNELS], ['names itself'], /the picture is .*, which is not one of this site/) },
  { name: 'the preview is lost', edits: [edit('/', '<meta property="og:image"', '<meta name="picture"')],
    red: [['/', 'names itself', /the preview is gone/]] },

  // ── A page opens ──
  { name: 'a script on the page breaks', edits: everywhere(['/', '/ID1'], '</body>', '<script>nothingLikeThis();</script></body>'),
    red: rows(['/', '/ID1'], [OPENS], /script error: ReferenceError/) },
  { name: 'a picture is gone', edits: [edit('/special', '<link rel="icon" href="/images/Sprknetwork.png" />', '<img src="/images/gone.png" alt="" />')],
    red: [['/special', OPENS, /\/images\/gone\.png is not there/]] },
  { name: 'a stranger is asked for something', edits: [edit('/privacy-policy', '</body>', '<img src="https://counter.example/one.gif" alt=""></body>')],
    red: [['/privacy-policy', OPENS, /asks counter\.example/]] },
  { name: 'a second form is put into the page the way Typeform offers it', edits: [edit('/privacy-policy', '</body>', '<div data-tf-live="01ABC"></div></body>')],
    red: [['/privacy-policy', OPENS, /embedded pages or forms: 1 on the page, the table says 0/]] },
  { name: 'Meta\'s script is no longer loaded', edits: [edit('/', 'https://connect.facebook.net/en_US/fbevents.js', '/images/Sprknetwork.png')],
    red: [['/', OPENS, /no longer asks connect\.facebook\.net/], ['/', OPENS, /Meta is told: nothing/]] },
  { name: 'Meta gets another number', edits: [edit('/form', `fbq('init', '1746915513340219');`, `fbq('init', '1746915513340210');`)],
    red: [['/form', OPENS, /Meta is told: init 1746915513340210/]] },
  { name: 'the trial copy reports to Meta after all', edits: [edit('/test', 'window.fbq = function () {}; window.fbq.queue = [];', `window.fbq = function () { window.__note(JSON.stringify({ pixel: [].slice.call(arguments) })); }; fbq('track', 'PageView');`)],
    red: [['/test', OPENS, /Meta is told: track PageView/]] },
  { name: 'the lead\'s first name stays in the address', edits: everywhere(['/special', '/welcome'], 'window.history && history.replaceState', 'window.history && history.noSuchThing'),
    red: rows(['/special', '/welcome'], [OPENS], /the name is still in the address/) },

  // ── What arrives ──
  { name: 'the ad\'s number is no longer passed on', edits: everywhere(['/', '/test', '/slp', ...FUNNELS], `'campaign_id', 'adset_id', 'ad_id', 'fbclid'`, `'campaign_id', 'adset_id', 'fbclid'`),
    red: [...rows(['/', '/test', '/slp', ...FUNNELS], [PAID, COMPUTER, SECOND, PLACEMENT, NOTHING_KEPT], /ad_id is missing/), ...rows(['/', '/slp'], [LATER], /ad_id is missing/), ...rows(['/', '/test', '/slp'], [BLOCKED], /ad_id is missing/), ...rows(FUNNELS, [EXTRA], /ad_id is missing/)] },
  { name: '/form no longer passes the ad\'s number on', edits: [edit('/form', `'campaign_id', 'adset_id', 'ad_id', 'fbclid', 'cta_source'`, `'campaign_id', 'adset_id', 'fbclid', 'cta_source'`)],
    red: rows(['/form'], [PAID, COMPUTER, SECOND, PLACEMENT, LATER, NOTHING_KEPT, BLOCKED], /ad_id is missing/) },
  { name: 'only ads are passed on', edits: [...everywhere(AD_MEMORY.pages, 'var real = rank(best) > 1;', 'var real = rank(best) > 3;'), ...everywhere(['/test', ...FUNNELS], '    // ── 2 · One event_id per visit', '    if (!attr.ad_id) attr = {};\n    // ── 2 · One event_id per visit')],
    red: [...rows([...AD_MEMORY.pages, '/test'], [BIO], /utm_medium is "untagged", the table says "bio"/), ...rows(FUNNELS, [BIO], /utm_medium is missing/)] },
  { name: 'a visit without tags stays blank on /slp', edits: [edit('/slp', `out.utm_source   = label || 'direct';`, `out.utm_source   = label;`)],
    red: [['/slp', NO_TAGS, /utm_source is missing/]] },
  { name: 'a visit without tags gets another word on /form', edits: [edit('/form', `label ? 'untagged' : 'apply'`, `label ? 'untagged' : 'aply'`)],
    red: [...rows(['/form', '/', '/test'], [NO_TAGS], /utm_medium is "aply"/), ['/test', LATER, /utm_medium is "aply"/]] },
  { name: 'the checkout pages make up a source', edits: everywhere(FUNNELS, `var value = incoming.get(key) || saved[key] || '';`, `var value = incoming.get(key) || saved[key] || (key === 'utm_source' ? 'facebook' : '');`),
    red: rows(FUNNELS, [NO_TAGS, LATER], /utm_source \("facebook"\) should not be there/) },
  { name: 'the ad is forgotten after a day', edits: everywhere(AD_MEMORY.pages, 'var MAX_AGE   = 90 * DAY;', 'var MAX_AGE   = 1 * DAY;'),
    red: [...rows(AD_MEMORY.pages, [LATER], /ad_id is missing/), ['/form', 'lands on the homepage', /ad_id is missing/], ['/slp', 'after 90 days', /day 89: .*ad_id is missing/]] },
  { name: 'a browser that stores nothing breaks the page', edits: everywhere(['/', '/test', '/slp', '/form', ...FUNNELS], READ_TAB, `saved = JSON.parse(sessionStorage.getItem(STORE) || '{}');`),
    red: rows(['/', '/test', '/slp', '/form', ...FUNNELS], [NOTHING_KEPT], /script error|nothing arrived|is missing/) },
  { name: 'Typeform is blocked, and the way around it on /slp loses the tags', edits: [edit('/slp', `report('FormEmbedFailed', reason, ctaSource);\n      window.location.href = fallbackUrl(ctaSource);`, `report('FormEmbedFailed', reason, ctaSource);\n      window.location.href = TYPEFORM;`)],
    red: [['/slp', BLOCKED, /ad_id is missing/], ['/slp', 'Typeform\'s script hangs', /ad_id is missing/]] },
  { name: 'Typeform is blocked, and the first link on /form loses the tags', edits: [edit('/form', `if (failedLink) failedLink.setAttribute('href', url);`, '')],
    red: [['/form', BLOCKED, /^Open the application: .*is missing/], ...rows(['/', '/test'], [BLOCKED], /ad_id is missing/), ['/form', 'the form never gets ready', /ad_id is missing/], ['/form', 'Typeform\'s script hangs', /ad_id is missing/]] },
  { name: 'Typeform is blocked, and the second link on /form loses the tags', edits: [edit('/form', `if (fallbackLink) fallbackLink.setAttribute('href', url);`, '')],
    red: [['/form', BLOCKED, /^Open it in a new tab: .*is missing/]] },
  { name: 'without scripts, a button of /slp leads to the bare form', edits: [edit('/slp', 'data-cta="slp_hero" href="https://form.typeform.com/to/Z4tVuE1O?utm_source=unknown&amp;utm_medium=untagged&amp;utm_campaign=sprknetwork_com&amp;utm_content=slp_no_script"', 'data-cta="slp_hero" href="https://form.typeform.com/to/Z4tVuE1O"')],
    red: [['/slp', NO_SCRIPTS, /^slp_hero: utm_source is missing/], ['/slp', NO_SCRIPTS, /^slp_sticky: the links in the page itself differ/]] },
  { name: 'without scripts, a button leads nowhere (with scripts nobody would notice)', edits: everywhere(['/', '/test'], 'data-cta="statement" href="/form"', 'data-cta="statement" href="/from"'),
    red: rows(['/', '/test'], [NO_SCRIPTS], /^statement: nothing arrived anywhere/) },
  { name: 'without scripts, /form leads to the bare form', edits: [edit('/form', '?utm_source=unknown&amp;utm_medium=untagged&amp;utm_campaign=sprknetwork_com&amp;utm_content=form_no_script', '')],
    red: rows(['/form', '/', '/test'], [NO_SCRIPTS], /utm_source is missing/) },
  { name: 'the placement no longer reaches the checkout', edits: everywhere(FUNNELS, `      'placement'\n    ];`, '    ];'),
    red: rows(FUNNELS, [EXTRA], /placement is missing/) },
  { name: 'the checkout pages forget Meta\'s click cookie', edits: everywhere(FUNNELS, `fbc = readCookie('_fbc') || '';`, `fbc = '';`),
    red: rows(FUNNELS, [LATER], /fbc is missing/) },
  { name: 'a button lies under something', edits: [edit('/special', '<div class="dq__actions rise d2" id="dq-actions">', '<div class="dq__actions rise d2" id="dq-actions" style="position:relative"><i style="position:absolute;inset:0;z-index:9"></i>')],
    red: [['/special', PAID, /^hero: can't be pressed, this lies on top/]] },
  { name: 'the button at the bottom of the screen never comes up', edits: [edit('/', '<div class="stickybar" data-state="hidden" aria-hidden="true">', '<div class="stickybar gone" data-state="hidden" aria-hidden="true" hidden>'), { file: 'script.js', find: `stickybar.dataset.state = shown ? 'shown' : 'hidden';`, put: `stickybar.dataset.state = 'hidden';`, times: 1 }],
    red: [['/', PAID, /^sticky: never came up/]] },
  { name: 'the offer page leads to another checkout', edits: [edit('/special', 'plan_LnFEQd4lFVbug', 'plan_other', 2)],
    red: rows(['/special'], visitsOf('/special'), /leads to https:\/\/whop\.com\/checkout\/plan_other/) },
  { name: 'the partner pages lose the partner\'s code', edits: everywhere(PARTNERS, '?affiliate=', '?partner=', 5),
    red: PARTNERS.flatMap(page => rows([page], visitsOf(page), /affiliate is missing/)) },
  { name: 'a partner\'s code is changed', edits: [edit('/ID3', '?affiliate=', '?affiliate=x', 5)],
    red: [['/ID3', PAID, /affiliate is another one/]] },
  { name: 'the waiting list sends the phone number as the email', edits: [edit('/Waitlist', '"EMAIL": answers.email,', '"EMAIL": answers.phone,')],
    red: rows(['/Waitlist'], visitsOf('/Waitlist').filter(name => name !== NO_SCRIPTS), /EMAIL is "\+1 \(202\) 555-0100"/) },
  { name: 'the consent for text messages is not written out', edits: [edit('/lander556791', `formData.set('consentT', consentT);`, '')],
    red: rows(['/lander556791'], visitsOf('/lander556791').filter(name => name !== NO_SCRIPTS), /consentT is "on"/) },
  { name: 'pages without such a button send people to a form by themselves', edits: everywhere(['/welcome', '/sprkpillar', '/privacy-policy', '/terms-of-service', '/Waitlist', '/lander556791'], '</title>', `</title><meta http-equiv="refresh" content="0;url=${OLD_FORM}">`),
    red: [...['/welcome', '/sprkpillar', '/privacy-policy', '/terms-of-service'].flatMap(page => rows([page], visitsOf(page), /leads to .*csiL88ZN, the table says nowhere/)), ...rows(['/Waitlist', '/lander556791'], [NO_SCRIPTS], /leads to .*csiL88ZN, the table says nowhere/)] },

  { name: 'the fields of the form are fixed before Meta\'s cookie is there', edits: [edit('/form', 'var hidden = {};', 'var hidden = buildHidden();'), edit('/form', '      hidden = buildHidden();\n      try {', '      try {')],
    red: [...rows(['/form'], [PAID, COMPUTER, PLACEMENT, BIO, NO_TAGS], /fbp is missing/), ['/form', 'Meta\'s cookie comes a moment', /fbp arrives/], ['/form', 'the check panel', /fbp is missing/]] },
  { name: 'the form doesn\'t wait for Meta\'s cookie', edits: [edit('/form', 'if (beganHere) whenCookieIsThere(mount);\n      else mount();', 'mount();')],
    red: [['/form', 'Meta\'s cookie comes a moment', /fbp arrives/]] },
  { name: 'the form waits ten seconds for a cookie that never comes', edits: [edit('/form', '++looks > 10 || Date.now() - began >= 1000', '++looks > 100')],
    red: [['/form', 'Meta\'s script is blocked', /nobody waits longer|the form did not open/], ['/form', 'Meta\'s cookie comes too late', /the form doesn't wait that long/]] },
  { name: 'everybody waits, also who comes from the homepage', edits: [edit('/form', `var beganHere = !incoming.get('event_id') && !saved.event_id;`, 'var beganHere = true;')],
    red: [['/form', 'Meta\'s script is blocked', /who comes from the homepage doesn't wait/]] },
  { name: 'everybody waits, also who has the cookie', edits: [edit('/form', `if (readCookie('_fbp') || ++looks`, 'if (++looks')],
    red: [['/form', 'Meta\'s script is blocked', /who has the cookie doesn't wait/]] },
  { name: 'the wait counts its looks, but not the time', edits: [edit('/form', ' || Date.now() - began >= 1000', '')],
    red: [['/form', 'in a background tab', /not after ten|the form did not open/]] },
  { name: 'the check panel of /form shows a cookie the form never got', edits: [edit('/form', 'var data = hidden.event_id ? hidden : buildHidden();', 'var data = buildHidden();')],
    red: [['/form', 'Meta\'s cookie comes too late', /the panel calls fbp empty/]] },

  // ── What Meta is told, and the check panel ──
  { name: 'the press of a button is reported under another name', edits: everywhere(['/', '/slp', ...FUNNELS], `window.fbq('trackCustom', 'ClickButton', {`, `window.fbq('trackCustom', 'ClickedButton', {`),
    red: rows(['/', '/slp', ...FUNNELS], [PRESS], /trackCustom ClickedButton/) },
  { name: 'the check panel stops after its first look', edits: [...everywhere(['/', '/slp', ...FUNNELS], 'if (++ticks > 10) clearInterval(poll);', 'if (++ticks > 10 || window.fbq) clearInterval(poll);'), edit('/form', 'var t = 0, poll = setInterval(function () { render(); if (++t > 10) clearInterval(poll); }, 600);', '')],
    red: rows(['/', '/slp', '/form', ...FUNNELS], ['the check panel'], /fbp is missing/) },
  { name: 'the check panel of the trial copy hides the ad\'s number', edits: [edit('/test', 'var v = data[k];', `var v = k === 'ad_id' ? '' : data[k];`)],
    red: [['/test', 'the check panel', /ad_id is missing/]] },
  { name: 'the Lead loses the number that Meta matches it by', edits: everywhere(['/slp', '/form'], '{ eventID: hidden.event_id }', '{}'),
    red: rows(['/slp', '/form'], ['after the application'], /Meta is told: track Lead \{[^}]*\} \{\}\. The table says/) },
  { name: 'the Lead gets a value', edits: [edit('/form', 'content_category: hidden.cta_source }', 'content_category: hidden.cta_source, value: 97, currency: \'USD\' }')],
    red: [['/form', 'after the application', /Meta is told: track Lead .*"value":97/]] },
  { name: 'after the application the Discord button stays locked', edits: [edit('/form', '      discordUnlocked = true;\n', '')],
    red: [['/form', 'after the application', /a press on the Discord button leads to nowhere/]] },
  { name: 'the Discord link leads to another invite', edits: everywhere(['/slp', '/form'], `var DISCORD_URL = 'https://discord.gg/TcURpuPeFU';`, `var DISCORD_URL = 'https://discord.gg/old';`),
    red: rows(['/slp', '/form'], ['after the application'], /the Discord link leads to https:\/\/discord\.gg\/old/) },
  { name: 'the thanks run before the Lead', edits: [edit('/slp', `              if (typeof window.fbq === 'function') {\n                window.fbq('track', 'Lead',`, `              showDone();\n              if (typeof window.fbq === 'function') {\n                window.fbq('track', 'Lead',`), edit('/form', `          if (typeof window.fbq === 'function') {\n            window.fbq('track', 'Lead',`, `          showDone();\n          if (typeof window.fbq === 'function') {\n            window.fbq('track', 'Lead',`)],
    red: rows(['/slp', '/form'], ['the Lead is reported even when'], /one Lead/) },

  // ── Faults that looked harmless: the page still opens, and the form too ──
  { name: 'an invisible layer stays on top of the form', edits: [{ file: 'styles.css', find: '.apply__skeleton[data-state="ready"] { opacity: 0; visibility: hidden; }', put: '.apply__skeleton[data-state="ready"] { opacity: 0; }' }],
    red: [['/form', OPENS, /the form can't be touched/]] },
  { name: 'the box for the form is renamed in one of two places', edits: [edit('/form', '<div id="tf-container" class="apply__embed"></div>', '<div id="typeform-container" class="apply__embed"></div>')],
    red: rows(['/form', '/', '/test'], [PAID], /nothing arrived anywhere/) },
  { name: 'the popup of /slp is made, but never opened', edits: [edit('/slp', '      popup.open();\n', '')],
    red: [['/slp', PAID, /nothing arrived anywhere/]] },
  { name: 'a notice covers the lower part of the form', edits: [edit('/form', '</body>', '<div style="position:fixed;left:0;right:0;bottom:0;height:45vh;z-index:99"></div></body>')],
    red: [['/form', OPENS, /the form can't be touched/]] },
  { name: '/form opens in another way on phones', edits: [edit('/form', 'inlineOnMobile: true,', 'inlineOnMobile: false,')],
    red: [['/form', PAID, /opened with other options: .*inlineOnMobile=false/]] },
  { name: 'Typeform\'s trial switch stays on', edits: [edit('/form', 'inlineOnMobile: true,', 'inlineOnMobile: true, enableSandbox: true,')],
    red: rows(['/form', '/', '/test'], [PAID], /opened with other options: .*enableSandbox/) },
  { name: '/form reads the tags twice, and a percent sign stops it', edits: [edit('/form', `var value = incoming.get(key) || saved[key] || '';`, `var value = decodeURIComponent(incoming.get(key) || saved[key] || '');`)],
    red: rows(['/form', '/', '/test'], [PAID], /nothing arrived anywhere|script error/) },
  { name: '/form takes Meta\'s number for the browser from the address', edits: [edit('/form', `var fbp = readCookie('_fbp');`, `var fbp = readCookie('_fbp') || incoming.get('fbp') || '';`)],
    red: [['/form', 'a /form link copied', /stays behind/]] },
  { name: '/form keeps the number of the person under another name', edits: [edit('/form', `var LEAD_KEY = 'sprk_lead_id';`, `var LEAD_KEY = 'sprk_person_id';`)],
    red: [['/form', 'the number of the person', /\/slp and \/form know the same person/]] },
  { name: 'a press on the homepage is reported as an application', edits: [edit('/', `window.fbq('trackCustom', 'ClickButton', {`, `window.fbq('track', 'Lead', { content_name: 'SPRK Get Started' });\n      window.fbq('trackCustom', 'ClickButton', {`)],
    red: [['/', PRESS, /track Lead/]] },
  { name: 'a press on the checkout pages is reported as a sale', edits: everywhere(FUNNELS, `window.fbq('trackCustom', 'ClickButton', {`, `window.fbq('track', 'Purchase', { currency: 'USD' });\n      window.fbq('trackCustom', 'ClickButton', {`),
    red: rows(FUNNELS, [PRESS], /track Purchase/) },
  { name: 'a press on the offer page is reported as a sale', edits: [edit('/special', '</body>', `<script>document.addEventListener('click', function (e) { if (e.target.closest('.dq__cta')) fbq('track', 'Purchase', { value: 1 }); });</script></body>`)],
    red: [['/special', PRESS, /track Purchase/]] },
  { name: 'Meta no longer hears the placement', edits: everywhere(FUNNELS, `        placement:    attr.placement || '',\n`, ''),
    red: rows(FUNNELS, [PRESS], /The table says: .*"placement":"Instagram_Reels"/) },
  { name: 'every page view gets the same event number', edits: everywhere(['/', '/form', ...FUNNELS], `  fbq('track', 'PageView');`, `  fbq('track', 'PageView', {}, { eventID: 'pageview' });`),
    red: rows(['/', '/form', ...FUNNELS], [OPENS], /track PageView \{\} \{"eventID":"pageview"\}/) },
  { name: 'the names of two buttons are swapped', edits: [edit('/', '<a class="cta cta--glow" data-typeform data-cta="hero" href="/form">', '<a class="cta cta--glow" data-typeform data-cta="close" href="/form">'), edit('/', '<a class="cta cta--glow cta--lg" data-typeform data-cta="close" href="/form">', '<a class="cta cta--glow cta--lg" data-typeform data-cta="hero" href="/form">')],
    red: [['/', PAID, /^hero: is not on the page/], ['/', PAID, /^close: is not on the page/]] },
  { name: 'the homepage tidies up its address before Meta has read the click', edits: [edit('/', 'if (source) useTags(source.tags);', `if (source) useTags(source.tags);\n    history.replaceState(null, '', window.location.pathname);`)],
    red: [['/', OPENS, /the click \(fbclid\) is gone from the address/]] },
  { name: 'the click of an older ad wins on the checkout pages', edits: everywhere(FUNNELS, 'if (cookieFbc && cookieFbc.indexOf(attr.fbclid) !== -1) {', 'if (cookieFbc && cookieFbc.indexOf(attr.fbclid)) {'),
    red: rows(FUNNELS, ['the browser still holds the click'], /and its click, but got "fb\.1\.1798000000000\.CLICKone1"/) },
  { name: 'the ids are read as numbers, which rounds them', edits: everywhere(['/test', ...FUNNELS], '      if (value) attr[key] = value;', '      if (/_id$/.test(key)) value = String(parseInt(value, 10) || \'\');\n      if (value) attr[key] = value;'),
    red: rows(['/test', ...FUNNELS], [PAID], /campaign_id is "120215467890121100", the table says "120215467890121101"/) },
  { name: '/Special-<name> with a capital S is no longer understood', edits: [edit('/special', '-([^\\/]+)\\/?$/i)', '-([^\\/]+)\\/?$/)')],
    red: [['/special', OPENS, /^\/Special-Testname: the name is still in the address/]] },
  { name: 'the booked call lands in the calendar at another time', edits: [edit('/welcome', `.replace(/\\.\\d{3}/, '')`, `.replace(/\\.\\d{3}Z/, '')`)],
    red: [['/welcome', 'the calendar gets the booked time', /Google's calendar opens with it/]] },
  { name: 'the box behind "Other" is renamed in one of two places', edits: [edit('/Waitlist', 'id="sourceOther"', 'id="source-other"')],
    red: [['/Waitlist', NO_TAGS, /is not on the page, or not visible|script error/]] },
  { name: 'the phone field takes ten characters only', edits: [edit('/lander556791', '<input id="phone" name="phone" type="tel"', '<input id="phone" name="phone" type="tel" maxlength="10"')],
    red: [['/lander556791', PAID, /phone is "\+1 \(202\) 5"/]] },
  { name: 'the consent to promotional texts is read from the newsletter box', edits: [edit('/lander556791', `const consentP = document.getElementById('consentP').checked`, `const consentP = document.getElementById('newsletter').checked`)],
    red: [['/lander556791', PAID, /consentP is "Yes"/]] },
  { name: '"Application Received" appears without a look at the answer', edits: [edit('/lander556791', '        if (data.success) {', '        if (data) {')],
    red: [['/lander556791', 'the service refuses', /the answer is no: no "Application Received"/]] },
  { name: 'the application also goes to somebody else when it is sent', edits: [edit('/slp', `              showDone();\n              // Brief pause`, `              fetch('https://hooks.example/lead', { method: 'POST', mode: 'no-cors', body: JSON.stringify(hidden) }).catch(function () {});\n              showDone();\n              // Brief pause`), edit('/form', `          showDone();\n        }\n        });`, `          fetch('https://script.google.com/macros/s/copy/exec', { method: 'POST', mode: 'no-cors', body: JSON.stringify(hidden) }).catch(function () {});\n          showDone();\n        }\n        });`)],
    red: [['/slp', 'after the application', /also asks hooks\.example\/lead/], ['/form', 'after the application', /also asks script\.google\.com\/macros/]] },
  { name: 'the answers also go to somebody else', edits: [edit('/Waitlist', '      fetch(SUBMIT_URL, {', `      fetch('https://hooks.example/copy', { method: 'POST', mode: 'no-cors', body: JSON.stringify(answers) }).catch(function () {});\n      fetch(SUBMIT_URL, {`)],
    red: [['/Waitlist', PAID, /also asks hooks\.example\/copy/]] },
  { name: 'a ticked consent is sent twice', edits: [edit('/lander556791', `formData.set('consentT', consentT);`, `formData.append('consentT', consentT);`)],
    red: [['/lander556791', PAID, /consentT arrives twice/]] },
  { name: 'the answers are sent twice', edits: [edit('/Waitlist', '      submitForm();\n', '      submitForm();\n      submitForm();\n')],
    red: [['/Waitlist', PAID, /the answers are sent 2 times/]] },
  { name: 'vercel.json gets headers that lock out Typeform and Meta', edits: [{ file: 'vercel.json', find: '  "rewrites": [', put: `  "headers": [{ "source": "/(.*)", "headers": [{ "key": "Content-Security-Policy", "value": "script-src 'self'" }] }],\n  "rewrites": [` }],
    red: [['all pages', 'vercel.json serves', /vercel\.json has "headers"/]] },
  { name: 'vercel.json no longer serves the first links of the offer page', edits: [{ file: 'vercel.json', find: '    { "source": "/one-dollar-offer-:name", "destination": "/special/index.html" },\n', put: '' }],
    red: [['all pages', 'vercel.json serves', /\/one-dollar-offer-name no longer opens \/special/]] },
  { name: 'vercel.json serves an address that nobody checks', edits: [{ file: 'vercel.json', find: '  "rewrites": [\n', put: '  "rewrites": [\n    { "source": "/promo-:name", "destination": "/special/index.html" },\n' }],
    red: [['all pages', 'vercel.json serves', /\/promo-name is new and not in the table/]] },
  { name: '.vercelignore takes a page off the live site', edits: [{ file: '.vercelignore', find: 'docs\n', put: 'docs\nform\n' }],
    red: [['all pages', 'nothing in the root', /keeps "form" off the live site/], ...rows(['/', '/test'], ['every picture, file and page'], /^\/form is not there/), ['/form', PAID, /did not finish loading|nothing arrived anywhere/]] },
  { name: '.vercelignore takes all pages off the live site with a pattern', edits: [{ file: '.vercelignore', find: 'docs\n', put: '*.html\n' }],
    red: [['all pages', 'nothing in the root', /keeps "\*\.html" off the live site/], ['all pages', 'nothing in the root', /no longer keeps docs off/]] },
  ...[['package.json', '{ "scripts": { "build": "true" } }'], ['middleware.js', 'export default () => new Response("soon")'], ['public/index.html', '<!doctype html><title>New</title>'], ['.nowignore', 'form\n']].map(([file, put]) => ({
    name: `a new ${file} in the root changes the whole live site`, edits: [{ file, newFile: true, put }],
    red: [['all pages', 'nothing in the root', new RegExp(`^${file.split('/')[0].replace('.', '\\.')} is new in the root`)]],
  })),
  { name: 'a page uses a file that stays off the live site', edits: [edit('/welcome', '</body>', '<a href="/docs/faq-questions.md">Questions</a></body>')],
    red: [['/welcome', 'every picture, file and page', /^\/docs\/faq-questions\.md is not there/]] },
  { name: 'on wide screens a light over the video covers the first button', edits: [{ file: 'styles.css', find: '/* ── 21 · reduced motion', put: '@media (min-width: 60.01rem) { .frame::after { content: ""; position: absolute; inset: 0; z-index: 1; } }\n/* ── 21 · reduced motion' }],
    red: rows(['/', '/slp', ...FUNNELS], [COMPUTER], /hero: can't be pressed, this lies on top/) },
  { name: 'sections stay invisible for everybody who has animations on', edits: [{ file: 'styles.css', find: '.js .reveal.is-in {', put: '.js .reveal.is-visible {' }],
    red: rows(['/', '/test', ...FUNNELS], [PAID], /^statement: can't be pressed.*invisible/) },
  { name: 'a fade sends people away from the open form', edits: [{ file: 'script.js', find: '  /* ── 07 · FAQ', put: `  if (!reduceMotion) document.addEventListener('click', function (e) {\n    var link = e.target.closest('a[data-typeform]');\n    if (link) setTimeout(function () { window.location.href = link.href; }, 200);\n  });\n\n  /* ── 07 · FAQ` }],
    red: [['/slp', PAID, /the page still leaves for/]] },

  // ── The stories ──
  { name: 'nobody takes over when the form never gets ready', edits: [edit('/slp', '}, 14000);', '}, 99000);'), edit('/form', '}, 15000);', '}, 99000);')],
    red: [['/slp', 'the form popup never gets ready', /own page opens/], ['/form', 'the form never gets ready', /the link appears/]] },
  { name: '/form gives up long before Typeform had its time', edits: [edit('/form', '}, 15000);', '}, 1400);'), edit('/form', 'setTimeout(settle, 6000);', 'setTimeout(settle, 600);')],
    red: [['/form', 'the form never gets ready', /not before the form had its 15 seconds/], ['/form', 'Typeform\'s script hangs', /not before Typeform had its 6 seconds/]] },
  { name: '/form has only 14 seconds again', edits: [edit('/form', '}, 15000);', '}, 14000);')],
    red: [['/form', 'the form never gets ready', /not before the form had its 15 seconds/]] },
  { name: 'a form that works is called broken after a while', edits: [edit('/slp', '              formReady = true;\n              clearTimeout(readyTimer);\n', ''), edit('/form', `if (skeleton && skeleton.getAttribute('data-state') !== 'ready') showFallback('ready_timeout');`, `showFallback('ready_timeout');`)],
    red: [['/slp', 'a form that works stays', /the page stays where it is, but got "https:\/\/form\.typeform\.com/], ['/form', 'a form that works stays', /doesn't call it broken/]] },
  { name: '/form makes the form a second time after 6 seconds', edits: [edit('/form', '        if (settled) return;\n', '')],
    red: [['/form', 'the form never gets ready', /the form is made only once/]] },
  { name: 'nobody takes over when Typeform\'s script hangs', edits: [edit('/slp', 'pendingTimer = setTimeout(resolvePending, 4000);', 'pendingTimer = setTimeout(resolvePending, 99000);'), edit('/form', 'setTimeout(settle, 6000);', 'setTimeout(settle, 99000);')],
    red: [['/slp', 'Typeform\'s script hangs', /own page opens/], ['/form', 'Typeform\'s script hangs', /the link appears/]] },
  { name: 'the number of the person isn\'t kept', edits: everywhere(['/slp', '/form'], 'try { localStorage.setItem(LEAD_KEY, leadId); } catch (e) {}', ''),
    red: [['/slp', 'back 5 days later', /the person keeps theirs/], ['/form', 'the number of the person', /it survives a reload/]] },
  { name: 'the last link always wins, also over an ad', edits: everywhere(AD_MEMORY.pages, NEW_AD_WINS, 'if (inUrl && !handed) {'),
    red: [['/slp', 'saw the ad, comes back through a', /the ad: /], ['/slp', 'saw the ad, comes back through the bio', /the ad: /]] },
  { name: 'the first ad stays, a newer one doesn\'t count', edits: everywhere(AD_MEMORY.pages, NEW_AD_WINS, 'if (inUrl && !handed && rank(inUrl) > rank(kept.tags)) {'),
    red: [['/slp', 'taps a second ad', /in a new tab: /], ['/slp', 'two ads, the cookie', /ad_id is /], ['/', 'a tab without a link', /ad_id is /]] },
  { name: 'only two kinds of utm_medium count as an ad', edits: everywhere(AD_MEMORY.pages, '/^(paid|cp[acmv]|ppc|ads?$)/i', '/^(paid$|cpc$)/i'),
    red: [['/slp', 'a newer ad without id numbers', /paid_social: /], ['/slp', 'a newer ad without id numbers', /cpm: /]] },
  { name: 'every page counts as a new tap', edits: everywhere(AD_MEMORY.pages, `!!clickId && clickId.length <= MAX_LENGTH && !handed &&\n                     !(kept.click && kept.click.id === clickId);`, '!!clickId;'),
    red: [['/', 'passing the ad on', /the times stay/]] },
  { name: 'the ad is never forgotten', edits: everywhere(AD_MEMORY.pages, 'var MAX_AGE   = 90 * DAY;', 'var MAX_AGE   = 9000 * DAY;'),
    red: [['/slp', 'after 90 days', /day 91: tags and click are gone/]] },
  { name: 'the homepage saves the remembered ad in the tab', edits: [edit('/', 'if (source) useTags(source.tab);', 'if (source) useTags(source.tags);')],
    red: [['/', 'a tab that stays open', /the ad is gone/], ['/', 'a tab without a link', /ad_id is /]] },
  { name: 'the click gets today\'s time', edits: [edit('/slp', '(click && click.id === id ? click.time : Date.now())', 'Date.now()')],
    red: [['/slp', 'the phone drops', /the time is that of the tap/], ['/slp', 'two ads, the cookie', /\/slp: the click is that of the second ad/]] },
  { name: 'the cookie wins over the address again', edits: [edit('/form', 'if (cookieFbc && cookieFbc.indexOf(attr.fbclid) !== -1) fbc = cookieFbc;', 'if (cookieFbc) fbc = cookieFbc;')],
    red: [['/form', 'which click id', /a cookie of an older click/]] },
  { name: 'Instagram and Google are no longer recognised', edits: [...everywhere(AD_MEMORY.pages, `['instagram', /Instagram/, `, `['instagram', /Instagramm/, `), ...everywhere(AD_MEMORY.pages, `      ['google', null, /(^|\\.)google\\.[a-z.]{2,6}$/],\n`, '')],
    red: [['/slp', 'a visit without tags says', /inside Instagram: /], ['/slp', 'a visit without tags says', /from Google: /], ['/form', 'a visit without tags from Google', /from Google: /]] },
  { name: '/form forgets the app the homepage saw', edits: [edit('/form', 'cameFrom(kept.tags ? newClick : clickId || (tab && tab.fbclid))', 'cameFrom(clickId)')],
    red: [['/', 'from the homepage to /form', /utm_source is "meta", the table says "instagram"/]] },
  { name: 'an old tab overwrites a newer ad', edits: everywhere(AD_MEMORY.pages, 'if (rank(inTab) > rank(kept.tags)) {', 'if (inTab && rank(inTab) >= rank(kept.tags)) {'),
    red: [['/slp', 'an old tab keeps', /a new visit: /]] },
  { name: 'the tab saves nothing', edits: [edit('/slp', 'try { sessionStorage.setItem(STORE, JSON.stringify(attr)); } catch (e) {}', '')],
    red: [['/slp', 'the browser keeps things for one tab', /the next page in the tab: /], ['/slp', 'nothing can be kept', /meta \/ untagged/]] },
  { name: 'a memory from the future is believed', edits: everywhere(AD_MEMORY.pages, ' && time - now < DAY', ''),
    red: [['/slp', 'a damaged memory', /memory \{"tags":\{"ad_id":"1"\}/]] },
  { name: 'the pages rely on the block that remembers', edits: [edit('/slp', 'if (source) useTags(source.tags);', 'useTags(source.tags);')],
    red: [['/slp', 'the block that remembers fails', /the form did not open/]] },
  { name: 'the links of the buttons are only filled in later', edits: [edit('/slp', '    refreshLinks();\n    setTimeout(refreshLinks, 1500);', '    setTimeout(refreshLinks, 1500);')],
    red: [['/slp', 'the link of a button carries', /ad_id is missing/]] },
  { name: 'endless values are remembered', edits: everywhere(AD_MEMORY.pages, ' && value.length <= MAX_LENGTH', ''),
    red: [['/slp', 'a broken, endless link', /only the part that makes sense stays/]] },
  { name: 'a copied /form link is remembered', edits: everywhere(AD_MEMORY.pages, `var handed   = !!params.get('event_id');`, 'var handed   = false;'),
    red: [['/form', 'a /form link copied', /the next one: /], ['/', 'an old homepage tab', /the next visit: /]] },
  { name: '/form gives the visit a new number', edits: [edit('/form', `attr.event_id = incoming.get('event_id') || saved.event_id ||`, 'attr.event_id =')],
    red: [['/form', 'takes the button and the number', /the visit keeps its number/], ['/', PAID, /another event_id/]] },
  { name: '/form does not look into the tab', edits: [edit('/form', 'window.sprkSource(incoming, saved)', 'window.sprkSource(incoming, {})')],
    red: [['/form', 'an ad saved in this tab', /ad_id is missing/]] },
  { name: 'the number of the person comes from the address', edits: [edit('/form', `leadId = localStorage.getItem(LEAD_KEY) || '';`, `leadId = incoming.get('lead_id') || localStorage.getItem(LEAD_KEY) || '';`)],
    red: [['/form', 'the number of the person', /a shared link does not change it/]] },
  { name: 'the checkout pages fill gaps from an ad seen elsewhere', edits: everywhere(FUNNELS, READ_TAB, `${READ_TAB}\n    try { var old = JSON.parse(localStorage.getItem('sprk_source')).tags; Object.keys(old).forEach(function (key) { saved[key] = saved[key] || old[key]; }); } catch (e) {}`),
    red: rows(FUNNELS, ['an ad remembered by the other pages'], /ad_id \(.*\) should not be there/) },
];

// What one fault needs: the pages with the fault in them, the checks that have to find it, and the checks that must
// stay calm because their page wasn't changed.
function plan(fault, root) {
  const site = openSite(root, fault.edits);
  for (const change of fault.edits) if (site.has(change.file)) site.text(change.file); // built in, or this throws
  const list = allChecks(site);
  const find = ([page, start]) => {
    const hits = list.filter(check => check.page === page && check.name.startsWith(start));
    if (hits.length !== 1) throw new Error(`"${page} · ${start}…" names ${hits.length} checks`);
    return hits[0];
  };
  const wanted = fault.red.map(red => [find(red), red[2]]);
  const calm = (fault.green || []).map(find);
  const changed = new Set(['all pages', ...fault.edits.map(change => addressOf(change.file)), ...fault.red.map(([page]) => page)]);
  return { site, wanted, calm, changed, run: list.filter(check => check.readsFiles || wanted.some(([one]) => one === check)) };
}

function judge({ wanted, calm, changed }, results, healthy, seen) {
  const complaints = [], found = [];
  for (const [check, complaint] of wanted) {
    const id = idOf(check), got = results.get(check), without = healthy.get(id);
    const match = (got || []).find(problem => complaint.test(problem));
    if (!got || !without) complaints.push(`${id}: no result, Chrome stopped`);
    else if (without.length) complaints.push(`${id}: is red without the fault too: "${without[0].slice(0, 200)}"`);
    else if (match) { seen.add(id); found.push(`${id}: ${match.slice(0, 160)}`); }
    else complaints.push(`${id}: ${got.length ? `red, but it says "${got[0].slice(0, 200)}"` : 'stays green'}`);
  }
  // The report must not accuse a page that has nothing to do with it.
  for (const [check, got] of results) {
    if (got && got.length && (calm.includes(check) || !changed.has(check.page))) complaints.push(`${idOf(check)}: red, although this page wasn't changed`);
  }
  return { complaints, found };
}

export async function prove({ root, browser, only }) {
  const site = openSite(root);
  const every = allChecks(site);
  const faults = FAULTS.filter(fault => !only || fault.name.includes(only));
  if (!faults.length) throw new Error(`no fault's name holds "${only}" (capitals count).`);
  const plans = faults.map(fault => { try { return plan(fault, root); } catch (error) { return { broken: error.message }; } });

  // First without any fault.
  const wanted = new Set(plans.flatMap(one => (one.wanted || []).map(([check]) => idOf(check))));
  const { results: clean, luck } = await runAndLookAgain(every.filter(check => wanted.has(idOf(check))), browser, site);
  const healthy = new Map(clean.map(([check, problems]) => [idOf(check), problems]));
  for (const [check, problems] of luck) console.log(`Red at first, green when run again alone (a busy computer?): ${idOf(check)}: ${problems[0]}`);

  // Then all faults in one line of checks, so that the proof takes minutes and not an hour. Each keeps its own pages.
  const tasks = plans.flatMap((one, i) => (one.run || []).map(check => ({ ...check, plan: i, check, run: chrome => check.run(chrome, one.site) })));
  const results = plans.map(() => new Map());
  for (const [task, problems] of await runAll(tasks, browser)) results[task.plan].set(task.check, problems);

  const seen = new Set();
  let failed = 0;
  for (const [i, fault] of faults.entries()) {
    const { complaints, found } = plans[i].broken ? { complaints: [plans[i].broken], found: [] } : judge(plans[i], results[i], healthy, seen);
    const pages = [...new Set(fault.red.map(([page]) => page))];
    const checks = new Set(fault.red.map(([page, start]) => page + start)).size;
    console.log(`${complaints.length ? 'NOT SEEN ' : 'seen red '} ${String(i + 1).padStart(String(faults.length).length)}/${faults.length}  ${fault.name}: ${checks} check${checks > 1 ? 's' : ''} on ${pages.length > 4 ? `${pages.length} pages` : pages.join(', ')}`);
    for (const line of complaints.length ? complaints : found.slice(0, 1)) console.log(`            ${line}`);
    if (complaints.length) failed += 1;
  }

  const never = only ? [] : every.filter(check => !seen.has(idOf(check)));
  console.log(`\n${faults.length} faults built in. ${seen.size} of ${every.length} checks were seen red, each with the complaint that belongs to its fault, and green without it.`);
  for (const check of never) console.log(`  never seen red: ${idOf(check)}`);
  if (browser.stopped) console.log('NOT FINISHED: Chrome stopped.');
  console.log(failed || never.length ? `NOT PROVEN: ${failed} faults were not found as they should be, ${never.length} checks were never red.`
    : only ? 'The faults you asked for were found.' : 'Every check can turn red.');
  return browser.stopped ? 2 : failed || never.length ? 1 : 0;
}
