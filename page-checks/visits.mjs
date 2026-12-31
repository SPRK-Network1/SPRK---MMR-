// Checks that open the pages, press every button and look at what arrives.
import { sleep, until } from './browser.mjs';
import { BUTTON, DISCORD, FORM_OPTIONS, LEAD, META_PICTURE, PAGES, VISITS, fingerprint, masked } from './table.mjs';

const MAIN = Object.keys(VISITS)[0]; // an ad link, with animations, on a phone: what most people come with
const short = value => JSON.stringify(value === undefined ? '' : value).slice(0, 110);

// ── Comparing with the table ────────────────────────────────────────────────────────────────────────────────────

function fits(want, got, button) {
  if (want.maybe) return fits(want.maybe, got, button);
  if (want instanceof RegExp) return want.test(got);
  if (want.fingerprint) return fingerprint(got) === want.fingerprint;
  return got === (want === BUTTON ? button : want);
}

export function compare(want, got, button) {
  const wrong = [];
  for (const key of Object.keys(want)) {
    const absent = got[key] === undefined || got[key] === '';
    if (absent && !want[key].maybe) wrong.push(`${key} is missing`);
    else if (absent) continue;
    else if (fits(want[key], got[key], button)) continue;
    else if (want[key].fingerprint) wrong.push(`${key} is another one: its fingerprint is ${fingerprint(got[key])}, the table says ${want[key].fingerprint}`);
    else wrong.push(`${key} is ${short(got[key])}, the table says ${typeof want[key] !== 'string' ? 'something else' : short(want[key] === BUTTON ? button : want[key])}`);
  }
  for (const key of Object.keys(got)) if (!(key in want)) wrong.push(`${key} (${short(got[key])}) should not be there`);
  return wrong;
}

// What Meta is told, call by call: the same words, the same values inside, and nothing behind them. An event number that
// is the same for everybody, a value or a second event would change what Meta counts.
function compareCalls(want, got, button) {
  const same = (one, other) => one.length === other.length && one.every((part, i) => (part && typeof part === 'object'
    ? other[i] && typeof other[i] === 'object' && !compare(part, other[i], button).length
    : part === other[i]));
  if (want.length === got.length && want.every((call, i) => same(call, got[i]))) return [];
  const say = calls => calls.map(call => call.map(part => (typeof part === 'string' ? part : JSON.stringify(part, (_, v) => (v instanceof RegExp ? '…' : v)))).join(' ').slice(0, 330)).join(' | ') || 'nothing';
  return [`Meta is told: ${say(got)}. The table says: ${say(want)}`];
}

// An address taken apart: where it leads and what it carries.
export function read(address) {
  const url = new URL(address);
  return { to: url.origin + url.pathname, ...asFields([...url.searchParams]) };
}
function asFields(pairs) {
  const twice = pairs.map(([key]) => key).filter((key, i, all) => all.indexOf(key) !== i);
  return { fields: Object.fromEntries(pairs), ...(twice.length ? { problem: `${twice.join(', ')} arrives twice` } : {}) };
}

// What a form of our own sends: JSON, or the parts of a form.
function readSent({ to, body, type }) {
  const parts = [...body.matchAll(/name="([^"]+)"\r?\n\r?\n([\s\S]*?)\r?\n--/g)].map(m => [m[1], m[2]]);
  return { to: masked(to), ...(/multipart/.test(type) ? asFields(parts) : { fields: JSON.parse(body) }) };
}

// ── One visit ───────────────────────────────────────────────────────────────────────────────────────────────────

const withLink = (address, link) => address + (link ? (address.includes('?') ? '&' : '?') + link : '');
const addressOf = (page, link) => withLink(PAGES[page].named ? PAGES[page].named.addresses[0] : page, link);
const optionsOf = ({ phone, days, storage, typeform, scripts, screen, motion }) => ({ phone, days, storage, typeform, scripts, screen, motion });
const pathNow = tab => new URL(tab.opened.at(-1)).pathname.replace(/\/$/, '') || '/';
const ownForm = one => /script\.google|web3forms/.test(one.to);

