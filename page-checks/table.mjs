// What every page has to pass on, for every kind of visit. The checks compare the pages with this table.
//
// Changed a page on purpose? Then change its rows here in the same commit. Nothing else has to be touched.
//
//   fields    what arrives at the application form or in the checkout's address, and nothing more than that
//   BUTTON    stands for the name of the button that was pressed
//   /…/       a value that is new on every visit, for example a time
//   maybe     arrives or not, both are fine

import { createHash } from 'node:crypto';

// A few codes on the pages are not repeated here, only their fingerprint: the partners' codes, the key of the service
// that mails a form, the address of the waiting list's script. That is enough to notice when one of them changes.
export const fingerprint = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
export const masked = address => address.replace(/(script\.google\.com)\/(.+)$/, (_, host, rest) => `${host}/#${fingerprint(rest)}`);

// ── Numbers and addresses that stand in several places ──────────────────────────────────────────────────────────

export const FORM = 'Z4tVuE1O';                 // the application form: /, /test, /slp and /form open this one
export const PIXEL = '1746915513340219';        // Meta
export const DISCORD = 'https://discord.gg/TcURpuPeFU';
const FIRST_MONTH_1 = 'https://commas.com/checkout/NK1MpM9wC0vOQys';
const FIRST_MONTH_37 = 'https://commas.com/checkout/V2ZDOAOhU9Wh0';
const ONE_TIME_PROMO = 'https://whop.com/checkout/plan_LnFEQd4lFVbug';
const PARTNER_CHECKOUT = 'https://www.fanbasis.com/agency-checkout/sprk-network/60XK9';
const WAITLIST = 'https://script.google.com/#eda68159d3c8';
const FORM_MAIL = 'https://api.web3forms.com/submit';

// /slp stays as it is, letter for letter. This is the fingerprint (sha256) of its file. It changes only together with
// a change that the owner has asked for.
export const UNTOUCHED = {
  '/slp': 'c294134a8da61f0e51a29ca0108b1fa9e313a25d916a68b4dff7dc73e5e5d094',
};

// The block that remembers the ad stands word for word on these pages. A page that gets it later joins the list.
export const AD_MEMORY = {
  pages: ['/', '/slp', '/form'],
  from: '<!-- ═══ Where this visitor came from ═',
  to: '<!-- ═══ End where this visitor came from ═',
};

// The two checkout pages are twins. They differ in this many lines, and there only in these words.
export const TWINS = {
  pages: ['/Funnel1', '/Funnel2'],
  lines: 25,
  words: [/Funnel[12]/g, /f[12]page/g, new RegExp([FIRST_MONTH_1, FIRST_MONTH_37].map(address => address.split('/').pop()).join('|'), 'g'), /\$(1|37)(?!\d)/g],
  // Only used to say which of the two was changed, when they no longer match.
  asOf: { '/Funnel1': 'e7a4ef752a75', '/Funnel2': '15b21913c9ac' },
};

// Addresses that vercel.json leads to another page's file. "name" stands for the first name of a lead. The live site
// tells capitals from small letters, so /Special-name needs a line of its own.
export const ALSO_SERVED = {
  '/welcome-name': '/welcome',
  '/special-name': '/special', '/Special-name': '/special',
  '/one-dollar-offer': '/special', '/one-dollar-offer-name': '/special',
};

// What lies in the root of the repository beside the folders of the pages. The live site is made from it, and a new name
// there can change all of it: with a folder "public" only that folder is served, a package.json can start a build, and a
// middleware answers before the pages do.
export const ROOT = ['docs', 'images', 'page-checks', 'script.js', 'styles.css', 'tokens.css', 'vercel.json'];

// What .vercelignore keeps off the live site. With the name of a page in it, that page would be gone there.
export const KEPT_OFF = ['page-checks', 'docs'];

// ── The links people come with ──────────────────────────────────────────────────────────────────────────────────

