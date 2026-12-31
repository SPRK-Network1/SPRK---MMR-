// What a single visit can't show: people who come back, tap a second ad, use two tabs, or have a browser that forgets.
// Most of these are about the block that remembers the ad on /, /slp and /form.
//
// Here Meta's script never writes its two cookies, as it happens in some browsers, unless a story sets one.
import { sleep, until } from './browser.mjs';
import { FORM, ad, query } from './table.mjs';
import { compare, read } from './visits.mjs';

const BIO = { utm_source: 'instagram', utm_medium: 'bio', utm_campaign: 'organic' };
// The tags of the "Request access" buttons on the member site, which lead to /slp.
const OWN_BUTTON = { utm_source: 'website', utm_medium: 'request_access', utm_campaign: 'main_site', utm_content: 'home_header' };
const adLink = (number, click) => `${ad('paidSocial', number).query}&fbclid=${click}`;
const adTags = number => ad('paidSocial', number).tags;
const untagged = (source, button) => ({ utm_source: source, utm_medium: 'untagged', utm_campaign: 'sprknetwork_com', utm_content: button });

const TAGS = Object.keys(adTags(1));
const tagsOf = fields => Object.fromEntries(TAGS.filter(key => key in fields).map(key => [key, fields[key]]));
const memory = tab => tab.ask(`(function () { try { return JSON.parse(localStorage.getItem('sprk_source')); } catch (e) { return null; } })()`);

// Seconds since the page was there, by its own clock. Its timers start right before that.
const secondsOpen = async tab => Math.round(await tab.ask('Date.now() - performance.timing.domContentLoadedEventStart') / 100) / 10;

// What the form is handed in this tab. /slp opens it on a press, /form by itself.
async function form(tab, button = 'slp_hero') {
  if (new URL(tab.opened.at(-1)).pathname === '/slp' && !tab.forms.length) await tab.press(`a[data-cta="${button}"]`);
  const made = await until(() => tab.forms[0], 10000);
  if (!made) throw new Error('the form did not open');
  return made.fields;
}
const pressHero = tab => tab.press('a[data-cta="hero"]');
// What a button of the checkout pages carries.
const checkout = async tab => read(await tab.ask(`document.querySelector('a[data-checkout][data-cta="hero"]').href`)).fields;

function story(page, name, tell) {
  return {
    page, name,
    async run(browser, site) {
      const problems = [];
      const jars = [];
      const say = (what, ok, got) => { if (!ok) problems.push(got === undefined ? what : `${what}, but got ${JSON.stringify(got).slice(0, 260)}`); };
      const tags = (what, fields, want) => problems.push(...compare(want, tagsOf(fields)).map(wrong => `${what}: ${wrong}`));
      // A visitor is one browser. Every tab in it can be opened some days later, or with something switched off.
      const visitor = async () => {
        const jar = await browser.jar(site);
        jars.push(jar);
        const open = async (address, options = {}, from) => {
          const tab = await jar.tab({ pixel: 'no cookies', ...options });
          await tab.go(address, from);
          return tab;
        };
        // One look at a page and gone again.
        return { open, async glance(address, options, from) { const tab = await open(address, options, from); await tab.close(); } };
      };
      try { await tell({ visitor, say, tags }); } catch (error) { problems.push(error.message); }
      for (const jar of jars) await jar.close();
      return problems;
    },
  };
}