// Fills in a form of our own, question by question, and sends it.
const FILL_IN = {
  async '/Waitlist'(tab, typed, visit) {
    const on = '.step.active .btn-primary';
    for (const [field, text] of [['#firstName', typed.first], ['#lastName', typed.last], ['#email', typed.email], ['#phone', typed.phone]]) {
      await tab.type(field, text);
      await tab.press(on);
    }
    if (visit === VISITS['no tags']) {
      await tab.press('.step.active .option-btn:last-of-type'); // "Other"
      await tab.type('.step.active .tf-input', typed.text);
      await tab.press(on);
    } else await tab.press('.step.active .option-btn');
    await tab.type('#why', typed.text);
    await tab.press(on);
  },
  async '/lander556791'(tab, typed) {
    for (const [field, text] of [['#firstName', typed.first], ['#lastName', typed.last], ['#email', typed.email], ['#phone', typed.phone], ['#message', typed.text]]) await tab.type(field, text);
    await tab.press('#consentT');
    await tab.press('#newsletter');
    await tab.press('#submitBtn');
  },
};

// Presses a button, follows it, and gives back where the visitor ends up and what goes along.
async function follow(tab, page, button, visit, fallback = '#failed-link') {
  const row = PAGES[page];
  const noScripts = visit.scripts === 'off';
  const selector = row.buttons[button];
  const earlier = tab.jar.popups.length; // tabs that other presses have opened

  if (noScripts && /sticky/.test(button)) {
    // Without scripts the bar at the bottom never comes up. Its link must still be the same as the others'.
    const links = await tab.ask(`[].map.call(document.querySelectorAll(${JSON.stringify(Object.values(row.buttons).join(','))}), function (a) { return a.href; })`);
    if (new Set(links).size !== 1) return { problem: `the links in the page itself differ: ${[...new Set(links)].join(' and ').slice(0, 200)}` };
    return follow(tab, page, Object.keys(row.buttons).find(name => !/sticky/.test(name)), visit, fallback);
  }
  if (selector) {
    if (/sticky/.test(button)) await tab.showSticky();
    await tab.press(selector);
  }
  if (row.typed) await FILL_IN[page](tab, row.typed, visit);

  const elsewhere = () => [tab, ...tab.jar.popups.slice(earlier)].flatMap(one => one.left)[0];
  const arrived = () => tab.forms[0] || elsewhere() || (row.typed && tab.sent.find(ownForm));

  // /form can't show the form: a link on it leads to the form's own page.
  if (visit.typeform === 'refused' || noScripts) {
    await until(() => arrived() || (pathNow(tab) === '/form' && tab.loads > 0), 6000);
    if (!arrived() && pathNow(tab) === '/form') await tab.press(noScripts ? 'noscript a' : fallback);
  }
  const there = await until(arrived, 6000);
  if (!there) return { problem: 'nothing arrived anywhere' };
  if (there.id) {
    if (there.options !== FORM_OPTIONS[there.how]) return { problem: `the form is opened with other options: ${there.options}` };
    // With animations on, a page may still have something up its sleeve.
    if (visit.motion && await until(() => tab.left[0], 300)) return { problem: `the form is open, and the page still leaves for ${tab.left[0].slice(0, 80)}` };
    return { to: `the form ${there.id} ${there.how === 'popup' ? 'in a popup' : there.how}`, fields: there.fields };
  }
  if (!there.to) return read(there);
  await sleep(150);
  const times = tab.sent.filter(ownForm).length;
  return { ...readSent(there), ...(times === 1 ? {} : { problem: `the answers are sent ${times} times` }) };
}

// Whom a page talks to besides those in the table, also after a press or when the application is sent. The buttons of
// some pages lead to /form.
function strangers(tab, page, visit) {
  const known = [...PAGES[page].asks, ...PAGES['/form'].asks, ...(visit.scripts === 'off' ? [META_PICTURE] : [])];
  const own = address => PAGES[page].typed && ownForm({ to: address }); // two pages send a form of their own
  return [...tab.asked].filter(address => !known.includes(address) && !own(address)).map(address => `also asks ${address} for something, or sends something there`);
}