// The two texts for "URL parameters" in the ads manager. Meta fills in the {{…}} when somebody taps the ad.
const AD_TEXTS = {
  paidSocial: 'utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}&campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}',
  placement: 'utm_source={{site_source_name}}&utm_medium={{placement}}&utm_campaign={{campaign.name}}&utm_content={{ad.name}}&utm_term={{adset.id}}&campaign_id={{campaign.id}}&adset_id={{adset.id}}&ad_id={{ad.id}}',
};

// An ad as Meta fills it in: the query of the link, and the tags that have to arrive. The values are as awkward as real
// ones: ids with 18 digits, which a number can't hold, and names with signs that mean something in an address.
export function ad(text, number) {
  const values = {
    'site_source_name': 'ig', 'placement': 'Instagram_Reels',
    'campaign.name': `Leads & Calls 20% off #${number}`, 'adset.name': `1% Lookalike 25+ ${number}`, 'ad.name': `Video ${number} (hook B) 🔥`,
    'campaign.id': `12021546789012${number}101`, 'adset.id': `12021546789012${number}203`, 'ad.id': `12021546789012${number}307`,
  };
  const pairs = AD_TEXTS[text].split('&').map(pair => {
    const [key, value] = pair.split('=');
    return [key, value.replace(/\{\{(.+?)\}\}/g, (_, name) => values[name])];
  });
  return {
    query: pairs.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&'),
    tags: Object.fromEntries(pairs),
  };
}
const AD_1 = ad('paidSocial', 1);
const AD_2 = ad('placement', 2);
const BIO = { utm_source: 'instagram', utm_medium: 'bio', utm_campaign: 'organic' };
export const query = tags => new URLSearchParams(tags).toString();

// The fbclid Meta adds to a link. Real ones are about this long.
const clickId = name => `IwZXh0bgNhZW0BMABhZGlkAas${'Xy7_kQ-w'.repeat(14)}_aem_${name}`;
const AD_CLICK = clickId('adClick1'), EARLIER_CLICK = clickId('earlierClick2'), BIO_CLICK = clickId('bioClick3');

// ── The kinds of visit ──────────────────────────────────────────────────────────────────────────────────────────

const AD_LINK = `${AD_1.query}&fbclid=${AD_CLICK}`;
export const VISITS = {
  // This one runs with animations, as for most people. The others run without them, which is faster.
  'ad link, utm_medium=paid_social': { link: AD_LINK, motion: true },
  'ad link, utm_medium=placement': { link: `${AD_2.query}&fbclid=${AD_CLICK}` },
  'ad link with an extra placement': { link: `${AD_LINK}&placement=Instagram_Reels`, only: ['/Funnel1', '/Funnel2'] }, // nobody else passes it on
  'ad link, on a computer': { link: AD_LINK, screen: 'computer' },
  'a second ad, after an earlier one': { first: `${AD_2.query}&fbclid=${EARLIER_CLICK}`, link: AD_LINK },
  'bio link': { link: `${query(BIO)}&fbclid=${BIO_CLICK}`, phone: 'instagram' },
  'no tags': { link: '' },
  'ad link, back 5 days later without it': { first: AD_LINK, link: '', days: 5 },
  'ad link, nothing can be stored': { link: AD_LINK, storage: 'refused' },
  'ad link, Typeform blocked': { link: AD_LINK, typeform: 'refused', only: ['/', '/test', '/slp', '/form'] }, // nobody else opens that form
  'ad link, scripts off': { link: AD_LINK, scripts: 'off' },
};
// The three visits with the first ad have to bring the same.
const firstAd = arrival => ({
  'ad link, utm_medium=paid_social': arrival, 'ad link, on a computer': arrival, 'a second ad, after an earlier one': arrival,
});

// ── The fields ──────────────────────────────────────────────────────────────────────────────────────────────────