export const storyChecks = () => [
  // ── Typeform is slow or silent (these wait, so they start first) ──
  story('/slp', 'the form popup never gets ready: after 14 seconds the form\'s own page opens', async ({ visitor, say, tags }) => {
    const tab = await (await visitor()).open('/slp?' + adLink(1, 'CLICKone1'), { typeform: 'never ready' });
    await tab.press('a[data-cta="slp_hero"]');
    const left = await until(() => tab.left[0], 17000);
    say('the form\'s own page opens', left && read(left).to.endsWith('/to/' + FORM), left);
    if (left) tags('and gets the ad', read(left).fields, adTags(1));
    say('Meta hears FormEmbedFailed', tab.pixel.some(call => call[1] === 'FormEmbedFailed' && call[2].reason === 'ready_timeout'));
  }),
  story('/form', 'the form never gets ready: after 15 seconds a link to its own page appears', async ({ visitor, say, tags }) => {
    const tab = await (await visitor()).open('/form?' + adLink(1, 'CLICKone1'), { typeform: 'never ready' });
    const shown = await until(() => tab.ask(`document.getElementById('failed-link').checkVisibility()`), 18000);
    const after = await secondsOpen(tab);
    say('the link appears', shown);
    say('and not before the form had its 15 seconds', after > 14.5, `${after} seconds`);
    say('the form is made only once', tab.forms.length === 1, tab.forms.length);
    const link = read(await tab.ask(`document.getElementById('failed-link').href`));
    say('it leads to the form\'s own page', link.to.endsWith('/to/' + FORM), link.to);
    tags('and carries the ad', link.fields, adTags(1));
    say('Meta hears FormEmbedFailed', tab.pixel.some(call => call[1] === 'FormEmbedFailed' && call[2].reason === 'ready_timeout'));
  }),
  story('/slp', 'a form that works stays open, also after those 14 seconds', async ({ visitor, say }) => {
    const tab = await (await visitor()).open('/slp?' + adLink(1, 'CLICKone1'));
    await form(tab);
    const left = await until(() => tab.left[0], 17000);
    say('the page stays where it is', !left, left);
  }),
  story('/form', 'a form that works stays, also after those 15 seconds', async ({ visitor, say }) => {
    const tab = await (await visitor()).open('/form?' + adLink(1, 'CLICKone1'));
    await form(tab);
    say('the page doesn\'t call it broken', !await until(() => tab.ask(`document.getElementById('failed-link').checkVisibility()`), 18000));
    say('the form is still there', await tab.ask(`!!document.getElementById('stand-in-form')`));
    say('and nobody is sent away', !tab.left.length, tab.left[0]);
  }),
  story('/slp', 'Typeform\'s script hangs: a press waits 4 seconds, then the form\'s own page opens', async ({ visitor, say, tags }) => {
    const tab = await (await visitor()).open('/slp?' + adLink(1, 'CLICKone1'), { typeform: 'hangs' });
    await tab.press('a[data-cta="slp_hero"]');
    const left = await until(() => tab.left[0], 8000);
    say('the form\'s own page opens', left && read(left).to.endsWith('/to/' + FORM), left);
    if (left) tags('and gets the ad', read(left).fields, adTags(1));
  }),
  story('/form', 'Typeform\'s script hangs: after 6 seconds a link to the form\'s own page appears', async ({ visitor, say, tags }) => {
    const tab = await (await visitor()).open('/form?' + adLink(1, 'CLICKone1'), { typeform: 'hangs' });
    const shown = await until(() => tab.ask(`document.getElementById('failed-link').checkVisibility()`), 9000);
    const after = await secondsOpen(tab);
    say('the link appears', shown);
    say('and not before Typeform had its 6 seconds', after > 5.5, `${after} seconds`);
    tags('and carries the ad', read(await tab.ask(`document.getElementById('failed-link').href`)).fields, adTags(1));
  }),

  // ── A visit that begins on /form waits a moment for Meta's cookie ──
  story('/form', 'Meta\'s cookie comes a moment after Typeform\'s script: the form still gets it', async ({ visitor, say, tags }) => {
    const now = await form(await (await visitor()).open('/form?' + adLink(1, 'CLICKone1'), { pixel: 'cookies', pixelAfter: 400 }));
    say('fbp arrives', /^fb\.1\.\d{13}\.\d+$/.test(now.fbp || ''), now.fbp || 'nothing');
    tags('with the ad', now, adTags(1));
  }),
  story('/form', 'Meta\'s cookie comes too late: the form opens without it, and the check panel says so', async ({ visitor, say }) => {
    const tab = await (await visitor()).open('/form?debug=1&' + adLink(1, 'CLICKone1'), { pixel: 'cookies', pixelAfter: 2500 });
    const now = await form(tab);
    say('the form doesn\'t wait that long', !now.fbp, now.fbp);
    await until(() => tab.ask(`/_fbp=/.test(document.cookie)`), 6000);
    await sleep(800); // the panel looks again every 0.6 seconds
    const panel = await tab.ask(`document.querySelector('body > pre').textContent`);
    say('the panel calls fbp empty, as the form got it', /--\s+fbp\s+\(empty\)/.test(panel), (panel.match(/.*fbp .*/) || [''])[0]);
  }),
  story('/form', 'Meta\'s script is blocked: only a visit that begins here waits, and only a second', async ({ visitor, say }) => {
    const wait = async (who, address, pixel) => { const tab = await who.open(address, { pixel }); await form(tab); return tab.forms[0].after; };
    const blocked = await wait(await visitor(), '/form', 'refused');
    say('nobody waits longer', blocked < 2500, `${blocked} ms`);
    const known = await visitor();
    await known.glance('/form', { pixel: 'cookies' });
    const again = await wait(known, '/form', 'cookies');
    say('who has the cookie doesn\'t wait', again + 500 < blocked, `${again} ms, blocked ${blocked} ms`);
    const handed = await wait(await visitor(), '/form?cta_source=hero&event_id=lead_1_a', 'refused');
    say('who comes from the homepage doesn\'t wait', handed + 500 < blocked, `${handed} ms, blocked ${blocked} ms`);
  }),
  story('/form', 'in a background tab, where every timer takes a second, the wait ends all the same', async ({ visitor, say }) => {
    const slow = `(function () { var real = window.setTimeout; window.setTimeout = function (run, ms) { return real.call(window, run, Math.max(ms || 0, 1000)); }; })();`;
    const tab = await (await visitor()).open('/form', { pixel: 'refused', inject: [slow] });
    await form(tab);
    say('after about a second, not after ten', tab.forms[0].after < 4500, `${tab.forms[0].after} ms`);
  }),

  // ── The ad is remembered ──
  story('/slp', 'back 5 days later: the same person, a new visit, the click of the ad', async ({ visitor, say, tags }) => {
    const who = await visitor();
    const first = await who.open('/slp?' + adLink(1, 'CLICKone1'));
    const before = await form(first);
    await first.setClickCookie('fb.1.1798000000000.CLICKone1');
    await first.close();
    const now = await form(await who.open('/slp', { days: 5 }));
    tags('the ad', now, adTags(1));
    say('the click is that of the ad, with Meta\'s own time', now.fbc === 'fb.1.1798000000000.CLICKone1' && !now.fbclid, now.fbc);
    say('the visit has a new number', now.event_id && now.event_id !== before.event_id, now.event_id);
    say('the person keeps theirs', now.lead_id === before.lead_id, now.lead_id);
  }),
  story('/slp', 'saw the ad, comes back through a "Request access" button of ours: the ad counts', async ({ visitor, tags }) => {
    const who = await visitor();
    await who.glance('/slp?' + adLink(1, 'CLICKone1'));
    tags('the ad', await form(await who.open('/slp?' + query(OWN_BUTTON))), adTags(1));
    tags('without an ad before it, the button', await form(await (await visitor()).open('/slp?' + query(OWN_BUTTON))), OWN_BUTTON);
  }),
  story('/slp', 'saw the ad, comes back through the bio link: the ad counts, with the newest click', async ({ visitor, say, tags }) => {
    const who = await visitor();
    await who.glance('/slp?' + adLink(1, 'CLICKone1'));
    const now = await form(await who.open(`/slp?${query(BIO)}&fbclid=BIOclick2`, { phone: 'instagram' }));
    tags('the ad', now, adTags(1));
    say('the click is the newest one', now.fbclid === 'BIOclick2' && /\.BIOclick2$/.test(now.fbc || ''), now.fbc);
    const other = await visitor();
    tags('without an ad before it, the bio link', await form(await other.open('/slp?' + query(BIO), { phone: 'instagram' })), BIO);
    tags('a button of ours does not replace the bio link', await form(await other.open('/slp?' + query(OWN_BUTTON))), BIO);
  }),
  story('/slp', 'taps a second ad: the newer one counts, nothing of the first is left', async ({ visitor, tags }) => {
    const who = await visitor();
    const tab = await who.open('/slp?' + adLink(1, 'CLICKone1'));
    await tab.go('/slp?utm_source=fb&ad_id=9999&fbclid=CLICKtwo2');
    tags('in the same tab', await form(tab), { utm_source: 'fb', ad_id: '9999' });
    tags('in a new tab', await form(await who.open('/slp')), { utm_source: 'fb', ad_id: '9999' });
  }),
  story('/slp', 'a newer ad without id numbers, or from another ad platform, still counts as an ad', async ({ visitor, tags }) => {
    const who = await visitor();
    await who.glance('/slp?' + adLink(1, 'CLICKone1'));
    const meta = { utm_source: 'fb', utm_medium: 'paid_social', utm_campaign: 'New' };
    tags('paid_social', await form(await who.open(`/slp?${query(meta)}&fbclid=CLICKtwo2`)), meta);
    const tiktok = { utm_source: 'tiktok', utm_medium: 'cpm', utm_campaign: 'TT1' };
    tags('cpm', await form(await who.open('/slp?' + query(tiktok))), tiktok);
  }),
  story('/form', 'lands on the homepage from the ad, opens /form or /slp another day: the ad counts', async ({ visitor, tags }) => {
    const who = await visitor();
    await who.glance('/?' + adLink(1, 'CLICKone1'));
    tags('/form', await form(await who.open('/form', { days: 3 })), adTags(1));
    tags('/slp', await form(await who.open('/slp', { days: 3 })), adTags(1));
  }),
  story('/', 'passing the ad on to /form does not make the click look newer', async ({ visitor, say, tags }) => {
    const tab = await (await visitor()).open('/?' + adLink(1, 'CLICKone1'));
    const before = await memory(tab);
    await pressHero(tab);
    tags('the ad', await form(tab), adTags(1));
    const after = await memory(tab);
    say('the times stay', before && after && before.time === after.time && before.click.time === after.click.time, { before, after });
  }),
  story('/slp', 'after 90 days the ad is forgotten', async ({ visitor, say, tags }) => {
    const who = await visitor();
    await who.glance('/slp?' + adLink(1, 'CLICKone1'));
    tags('day 89', await form(await who.open('/slp', { days: 89 })), adTags(1));
    const late = await form(await who.open('/slp', { days: 91 }));
    say('day 91: tags and click are gone', late.utm_medium === 'untagged' && !late.ad_id && !late.fbc, late);
  }),
  story('/', 'a tab that stays open does not stretch the 90 days', async ({ visitor, say }) => {
    const who = await visitor();
    await who.glance('/slp?' + adLink(1, 'CLICKone1'));
    const open = await who.open('/', { days: 50 });
    await open.send('Page.addScriptToEvaluateOnNewDocument', { source: '(function () { var now = Date.now; Date.now = function () { return now.call(Date) + 50 * 86400000; }; })();' });
    await open.go('/');
    const late = await form(await who.open('/slp', { days: 150 }));
    say('looked in on day 50 and day 100, came back on day 150: the ad is gone', !late.ad_id && !late.utm_term, late);
  }),

  // ── Which click ──
  story('/slp', 'the phone drops Meta\'s click cookie: it is rebuilt with the time of the real tap', async ({ visitor, say }) => {
    const who = await visitor();
    const first = await who.open('/slp?' + adLink(1, 'CLICKone1'));
    const kept = await memory(first);
    await first.close();
    const now = await form(await who.open('/slp', { days: 4 }));
    say('the time is that of the tap', kept && now.fbc === `fb.1.${kept.click.time}.CLICKone1`, now.fbc);
  }),
  story('/slp', 'two ads, the cookie knows only the first: ad and click still belong together', async ({ visitor, say, tags }) => {
    const who = await visitor();
    const first = await who.open('/slp?' + adLink(1, 'CLICKone1'));
    await first.setClickCookie('fb.1.1798000000000.CLICKone1');
    await first.close();
    const second = await who.open('/slp?' + adLink(2, 'CLICKtwo2'));
    const kept = await memory(second);
    await second.close();
    for (const address of ['/slp', '/form']) {
      const now = await form(await who.open(address));
      tags(address, now, adTags(2));
      say(`${address}: the click is that of the second ad`, kept && now.fbc === `fb.1.${kept.click.time}.CLICKtwo2`, now.fbc);
    }
    const last = await who.open('/form');
    await last.setClickCookie('fb.1.9998000000000.LATERclick3');
    const later = await form(await who.open('/slp'));
    say('a cookie from a later click wins', later.fbc === 'fb.1.9998000000000.LATERclick3', later.fbc);
  }),
  story('/form', 'which click id the form gets when address and cookie disagree', async ({ visitor, say, tags }) => {
    const address = '/form?utm_source=facebook&utm_campaign=x&fbclid=ABC';
    const get = async (cookie, extra = '') => {
      const who = await visitor();
      if (cookie) {
        const tab = await who.open('/privacy-policy');
        await tab.setClickCookie(cookie);
        await tab.close();
      }
      return form(await who.open(address + extra));
    };
    let now = await get('');
    tags('the tags as they came', now, { utm_source: 'facebook', utm_campaign: 'x' });
    say('no cookie: built from the address', /^fb\.1\.\d+\.ABC$/.test(now.fbc || ''), now.fbc);
    now = await get('fb.1.1700000000000.OLDCLICK');
    say('a cookie of an older click: built from the address', /^fb\.1\.\d+\.ABC$/.test(now.fbc || ''), now.fbc);
    now = await get('fb.1.1700000000000.OLDCLICK', '&fbc=fb.1.1766000000000.ABC');
    say('an fbc handed over for this click is taken', now.fbc === 'fb.1.1766000000000.ABC', now.fbc);
    now = await get('', '&fbc=fb.1.1766000000000.OTHER');
    say('one handed over for another click is not', /^fb\.1\.\d+\.ABC$/.test(now.fbc || ''), now.fbc);
    now = await get('fb.1.1766111111111.ABC');
    say('a cookie of this very click is taken as it is', now.fbc === 'fb.1.1766111111111.ABC', now.fbc);
  }),

  // ── No tags: where did they come from? ──
  story('/slp', 'a visit without tags says where it came from', async ({ visitor, say, tags }) => {
    const get = async (address, options, from) => form(await (await visitor()).open(address, options, from));
    tags('inside Instagram', await get('/slp', { phone: 'instagram' }), untagged('instagram', 'slp_hero'));
    const facebook = await get('/slp?fbclid=X1x1x1', { phone: 'facebook' });
    tags('inside Facebook, with a click id', facebook, untagged('facebook', 'slp_hero'));
    say('and the click id arrives', facebook.fbclid === 'X1x1x1' && /\.X1x1x1$/.test(facebook.fbc || ''), facebook);
    tags('only a click id', await get('/slp?fbclid=X1x1x1'), untagged('meta', 'slp_hero'));
    tags('from Google', await get('/slp', {}, 'https://www.google.com/'), untagged('google', 'slp_hero'));
    tags('from another site', await get('/slp', {}, 'https://linktr.ee/x'), untagged('linktr_ee', 'slp_hero'));
    const who = await visitor();
    await who.glance('/slp', { phone: 'instagram' });
    tags('back later without a hint', await form(await who.open('/slp')), untagged('instagram', 'slp_hero'));
    const tab = await who.open('/slp?' + adLink(1, 'CLICKone1'));
    tags('a real ad replaces that', await form(tab), adTags(1));
    const saved = await tab.ask(`sessionStorage.getItem('sprk_attr')`);
    say('such a word is never saved as a tag', !/untagged/.test(saved || ''), saved);
  }),
  story('/form', 'a visit without tags from Google says google, one from nowhere says website / apply', async ({ visitor, say, tags }) => {
    tags('from Google', await form(await (await visitor()).open('/form', {}, 'https://www.google.com/')), untagged('google', 'form_page'));
    const tab = await (await visitor()).open('/form');
    tags('from nowhere', await form(tab), { utm_source: 'website', utm_medium: 'apply', utm_campaign: 'sprknetwork_com', utm_content: 'form_page' });
    const saved = await tab.ask(`sessionStorage.getItem('sprk_attr')`);
    say('these words are never saved as tags', !/website|utm_/.test(saved || ''), saved);
  }),
  story('/', 'from the homepage to /form the name of the app stays right', async ({ visitor, say, tags }) => {
    const tab = await (await visitor()).open('/?fbclid=X1x1x1', {}, 'https://l.instagram.com/');
    await pressHero(tab);
    const now = await form(tab);
    tags('instagram, not meta', now, untagged('instagram', 'hero'));
    say('and the click id arrives', now.fbclid === 'X1x1x1', now.fbclid);
  }),

  // ── Two tabs ──
  story('/slp', 'an old tab keeps its own ad and does not undo a newer one', async ({ visitor, tags }) => {
    const who = await visitor();
    const old = await who.open('/slp?' + adLink(1, 'CLICKone1'));
    await who.glance('/slp?' + adLink(2, 'CLICKtwo2'));
    await old.go('/slp');
    tags('the old tab', await form(old), adTags(1));
    tags('a new visit', await form(await who.open('/slp')), adTags(2));
  }),
  story('/', 'an old homepage tab sends a whole ad and does not undo a newer one', async ({ visitor, tags }) => {
    const who = await visitor();
    await who.glance('/slp?' + adLink(1, 'CLICKone1'));
    const old = await who.open('/');
    await who.glance('/slp?' + adLink(2, 'CLICKtwo2'));
    await pressHero(old);
    tags('the old tab', await form(old), adTags(1));
    tags('the next visit', await form(await who.open('/slp')), adTags(2));
  }),
  story('/', 'a tab without a link of its own follows the newest ad', async ({ visitor, say, tags }) => {
    const who = await visitor();
    await who.glance('/slp?' + adLink(1, 'CLICKone1'));
    const bare = await who.open('/');
    const second = await who.open('/slp?' + adLink(2, 'CLICKtwo2'));
    const kept = await memory(second);
    await second.close();
    await bare.go('/');
    await pressHero(bare);
    const now = await form(bare);
    tags('reloaded', now, adTags(2));
    say('with the click of that ad', kept && now.fbc === `fb.1.${kept.click.time}.CLICKtwo2`, now.fbc);
  }),

  // ── Browsers that store little, damaged memory, odd links ──
  story('/slp', 'the browser keeps things for one tab only: the ad lasts as long as the tab', async ({ visitor, say, tags }) => {
    const tab = await (await visitor()).open('/slp?' + adLink(1, 'CLICKone1'), { storage: 'tab only' });
    tags('this visit', await form(tab), adTags(1));
    await tab.go('/slp?' + query(BIO));
    tags('the next page in the tab', await form(tab), adTags(1));
    await tab.go('/form');
    tags('/form in the same tab', await form(tab), adTags(1));
    say('no script error', !tab.errors.length, tab.errors);
  }),
  story('/slp', 'nothing can be kept and there is only a click id: the second page still isn\'t blank', async ({ visitor, say }) => {
    const tab = await (await visitor()).open('/slp?fbclid=X1x1x1', { storage: 'tab only' });
    await tab.go('/slp');
    const now = await form(tab);
    say('meta / untagged, with the click id', now.utm_source === 'meta' && now.utm_medium === 'untagged' && now.fbclid === 'X1x1x1', now);
  }),
  story('/slp', 'a damaged memory never breaks the page', async ({ visitor, say }) => {
    for (const bad of ['{bad', 'null', '[]', '"x"', '7', '{"tags":5,"time":1}', '{"tags":{"ad_id":{"a":1}},"time":"soon","click":{"id":{},"time":null}}', '{"tags":{"ad_id":"1"},"time":99999999999999}']) {
      const tab = await (await visitor()).open('/slp');
      await tab.ask(`localStorage.setItem('sprk_source', ${JSON.stringify(bad)})`);
      await tab.go('/slp');
      const now = await form(tab);
      say(`memory ${bad.slice(0, 40)}: the form opens as for a new visitor`, now.utm_medium === 'untagged' && !now.ad_id && !tab.errors.length, { now, errors: tab.errors });
    }
  }),
  story('/slp', 'the block that remembers fails: the pages still read their own address', async ({ visitor, say, tags }) => {
    const broken = { inject: [`Object.defineProperty(window, 'sprkSource', { get: function () { return function () { return null; }; }, set: function () {} });`] };
    const who = await visitor();
    const slp = await form(await who.open('/slp?' + adLink(1, 'CLICKone1'), broken));
    tags('/slp', slp, adTags(1));
    say('/slp: the click', /\.CLICKone1$/.test(slp.fbc || ''), slp.fbc);
    const tab = await who.open('/form?utm_source=facebook&fbclid=ABC', broken);
    const now = await form(tab);
    tags('/form', now, { utm_source: 'facebook' });
    say('/form: the click', /\.ABC$/.test(now.fbc || ''), now.fbc);
    say('no script error', !tab.errors.length, tab.errors);
  }),
  story('/slp', 'the link of a button carries the remembered ad too, for a form that can\'t load', async ({ visitor, say, tags }) => {
    const who = await visitor();
    await who.glance('/slp?' + adLink(1, 'CLICKone1'));
    const tab = await who.open('/slp', { typeform: 'refused' });
    const link = read(await tab.ask(`document.querySelector('a[data-cta="slp_hero"]').href`));
    say('it leads to the form\'s own page', link.to.endsWith('/to/' + FORM), link.to);
    tags('the ad', link.fields, adTags(1));
    say('with the numbers of visit and person', link.fields.lead_id && link.fields.event_id, link.fields);
  }),
  story('/slp', 'a broken, endless link is not remembered', async ({ visitor, say }) => {
    const kept = await memory(await (await visitor()).open(`/slp?utm_campaign=${'x'.repeat(3000)}&ad_id=77&fbclid=${'y'.repeat(3000)}`));
    say('only the part that makes sense stays', kept && kept.tags && kept.tags.ad_id === '77' && !kept.tags.utm_campaign && !kept.click, kept);
  }),
  story('/form', 'a /form link copied from the address bar counts for this visit, but isn\'t remembered for the friend', async ({ visitor, say, tags }) => {
    const who = await visitor();
    const now = await form(await who.open(`/form?${ad('paidSocial', 1).query}&event_id=lead_1_a&cta_source=hero&fbp=fb.1.1700000000000.1234567890`));
    tags('this visit', now, adTags(1));
    say('Meta\'s number for the browser of whoever copied it stays behind', !now.fbp, now.fbp);
    tags('the next one', await form(await who.open('/slp')), untagged('direct', 'slp_hero'));
  }),

  // ── /form on its own ──
  story('/form', 'takes the button and the number of the visit from the page before', async ({ visitor, say }) => {
    const now = await form(await (await visitor()).open('/form?cta_source=hero&event_id=E1'));
    say('the visit keeps its number', now.event_id === 'E1', now.event_id);
    say('the button is named', now.cta_source === 'hero' && now.utm_content === 'hero', now);
  }),
  story('/form', 'an ad saved in this tab is used whole, without words of our own', async ({ visitor, say, tags }) => {
    const tab = await (await visitor()).open('/form');
    await tab.ask(`sessionStorage.setItem('sprk_attr', JSON.stringify({ utm_source: 'facebook', utm_medium: 'paid', utm_campaign: 'camp1', ad_id: '123', event_id: 'SAVED1' }))`);
    await tab.go('/form');
    const now = await form(tab);
    tags('the saved ad', now, { utm_source: 'facebook', utm_medium: 'paid', utm_campaign: 'camp1', ad_id: '123' });
    say('and its visit', now.event_id === 'SAVED1', now.event_id);
  }),
  story('/form', 'the number of the person stays, and never comes from the address', async ({ visitor, say }) => {
    const tab = await (await visitor()).open('/form');
    const first = (await form(tab)).lead_id;
    await tab.go('/form');
    const again = (await form(tab)).lead_id;
    say('it survives a reload', first && first === again, again);
    await tab.go('/form?lead_id=SHAREDbyafriend1');
    const shared = (await form(tab)).lead_id;
    say('a shared link does not change it', shared === first, shared);
    const other = (await form(await (await visitor()).open('/form?lead_id=SHAREDbyafriend1'))).lead_id;
    say('nor hands it to a new visitor', other && other !== 'SHAREDbyafriend1', other);
    const who = await visitor();
    const there = (await form(await who.open('/slp'))).lead_id;
    const here = (await form(await who.open('/form'))).lead_id;
    say('/slp and /form know the same person', there && there === here, { slp: there, form: here });
  }),
  ...['/form', '/slp'].map(page => story(page, 'the Lead is reported even when the thanks fail', async ({ visitor, say }) => {
    const tab = await (await visitor()).open(page + '?' + adLink(1, 'CLICKone1'));
    await form(tab);
    await tab.ask(`(function () {
      Element.prototype.setAttribute = function () { throw new Error('sabotage'); };
      try { window.__formOptions.onSubmit({}); } catch (e) {}
    })()`);
    say('one Lead', await until(() => tab.pixel.filter(call => call[1] === 'Lead').length === 1, 1000));
  })),

  // ── Pages of their own ──
  story('/lander556791', 'the service refuses the answers: the page says so, and not "Application Received"', async ({ visitor, say }) => {
    for (const [how, sending] of [['nobody answers', 'refused'], ['the answer is no', 'says no']]) {
      const tab = await (await visitor()).open('/lander556791', { sending });
      await tab.press('#submitBtn');
      say(`${how}: the message appears`, await until(() => tab.ask(`document.getElementById('formError').checkVisibility()`), 2000));
      say(`${how}: no "Application Received"`, !await tab.ask(`document.getElementById('formSuccess').checkVisibility()`));
    }
  }),
  story('/welcome', 'the calendar gets the booked time, and the time leaves the address', async ({ visitor, say }) => {
    const tab = await (await visitor()).open('/welcome-Testname?t=2026-11-20T15:00-05:00', { pixel: 'cookies' });
    say('the time is gone from the address', !tab.sees.some(address => /2026/.test(address)), tab.sees);
    await tab.press('#cal-google');
    const left = await until(() => tab.jar.popups.flatMap(one => one.left)[0], 4000);
    say('Google\'s calendar opens with it', left && read(left).fields.dates === '20261120T200000Z/20261120T203000Z', left);
    say('Apple\'s entry holds it too', /DTSTART:20261120T200000Z/.test(decodeURIComponent(await tab.ask(`document.getElementById('cal-apple').href`))));
  }),

  // ── The checkout pages ──
  // (Two links opened one after the other in the same tab do get mixed on these two pages. That isn't checked here.)
  ...['/Funnel1', '/Funnel2'].map(page => story(page, 'the browser still holds the click of an older ad: the one just tapped counts', async ({ visitor, say, tags }) => {
    const who = await visitor();
    const before = await who.open('/privacy-policy');
    await before.setClickCookie('fb.1.1798000000000.CLICKone1');
    await before.close();
    const fields = await checkout(await who.open(`${page}?${adLink(2, 'CLICKtwo2')}`));
    tags('the ad', fields, adTags(2));
    say('and its click', /^fb\.1\.\d{13}\.CLICKtwo2$/.test(fields.fbc || ''), fields.fbc);
    const same = await checkout(await who.open(`${page}?${adLink(1, 'CLICKone1')}`));
    say('a cookie of this very click is taken as it is', same.fbc === 'fb.1.1798000000000.CLICKone1', same.fbc);
  })),
  ...['/Funnel1', '/Funnel2'].map(page => story(page, 'an ad remembered by the other pages never slips into the checkout link', async ({ visitor, say, tags }) => {
    const who = await visitor();
    await who.glance('/slp?' + adLink(1, 'CLICKone1'));
    const tab = await who.open('/', { days: 3 });
    const newsletter = { utm_source: 'newsletter', utm_medium: 'email', utm_campaign: 'promo' };
    await tab.go(`${page}?${query(newsletter)}`);
    tags('an ad remembered elsewhere stays out of a newsletter link', await checkout(tab), newsletter);
    const fields = await checkout(await who.open(`${page}?${adLink(2, 'CLICKtwo2')}`));
    tags('an ad link of its own', fields, adTags(2));
    say('with its click', fields.fbclid === 'CLICKtwo2', fields.fbclid);
  })),
];