// Opens a page the way this visit goes, in a browser of its own.
async function visitPage(browser, site, page, visit, then, address = addressOf(page, visit.link)) {
  const jar = await browser.jar(site);
  try {
    if (visit.first) {
      const earlier = await jar.tab({ ...optionsOf(visit), days: 0 });
      await earlier.go(addressOf(page, visit.first));
      await earlier.close();
    }
    const tab = await jar.tab(optionsOf(visit));
    await tab.go(address);
    return await then(tab);
  } finally {
    await jar.close();
  }
}

const attempt = async (what, run) => {
  try { return (await run()).map(problem => (what ? `${what}: ${problem}` : problem)); } catch (error) { return [`${what ? `${what}: ` : ''}${error.message}`]; }
};
const scriptErrors = tab => tab.errors.map(error => `script error: ${error}`);

// ── The checks ──────────────────────────────────────────────────────────────────────────────────────────────────

function arrivalCheck(page, name) {
  const row = PAGES[page], visit = VISITS[name], want = row.arrives[name];
  const buttons = Object.keys(row.buttons);
  const ways = visit.typeform === 'refused' && row.fallback ? Object.entries(row.fallback) : buttons.map(button => [button, undefined]);

  return {
    page, name,
    async run(browser, site) {
      const problems = [];
      if (!want) {
        // No button to a form or a checkout, or a form that can't be sent without scripts: nothing may go anywhere.
        return attempt('', () => visitPage(browser, site, page, visit, async tab => {
          const gone = () => [tab, ...tab.jar.popups].flatMap(one => [...one.left, ...one.forms.map(form => form.id), ...one.sent.map(sent => sent.to)]);
          await until(() => gone().length, name === MAIN ? 2000 : 400);
          return [...gone().map(to => `leads to ${to}, the table says nowhere`), ...scriptErrors(tab)];
        }));
      }
      const press = async (tab, button, fallback) => {
        const got = await follow(tab, page, button, visit, fallback);
        if (got.problem) return [got.problem];
        return [
          ...(got.to === want.to ? [] : [`leads to ${got.to}, the table says ${want.to}`]),
          ...compare(want.fields, got.fields, button),
          // One visit, one number: Meta counts the browser's report and the server's as one because of it.
          ...sameVisit(tab, got),
          ...strangers(tab, page, visit),
          ...scriptErrors(tab),
        ];
      };
      if (row.newTabs) {
        // The page stays where it is when a button opens a new tab: one visit is enough for all buttons.
        return attempt('', () => visitPage(browser, site, page, visit, async tab => {
          for (const button of buttons) problems.push(...await attempt(button, () => press(tab, button)));
          return problems;
        }));
      }
      for (const [name, fallback] of ways) {
        problems.push(...await attempt(name, () => visitPage(browser, site, page, visit, tab => press(tab, row.fallback ? buttons[0] : name, fallback))));
      }
      return problems;
    },
  };
}

function sameVisit(tab, got) {
  const hop = tab.opened.map(address => new URL(address)).find(url => url.pathname === '/form' && url.searchParams.has('event_id'));
  if (!hop || !got.fields.event_id) return [];
  return hop.searchParams.get('event_id') === got.fields.event_id ? [] : ['the visit has another event_id at the form than on the page it came from'];
}