export const BUTTON = '<button>';
const TIME = '\\d{13}';
const CLICKED = id => ({ fbclid: id, fbc: new RegExp(`^fb\\.1\\.${TIME}\\.${id}$`) });
const CLICKED_EARLIER = id => ({ fbc: new RegExp(`^fb\\.1\\.${TIME}\\.${id}$`) });
const FBP = { fbp: new RegExp(`^fb\\.1\\.${TIME}\\.\\d+$`) };
const FBP_BY_LUCK = { fbp: { maybe: FBP.fbp } }; // comes along only when Meta's script was faster than the page
const EVENT_ID = new RegExp(`^lead_${TIME}_[a-z0-9]+$`);
const VISIT = { event_id: EVENT_ID, cta_source: BUTTON };
const PERSON = { lead_id: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/ };
const UNTAGGED = (source, medium, content = BUTTON) => ({ utm_source: source, utm_medium: medium, utm_campaign: 'sprknetwork_com', utm_content: content });

// ── Where a button leads ────────────────────────────────────────────────────────────────────────────────────────

const inPage = fields => ({ to: `the form ${FORM} in the page`, fields: { ...fields, ...VISIT, ...PERSON } });
const popup = fields => ({ to: `the form ${FORM} in a popup`, fields: { ...fields, ...VISIT, ...PERSON } });
const ownPage = fields => ({ to: `https://form.typeform.com/to/${FORM}`, fields });
const ownPageFull = fields => ownPage({ ...fields, ...VISIT, ...PERSON });
const sale = (checkout, funnel) => fields => ({ to: checkout, fields: { ...fields, ...VISIT, funnel } });
const bare = address => ({ to: address, fields: {} });

// How the pages open the form. Another option can change a lot, for example switch every sending off.
export const FORM_OPTIONS = {
  'in the page': 'container, hidden, inlineOnMobile=true, onReady, onSubmit',
  'popup': 'hidden, keepSession=true, onClose, onReady, onSubmit',
};

// The same for every kind of visit: the page ignores where people come from.
const always = (arrival, other = {}) => Object.fromEntries(Object.keys(VISITS).filter(name => !VISITS[name].only)
  .map(name => [name, name in other ? other[name] : arrival]));

// Each button by its place on the page, so that two swapped names are noticed.
const HOMEPAGE_BUTTONS = {
  nav: '.nav a[data-cta="nav"]', discord_hero: '.stage > a[data-cta="discord_hero"]', hero: '.stage__actions a[data-cta="hero"]',
  statement: '.statement a[data-cta="statement"]', close: '.close a[data-cta="close"]', sticky: '.stickybar a[data-cta="sticky"]',
};

// "controls" counts what else can be pressed or filled in on a page: links by where they lead, then "buttons" (also the
// questions that open and the dots under the cards) and "fields".
const HOMEPAGE_CONTROLS = { 'this page': 9, '/form': 6, 'mail': 2, '/privacy-policy/': 1, '/terms-of-service/': 1, 'buttons': 10 };

// ── What a page asks others for while it opens ──────────────────────────────────────────────────────────────────

const FONTS = 'fonts.googleapis.com/css2', META = 'connect.facebook.net/en_US/fbevents.js', TYPEFORM = 'embed.typeform.com/next/embed.js';
const VIDEO = 'fast.vidalytics.com/embeds/GEdWcqBF/Q_oHPhpvxpWzBtUf/loader.min.js';
const PARTNER_VIDEO = 'fast.vidalytics.com/embeds/GEdWcqBF/XJX0bHAb8SO8UBf1/loader.min.js';
export const META_PICTURE = 'www.facebook.com/tr'; // reports a visit when scripts are off
const TYPEFORM_STYLE = kind => `embed.typeform.com/next/css/${kind}.css`;

// ── What Meta is told: "pixel" when the page opens, "click" when a button is pressed, LEAD when the form is sent ──

const PAGE_VIEW = [['init', PIXEL], ['track', 'PageView']];
const NO_CLICK_READING = ['set', 'autoConfig', false, PIXEL]; // keeps the lead's first name on a button from Meta
const FORM_READY = ['trackCustom', 'FormReady', { reason: 'ok', cta_source: BUTTON, event_id: EVENT_ID }];
const CLICK = (name, more = {}) => {
  const { utm_source, utm_campaign, campaign_id, adset_id, ad_id } = AD_1.tags;
  return ['trackCustom', 'ClickButton', { cta_source: BUTTON, content_name: name, utm_source, utm_campaign, campaign_id, adset_id, ad_id, ...more }];
};

// Meta matches this one with the report of the server by the number of the visit.
export const LEAD = visit => ['track', 'Lead', { content_name: 'SPRK Application', content_category: BUTTON }, { eventID: visit }];

// Which form or checkout stands in a page's file, and how often.
const named = (address, times) => ({ [address.replace(/^https:\/\/(www\.)?/, '')]: times });
const formNamed = times => ({ [`form.typeform.com/to/${FORM}`]: times });

// ── The 21 pages ────────────────────────────────────────────────────────────────────────────────────────────────

const checkoutPage = (address, checkout) => {
  const pay = sale(checkout, address.slice(1));
  return {
    file: `${address.slice(1)}/index.html`,
    buttons: HOMEPAGE_BUTTONS,
    arrives: {
      ...firstAd(pay({ ...AD_1.tags, ...CLICKED(AD_CLICK), ...FBP })),
      'ad link, utm_medium=placement': pay({ ...AD_2.tags, ...CLICKED(AD_CLICK), ...FBP }),
      'ad link with an extra placement': pay({ ...AD_1.tags, ...CLICKED(AD_CLICK), ...FBP, placement: 'Instagram_Reels' }),
      'bio link': pay({ ...BIO, ...CLICKED(BIO_CLICK), ...FBP }),
      'no tags': pay({ ...FBP }),
      // These two know the ad only as long as the tab is open. What stays are Meta's own two cookies.
      'ad link, back 5 days later without it': pay({ ...CLICKED_EARLIER(AD_CLICK), ...FBP }),
      'ad link, nothing can be stored': pay({ ...AD_1.tags, ...CLICKED(AD_CLICK) }),
      'ad link, scripts off': bare(checkout),
    },
    asks: [FONTS, VIDEO, META],
    pixel: PAGE_VIEW,
    click: [CLICK(`SPRK ${address.slice(1)}`, { funnel: address.slice(1), placement: 'Instagram_Reels' })],
    clickVisit: 'ad link with an extra placement',
    panel: {},
    shared: true,
    controls: { 'this page': 9, [checkout.replace('https://', '')]: 6, 'mail': 2, '/privacy-policy/': 1, '/terms-of-service/': 1, 'buttons': 10 },
    names: address === '/Funnel1' ? named(FIRST_MONTH_1, 8) : { ...named(FIRST_MONTH_37, 7), ...named(FIRST_MONTH_1, 1) },
  };
};

// The eight partner pages are one page with another partner's code in the checkout link.
const partnerPage = (number, code, footer) => ({
  file: `ID${number}/index.html`,
  buttons: {
    top: '.header a.btn-primary', video: '.media-section a.btn-primary', why: '.features-section a.btn-primary',
    vip: '.vip-section a.btn-primary', price: '.pricing-section a.btn-primary',
  },
  newTabs: true,
  arrives: always({ to: PARTNER_CHECKOUT, fields: { affiliate: { fingerprint: code } } }),
  asks: [FONTS, PARTNER_VIDEO],
  pixel: [],
  controls: { [PARTNER_CHECKOUT.replace('https://', '')]: 5, 'buttons': 11, ...footer },
  names: named(PARTNER_CHECKOUT, 5),
});
const FOOTER = { '/privacy-policy/': 1, '/terms-of-service/': 1, 'mail': 1 };
const DEAD_FOOTER = { 'this page': 3 }; // policy, terms and contact lead nowhere on these three (href="#")

const TYPED = { first: 'Test', last: 'Visitor', email: 'test@example.com', phone: '+1 (202) 555-0100', text: 'Only a check, nobody applied.' };
const HOW = 'HOW DID YOU HEAR ABOUT SPRK NETWORK';
const waitlist = how => ({
  to: WAITLIST,
  fields: {
    'FIRST NAME': TYPED.first, 'LAST NAME': TYPED.last, 'EMAIL': TYPED.email, 'PHONE NUMBER': TYPED.phone,
    [HOW]: how, 'WHY DO YOU WANT TO LEARN MORE?': TYPED.text,
  },
});