// The page opens cleanly: no script error, no missing file, no stranger among the addresses it asks, Meta is told
// exactly what the table says, and there is no link or button the table doesn't know.
const CONTROLS = `(function () {
  var count = {};
  function add(what) { count[what] = (count[what] || 0) + 1; }
  [].forEach.call(document.querySelectorAll('a[href]'), function (a) {
    var raw = a.getAttribute('href'), url = new URL(a.href);
    if (raw.charAt(0) === '#') add('this page');
    else if (url.protocol === 'mailto:') add('mail');
    else if (url.protocol === 'javascript:') add('back');
    else add(url.origin === location.origin ? url.pathname : url.hostname + url.pathname);
  });
  [].forEach.call(document.querySelectorAll('button, summary, [role=button], input[type=submit], input[type=button]'), function () { add('buttons'); });
  [].forEach.call(document.querySelectorAll('input:not([type=submit]):not([type=button]), select, textarea'), function () { add('fields'); });
  [].forEach.call(document.querySelectorAll('iframe, [data-tf-live], [data-tf-widget], [data-tf-popup], [data-tf-slider], [data-tf-popover], [data-tf-sidetab]'), function () { add('embedded pages or forms'); });
  return count;
})()`;
const FORM_IS_FREE = `(function () {
  var box = document.getElementById('stand-in-form');
  if (!box) return false;
  box.scrollIntoView({ block: 'center', behavior: 'instant' });
  var r = box.getBoundingClientRect();
  return r.height > 300 && [.25, .5, .75].every(function (part) { return document.elementFromPoint(r.left + r.width / 2, r.top + r.height * part) === box; });
})()`;

function openCheck(page) {
  const row = PAGES[page];
  return {
    page, name: 'opens cleanly, with no button the table does not know',
    async run(browser, site) {
      const problems = await attempt('', () => visitPage(browser, site, page, VISITS[MAIN], async tab => {
        await until(() => tab.pixel.length >= row.pixel.length, 3000);
        const found = [
          ...scriptErrors(tab),
          ...tab.missing.map(file => `${file} is not there`),
          ...[...tab.asked].filter(address => !row.asks.includes(address)).map(address => `asks ${address} for something, the table doesn't know that address`),
          ...row.asks.filter(address => !tab.asked.has(address)).map(address => `no longer asks ${address}`),
          ...compareCalls(row.pixel, tab.pixel, Object.keys(row.buttons)[0]),
          // Meta reads the click in the address. A page that tidies its address up too early takes it away.
          ...tab.sees.filter(address => !address.includes(new URLSearchParams(VISITS[MAIN].link).get('fbclid'))).map(() => 'the click (fbclid) is gone from the address before Meta\'s script could read it'),
        ];
        const now = await tab.ask(CONTROLS);
        for (const what of new Set([...Object.keys(now), ...Object.keys(row.controls)])) {
          if (now[what] !== row.controls[what]) found.push(`${what}: ${now[what] || 0} on the page, the table says ${row.controls[what] || 0}`);
        }
        if (tab.forms.some(form => form.how === 'in the page') && !await until(() => tab.ask(FORM_IS_FREE), 3000)) {
          found.push('the form can\'t be touched: something lies on top of it, or its box is too small');
        }
        return found;
      }));
      // Every address the team sends with a lead's first name in it.
      for (const address of (row.named || { addresses: [] }).addresses) {
        problems.push(...await attempt(address, () => visitPage(browser, site, page, { link: '' }, async tab => {
          const shown = await tab.ask(`(document.querySelector(${JSON.stringify(row.named.shownIn)}) || {}).textContent || ''`);
          return [
            ...(tab.sees.length ? [] : ['Meta\'s script did not start']),
            ...(/testname/i.test(JSON.stringify([tab.sees, tab.pixel])) ? ['the name is still in the address, or in what Meta is told'] : []),
            ...(/Testname/.test(shown) ? [] : [`the page doesn't greet by name: ${short(shown)}`]),
          ];
        }, address)));
      }
      return problems;
    },
  };
}

// Every press is reported to Meta once, with the button's name and the ad it belongs to, and nothing else is.
function clickCheck(page) {
  const row = PAGES[page];
  return {
    page, name: 'tells Meta of a press once, with the button and the ad, and of nothing else',
    async run(browser, site) {
      const problems = [];
      const want = [...row.pixel, ...row.click];
      for (const button of Object.keys(row.buttons)) {
        problems.push(...await attempt(button, () => visitPage(browser, site, page, { ...VISITS[row.clickVisit || MAIN], motion: false }, async tab => {
          await follow(tab, page, button, {});
          await until(() => tab.pixel.length >= want.length, 2000);
          await sleep(150);
          return compareCalls(want, tab.pixel, button);
        })));
      }
      return problems;
    },
  };
}