export const PAGES = {
  '/': {
    file: 'index.html',
    buttons: HOMEPAGE_BUTTONS,
    arrives: {
      ...firstAd(inPage({ ...AD_1.tags, ...CLICKED(AD_CLICK), ...FBP })),
      'ad link, utm_medium=placement': inPage({ ...AD_2.tags, ...CLICKED(AD_CLICK), ...FBP }),
      'bio link': inPage({ ...BIO, ...CLICKED(BIO_CLICK), ...FBP }),
      'no tags': inPage({ ...UNTAGGED('website', 'apply'), ...FBP }),
      'ad link, back 5 days later without it': inPage({ ...AD_1.tags, ...CLICKED_EARLIER(AD_CLICK), ...FBP }),
      'ad link, nothing can be stored': inPage({ ...AD_1.tags, ...CLICKED(AD_CLICK) }),
      'ad link, Typeform blocked': ownPageFull({ ...AD_1.tags, ...CLICKED(AD_CLICK), ...FBP }),
      'ad link, scripts off': ownPage(UNTAGGED('unknown', 'untagged', 'form_no_script')),
    },
    asks: [FONTS, VIDEO, META],
    pixel: PAGE_VIEW,
    panel: { lead_id: null }, // is added on /form
    click: [CLICK('SPRK Get Started'), ...PAGE_VIEW, FORM_READY],
    shared: true, // has a preview when somebody sends the link in a chat
    controls: HOMEPAGE_CONTROLS,
  },

  // A trial copy of the homepage for headlines, without Meta's script. It has no memory of its own either.
  '/test': {
    file: 'test/index.html',
    buttons: HOMEPAGE_BUTTONS,
    arrives: {
      ...firstAd(inPage({ ...AD_1.tags, ...CLICKED(AD_CLICK), ...FBP_BY_LUCK })),
      'ad link, utm_medium=placement': inPage({ ...AD_2.tags, ...CLICKED(AD_CLICK), ...FBP_BY_LUCK }),
      'bio link': inPage({ ...BIO, ...CLICKED(BIO_CLICK), ...FBP_BY_LUCK }),
      'no tags': inPage({ ...UNTAGGED('website', 'apply'), ...FBP_BY_LUCK }),
      'ad link, back 5 days later without it': inPage({ ...UNTAGGED('website', 'apply'), ...FBP_BY_LUCK }),
      'ad link, nothing can be stored': inPage({ ...AD_1.tags, ...CLICKED(AD_CLICK) }),
      'ad link, Typeform blocked': ownPageFull({ ...AD_1.tags, ...CLICKED(AD_CLICK), ...FBP }),
      'ad link, scripts off': ownPage(UNTAGGED('unknown', 'untagged', 'form_no_script')),
    },
    asks: [FONTS, VIDEO],
    pixel: [],
    panel: { lead_id: null, fbp: null }, // both are added on /form
    shared: true,
    controls: HOMEPAGE_CONTROLS,
  },

  '/slp': {
    file: 'slp/index.html',
    buttons: { slp_hero: '#vsl-actions a[data-cta="slp_hero"]', slp_sticky: '.stickybar a[data-cta="slp_sticky"]' },
    arrives: {
      ...firstAd(popup({ ...AD_1.tags, ...CLICKED(AD_CLICK), ...FBP })),
      'ad link, utm_medium=placement': popup({ ...AD_2.tags, ...CLICKED(AD_CLICK), ...FBP }),
      'bio link': popup({ ...BIO, ...CLICKED(BIO_CLICK), ...FBP }),
      'no tags': popup({ ...UNTAGGED('direct', 'untagged'), ...FBP }),
      'ad link, back 5 days later without it': popup({ ...AD_1.tags, ...CLICKED_EARLIER(AD_CLICK), ...FBP }),
      'ad link, nothing can be stored': popup({ ...AD_1.tags, ...CLICKED(AD_CLICK) }),
      'ad link, Typeform blocked': ownPageFull({ ...AD_1.tags, ...CLICKED(AD_CLICK), ...FBP }),
      'ad link, scripts off': ownPage(UNTAGGED('unknown', 'untagged', 'slp_no_script')),
    },
    asks: [FONTS, VIDEO, META, TYPEFORM, TYPEFORM_STYLE('popup')],
    pixel: PAGE_VIEW,
    click: [CLICK('SPRK Get Started'), FORM_READY],
    panel: {},
    controls: { 'this page': 2, [`form.typeform.com/to/${FORM}`]: 2, '/privacy-policy/': 1, '/terms-of-service/': 1, 'mail': 1 },
    names: formNamed(3),
  },

  // The page the homepage's buttons lead to. Opened straight away, it has no button: the form is there by itself, and
  // when it can't load, two links lead to the form's own page.
  '/form': {
    file: 'form/index.html',
    buttons: { form_page: null },
    fallback: { 'Open the application': '#failed-link', 'Open it in a new tab': '#fallback-link' },
    arrives: {
      ...firstAd(inPage({ ...AD_1.tags, ...CLICKED(AD_CLICK), ...FBP })),
      'ad link, utm_medium=placement': inPage({ ...AD_2.tags, ...CLICKED(AD_CLICK), ...FBP }),
      'bio link': inPage({ ...BIO, ...CLICKED(BIO_CLICK), ...FBP }),
      'no tags': inPage({ ...UNTAGGED('website', 'apply'), ...FBP }),
      'ad link, back 5 days later without it': inPage({ ...AD_1.tags, ...CLICKED_EARLIER(AD_CLICK), ...FBP }),
      'ad link, nothing can be stored': inPage({ ...AD_1.tags, ...CLICKED(AD_CLICK) }),
      'ad link, Typeform blocked': ownPageFull({ ...AD_1.tags, ...CLICKED(AD_CLICK), ...FBP }),
      'ad link, scripts off': ownPage(UNTAGGED('unknown', 'untagged', 'form_no_script')),
    },
    asks: [FONTS, META, TYPEFORM, TYPEFORM_STYLE('widget')],
    pixel: [...PAGE_VIEW, FORM_READY],
    waits: true, // for Meta's cookie, a second at most
    panel: { cta_source: 'form_page' },
    controls: { '/': 1, 'this page': 2, [`form.typeform.com/to/${FORM}`]: 2 },
    names: formNamed(4),
  },

  '/Funnel1': checkoutPage('/Funnel1', FIRST_MONTH_1),
  '/Funnel2': checkoutPage('/Funnel2', FIRST_MONTH_37),

  // Sent by the team as /special-<name>. The name is taken out of the address before Meta's script sees it.
  '/special': {
    file: 'special/index.html',
    named: { addresses: ['/special-Testname', '/Special-Testname', '/one-dollar-offer-Testname', '/special?n=Testname'], shownIn: '#dq-greeting' },
    buttons: { hero: '#dq-actions a', sticky: '.stickybar a' },
    arrives: always(bare(ONE_TIME_PROMO)),
    asks: [FONTS, VIDEO, META],
    pixel: [NO_CLICK_READING, ...PAGE_VIEW],
    click: [],
    controls: { 'this page': 1, [ONE_TIME_PROMO.replace('https://', '')]: 2, '/privacy-policy/': 1, '/terms-of-service/': 1 },
    names: named(ONE_TIME_PROMO, 2),
  },

  '/ID1': partnerPage(1, '520a34a2ada7', FOOTER),
  '/ID2': partnerPage(2, 'eeb307a35e1a', FOOTER),
  '/ID3': partnerPage(3, 'c4f1e9d363cd', FOOTER),
  '/ID4': partnerPage(4, '4f1af05e579a', FOOTER),
  '/ID5': partnerPage(5, 'fbf214401858', FOOTER),
  '/ID6': partnerPage(6, '2b2cd8fb62cd', DEAD_FOOTER),
  '/ID7': partnerPage(7, 'fd5e4165f954', DEAD_FOOTER),
  '/ID8': partnerPage(8, 'c05a01e6e962', DEAD_FOOTER),

  // A form of its own, one question after the other. One visit answers "Other", which asks for a few words more.
  '/Waitlist': {
    file: 'Waitlist/index.html',
    buttons: { send: null },
    typed: TYPED,
    arrives: always(waitlist('TikTok'), { 'no tags': waitlist(`Other: ${TYPED.text}`), 'ad link, scripts off': null }),
    asks: [FONTS],
    pixel: [],
    controls: { 'buttons': 16, 'fields': 6 },
    names: named(WAITLIST, 1),
  },

  // A form of its own, with two consents for text messages and one for the newsletter. The visit ticks the first and the
  // last.
  '/lander556791': {
    file: 'lander556791/index.html',
    buttons: { send: null },
    typed: TYPED,
    arrives: always({
      to: FORM_MAIL,
      fields: {
        access_key: { fingerprint: '356991207b3a' }, subject: 'New SPRK Network Application', from_name: 'SPRK Network Lander',
        firstName: TYPED.first, lastName: TYPED.last, email: TYPED.email, phone: TYPED.phone, message: TYPED.text,
        consentT: 'Yes', consentP: 'No', newsletter: 'Yes',
      },
    }, { 'ad link, scripts off': null }),
    asks: [FONTS],
    pixel: [],
    controls: { '/terms-of-service/': 5, '/privacy-policy/': 5, 'mail': 6, 'sprknetwork.app/': 1, 'buttons': 4, 'fields': 12 },
    names: named(FORM_MAIL, 1),
  },

  // Sent by the team as /welcome-<name> once a call is booked. No button to a form or a checkout.
  '/welcome': {
    file: 'welcome/index.html',
    named: { addresses: ['/welcome-Testname', '/welcome?n=Testname'], shownIn: '#welcome-greeting' },
    buttons: {},
    arrives: always(null),
    asks: [FONTS, META],
    pixel: [NO_CLICK_READING, ...PAGE_VIEW, ['trackCustom', 'PreCallView']],
    controls: { 'calendar.google.com/calendar/render': 1, 'this page': 1, 'buttons': 8, 'fields': 1 },
  },

  // Slides, a policy, terms: no button to a form or a checkout.
  '/sprkpillar': {
    file: 'sprkpillar/index.html', buttons: {}, arrives: always(null), asks: [FONTS], pixel: [],
    controls: { 'buttons': 3 },
  },
  '/privacy-policy': {
    file: 'privacy-policy/index.html', buttons: {}, arrives: always(null), asks: [FONTS], pixel: [],
    controls: { '/': 1, 'back': 1, 'mail': 2, '/privacy-policy/': 1, '/terms-of-service/': 1 },
  },
  '/terms-of-service': {
    file: 'terms-of-service/index.html', buttons: {}, arrives: always(null), asks: [FONTS], pixel: [],
    controls: { '/': 1, 'back': 1, 'mail': 3, '/privacy-policy/': 1, '/terms-of-service/': 1 },
  },
};

// A hole in this table would look like a green page. So the checks don't even start with one.
const LEADS_ON = /^\/form$|typeform\.com|\/checkout\/|agency-checkout/;
for (const [page, row] of Object.entries(PAGES)) {
  const hole = words => { throw new Error(`table.mjs, ${page}: ${words}`); };
  for (const [name, visit] of Object.entries(VISITS)) if (!(name in row.arrives) && (!visit.only || visit.only.includes(page))) hole(`it doesn't say what arrives for "${name}"`);
  for (const name of Object.keys(row.arrives)) if (!(name in VISITS)) hole(`there is no visit "${name}"`);
  const presses = row.typed ? 0 : Object.keys(row.fallback || row.buttons).length;
  const links = Object.entries(row.controls).filter(([to]) => LEADS_ON.test(to)).reduce((sum, [, times]) => sum + times, 0);
  if (links !== presses) hole(`${links} links lead to the application or a checkout, but it names ${presses} to press`);
  if (presses && Object.values(row.arrives).includes(null)) hole('it has buttons, but for one kind of visit nothing arrives');
  if (presses && row.pixel.length && !row.fallback && !row.click) hole('it doesn\'t say what Meta is told of a press (click)');
}

export const addressOf = file => (file === 'index.html' ? '/' : '/' + file.replace(/\/index\.html$/, ''));