// The panel that ?debug=1 opens shows what would arrive, also what comes a moment later: Meta's script writes its two
// cookies only once it is there. Whoever checks a link with it must not read "empty" for a field that arrives.
function panelCheck(page) {
  const row = PAGES[page];
  return {
    page, name: 'the check panel (?debug=1) shows what arrives',
    async run(browser, site) {
      const want = { ...row.arrives[MAIN].fields, ...row.panel };
      for (const key of Object.keys(want)) if (want[key] === null) delete want[key];
      const jar = await browser.jar(site);
      try {
        const tab = await jar.tab({ pixelAfter: row.waits ? 300 : 1500 });
        return await attempt('', async () => {
          await tab.go(addressOf(page, VISITS[MAIN].link + '&debug=1'));
          let wrong = ['no panel'];
          await until(async () => {
            const text = await tab.ask(`(document.querySelector('body > pre') || {}).textContent || ''`);
            const shown = Object.fromEntries([...text.matchAll(/^ {2}ok {3}(\w+) +(.+)$/gm)].map(m => [m[1], m[2]]));
            wrong = text ? compare(want, shown, 'debug') : wrong;
            return !wrong.length;
          }, 6000);
          return wrong;
        });
      } finally {
        await jar.close();
      }
    },
  };
}

// The application is sent (to the stand-in): Meta hears of it once, under the same number the form has, and only then
// the page says thanks and opens the way to the Discord.
function sentCheck(page) {
  const button = Object.keys(PAGES[page].buttons)[0];
  return {
    page, name: 'after the application: one Lead for Meta, the thanks, the Discord link, and nobody else hears of it',
    async run(browser, site) {
      return attempt('', () => visitPage(browser, site, page, VISITS[MAIN], async tab => {
        const { fields } = await follow(tab, page, button, {});
        const discord = `[].filter.call(document.querySelectorAll('a[data-discord]'), function (a) { return a.checkVisibility(); }).map(function (a) { return a.href; })`;
        const before = await tab.ask(discord);
        await until(() => tab.pixel.some(call => call[1] === 'FormReady'), 2000);
        const told = tab.pixel.length;
        await tab.ask('window.__formOptions.onSubmit({ responseId: "stand-in" })');
        const thanks = await until(() => tab.ask(`[].some.call(document.querySelectorAll('.apply__done'), function (el) { return el.checkVisibility(); })`), 4000);
        const calls = tab.pixel.slice(told);
        const after = await tab.ask(discord);
        await tab.press('.apply__done a[data-discord]');
        const invited = await until(() => tab.jar.popups.flatMap(one => one.left)[0], 2000);
        return [
          ...(before.includes(DISCORD) ? ['the Discord link is open before the application is sent'] : []),
          ...compareCalls([LEAD(fields.event_id)], calls, button),
          ...(thanks ? [] : ['no thanks appear']),
          ...(after.length && after.every(href => href === DISCORD) ? [] : [`the Discord link leads to ${after.join(', ') || 'nowhere'}`]),
          ...(invited === DISCORD ? [] : [`a press on the Discord button leads to ${invited || 'nowhere'}`]),
          ...strangers(tab, page, {}),
          ...scriptErrors(tab),
        ];
      }));
    },
  };
}

export function visitChecks() {
  return Object.keys(PAGES).flatMap(page => {
    const row = PAGES[page];
    return [
      openCheck(page),
      ...Object.keys(VISITS).filter(name => name in row.arrives).map(name => arrivalCheck(page, name)),
      ...(row.click ? [clickCheck(page)] : []),
      ...(row.panel ? [panelCheck(page)] : []),
      ...(page === '/slp' || page === '/form' ? [sentCheck(page)] : []),
    ];
  });
}
