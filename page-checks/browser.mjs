// Chrome with the network taken away.
//
// The pages open at their real address, but every request is caught here before it leaves the browser: our own files
// come from this folder, the few outside scripts the pages need are answered by the stand-ins below, and everything
// else is refused. On top of that Chrome can't look up any address, and writes its own network log, which is read at
// the end. Chrome is driven over a pipe, which needs no port. (Only --prove opens one, for a page of this computer.)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

export const HOME = 'https://www.sprknetwork.com';
const SCREENS = {
  phone: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
  computer: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
};

export const sleep = ms => new Promise(done => setTimeout(done, ms));

// Waits for something, but not for ever, and leaves no clock running behind it. With words it fails when the time is up.
export async function within(ms, promise, words) {
  let clock;
  const late = new Promise((done, fail) => { clock = setTimeout(() => (words ? fail(new Error(words)) : done()), ms); });
  try { return await Promise.race([promise, late]); } finally { clearTimeout(clock); }
}

// Looks again and again until there is something to see, and gives back the last look when the time is up. It looks at
// least five times: on a busy computer a single look can take longer than the whole time.
export async function until(look, ms = 10000) {
  const end = Date.now() + ms;
  for (let looks = 1; ; looks++) {
    const seen = await look();
    if (seen || (Date.now() > end && looks >= 5)) return seen;
    await sleep(25);
  }
}

// ── The stand-ins ───────────────────────────────────────────────────────────────────────────────────────────────

// Meta's script. Like the real one it takes over the calls that queued up, keeps an id for this browser in _fbp and
// the last click in _fbc. It only notes the calls, and the address of the page, which the real one sends along.
const PIXEL = keepsCookies => `(function () {
  var note = function (call) { window.__note(JSON.stringify({ pixel: [].slice.call(call) })); };
  window.__note(JSON.stringify({ sees: location.href }));
  if (${keepsCookies}) {
    var keep = function (name, value) {
      document.cookie = name + '=' + value + ';path=/;domain=.sprknetwork.com;max-age=7776000;SameSite=Lax;Secure';
    };
    var click = new URLSearchParams(location.search).get('fbclid');
    if (!/(^|; )_fbp=/.test(document.cookie)) keep('_fbp', 'fb.1.' + Date.now() + '.' + Math.floor(1e9 + Math.random() * 1e9));
    if (click && document.cookie.indexOf(click) === -1) keep('_fbc', 'fb.1.' + Date.now() + '.' + click);
  }
  window.fbq.callMethod = function () { note(arguments); };
  window.fbq.queue.splice(0).forEach(note);
})();`;

// Typeform's script. Notes which form a visitor sees, with which options, and the fields it was handed. Like the real one
// it reads the fields once, when the form is made, puts the form into the box it is given, throws when there is no such
// box, shows a popup only when it is opened, and then says "ready".
const FORM_SCRIPT = ready => `window.tf = (function () {
  function make(how) {
    return function (id, options) {
      var words = Object.keys(options).sort().map(function (key) { return typeof options[key] === 'boolean' ? key + '=' + options[key] : key; });
      var made = JSON.stringify({ form: { id: id, how: how, fields: options.hidden || {}, options: words.join(', ') } }), shown = false;
      function show() {
        if (shown) return;
        shown = true;
        window.__formOptions = options;
        window.__note(made);
        if (${ready}) setTimeout(function () { if (options.onReady) options.onReady(); }, 20);
      }
      if (how === 'in the page') {
        if (!options.container) throw new Error('no box for the form');
        options.container.innerHTML = '<div id="stand-in-form" style="height:100%"></div>';
        show();
      }
      return {
        open: show, focus: function () {}, refresh: function () {}, unmount: function () {},
        close: function () { if (options.onClose) options.onClose(); }
      };
    };
  }
  return { createWidget: make('in the page'), createPopup: make('popup') };
})();`;

const ANYONE = [{ name: 'access-control-allow-origin', value: '*' }];

// What an outside address answers, or null: refused, the way an ad blocker refuses it.
function answer(url, isPage, options) {
  const at = url.hostname + url.pathname;
  if (isPage) return { type: 'text/html', body: `<!doctype html><title>stand-in for ${url.hostname}</title>` };
  if (at === 'connect.facebook.net/en_US/fbevents.js') {
    return options.pixel === 'refused' ? null
      : { type: 'text/javascript', body: PIXEL(options.pixel !== 'no cookies'), after: options.pixelAfter };
  }
  if (at === 'embed.typeform.com/next/embed.js') {
    if (options.typeform === 'refused') return null;
    if (options.typeform === 'hangs') return { never: true };
    return { type: 'text/javascript', body: FORM_SCRIPT(options.typeform !== 'never ready') };
  }
  if (/^(fonts\.googleapis\.com|embed\.typeform\.com)$/.test(url.hostname)) return { type: 'text/css', body: '' };
  if (options.sending === 'refused') return null;
  if (at === 'api.web3forms.com/submit') return { type: 'application/json', body: `{"success":${options.sending !== 'says no'}}`, headers: ANYONE };
  if (url.hostname === 'script.google.com') return { type: 'text/plain', body: 'ok' };
  return null;
}

// ── What makes a visit special ──────────────────────────────────────────────────────────────────────────────────

const NO_STORAGE = `(function () {
  var refuse = { configurable: true, get: function () { throw new DOMException('Access is denied', 'SecurityError'); } };
  Object.defineProperty(window, 'localStorage', refuse);
  Object.defineProperty(window, 'sessionStorage', refuse);
  Object.defineProperty(Document.prototype, 'cookie', { configurable: true, get: function () { return ''; }, set: function () {} });
})();`;
const NO_LOCAL_STORAGE = `Object.defineProperty(window, 'localStorage', { get: function () { throw new DOMException('Access is denied', 'SecurityError'); } });`;
const LATER = days => `(function () { var now = Date.now; Date.now = function () { return now.call(Date) + ${days} * 86400000; }; })();`;

export const PHONES = {
  instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/23B85 Instagram 410.0.0.29.70 (iPhone17,1; iOS 19_1)',
  facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/23B85 [FBAN/FBIOS;FBAV/540.0.0.30.76]',
};

// ── One tab ─────────────────────────────────────────────────────────────────────────────────────────────────────

class Tab {
  constructor(browser, sessionId, target, jar, options) {
    Object.assign(this, { browser, jar, options, id: target.targetId });
    this.send = (method, params) => browser.send(method, params, sessionId);
    this.opened = [];       // our own pages it opened, one after the other
    this.left = [];         // pages elsewhere it was sent to: the form's own page, a checkout
    this.forms = [];        // what the form script was handed
    this.pixel = [];        // what Meta's script was told
    this.sees = [];         // the addresses of ours that Meta's script could read
    this.sent = [];         // what a page sent somewhere by itself, with its content
    this.asked = new Set(); // every other address the page asked for something
    this.missing = [];      // files of ours that aren't there
    this.errors = [];       // script errors
    this.loads = 0;
    this.ready = 0;
    this.start = { ready: 0, pixel: 0 };
  }

  async prepare() {
    const { options } = this;
    const scripts = [
      ...(options.storage === 'refused' ? [NO_STORAGE] : []),
      ...(options.storage === 'tab only' ? [NO_LOCAL_STORAGE] : []),
      ...(options.days ? [LATER(options.days)] : []),
      ...(options.inject || []),
    ];
    const set = Promise.all([
      this.send('Page.enable'), this.send('Runtime.enable'), this.send('Network.enable'),
      this.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }),
      this.send('Runtime.addBinding', { name: '__note' }),
      this.send('Emulation.setDeviceMetricsOverride', SCREENS[options.screen || 'phone']),
      this.send('Emulation.setFocusEmulationEnabled', { enabled: true }),
      this.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: options.motion ? 'no-preference' : 'reduce' }] }),
      ...scripts.map(source => this.send('Page.addScriptToEvaluateOnNewDocument', { source })),
      ...(options.phone ? [this.send('Emulation.setUserAgentOverride', { userAgent: PHONES[options.phone] })] : []),
      ...(options.scripts === 'off' ? [this.send('Emulation.setScriptExecutionDisabled', { value: true })] : []),
    ]);
    // Asked in this order, but not waited for in between: a tab that a page opened answers some of it only once it runs.
    await Promise.all([set, this.send('Runtime.runIfWaitingForDebugger')]);
  }

  on(method, params) {
    if (method === 'Fetch.requestPaused') this.request(params).catch(() => {}); // the tab was closed meanwhile
    if (method === 'Page.loadEventFired') this.loads += 1;
    if (method === 'Page.domContentEventFired') { this.ready += 1; this.readyAt = Date.now(); }
    if (method === 'Runtime.bindingCalled') {
      const note = JSON.parse(params.payload);
      if (note.pixel) this.pixel.push(note.pixel);
      if (note.sees) this.sees.push(note.sees);
      if (note.form) this.forms.push({ ...note.form, after: Date.now() - this.readyAt }); // ms after the page was there
    }
    if (method === 'Runtime.exceptionThrown') {
      const e = params.exceptionDetails;
      this.errors.push(((e.exception && e.exception.description) || e.text).split('\n')[0]);
    }
  }

  async request({ requestId, request, resourceType, frameId }) {
    const url = new URL(request.url);
    const isPage = resourceType === 'Document' && frameId === this.id;
    const reply = (status, type, body, headers = []) => this.send('Fetch.fulfillRequest', {
      requestId, responseCode: status, body: Buffer.from(body).toString('base64'),
      responseHeaders: [{ name: 'content-type', value: type }, { name: 'cache-control', value: 'no-store' }, ...headers],
    });

    if (isPage) this.start = { ready: this.ready, pixel: this.pixel.length };
    if (url.origin === HOME) {
      if (isPage) this.opened.push(url.href);
      const file = this.jar.site.serve(url.pathname);
      if (file) return reply(200, file.type, file.body);
      if (url.pathname !== '/favicon.ico') this.missing.push(url.pathname); // Chrome asks for this one by itself
      return reply(404, 'text/plain', 'not found');
    }

    const what = answer(url, isPage, this.options);
    this.browser.note(url.hostname, what ? (what.never ? 'left waiting' : 'answered here') : 'refused');
    if (isPage) this.left.push(url.href);
    else this.asked.add(url.hostname + url.pathname);
    await this.inTurn(url);
    if (request.method !== 'GET') this.sent.push({ to: url.href, body: request.postData || '', type: request.headers['Content-Type'] || request.headers['content-type'] || '' });
    if (!what) return this.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' });
    if (what.never) return undefined;
    if (what.after) await sleep(what.after);
    return reply(200, what.type, what.body, what.headers);
  }

  // The order on the live site: the page's own scripts run first, then Meta's script comes and writes its cookies.
  // Fixed here, or a check would be green or red by luck.
  async inTurn(url) {
    const { ready, pixel } = this.start;
    if (url.hostname === 'connect.facebook.net') await until(() => this.ready > ready, 5000);
    if (url.pathname === '/next/embed.js' && this.options.typeform === 'refused') await until(() => this.pixel.length > pixel, 1000);
  }

  // Opens an address of ours and waits until it is there with everything it loads. With a script that is made to
  // come late, it only waits for the page itself.
  async go(address, from) {
    const { options } = this;
    const late = options.pixelAfter || options.typeform === 'hangs';
    const count = () => (late ? this.ready : this.loads);
    const before = count();
    this.forms = [];
    this.left = [];
    const { errorText } = await this.send('Page.navigate', { url: HOME + address, ...(from ? { referrer: from, referrerPolicy: 'unsafeUrl' } : {}) });
    if (errorText) throw new Error(`${address} did not open: ${errorText}`);
    if (!await until(() => count() > before, 20000)) throw new Error(`${address} did not finish loading`);
  }

  async ask(expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (exceptionDetails) throw new Error(((exceptionDetails.exception || {}).description || exceptionDetails.text).split('\n')[0]);
    return result.value;
  }

  // Presses the way a visitor does: brings the button into view, waits until it stands still, looks whether something
  // lies on top of it, and clicks that spot with the mouse.
  async press(selector) {
    let last = null;
    const spot = await until(async () => {
      const now = await this.ask(`(function () {
        var el = document.querySelector(${JSON.stringify(selector)});
        function look() {
          var box = [].filter.call(el.getClientRects(), function (r) { return r.width > 1 && r.height > 1; })[0];
          if (!box) return null;
          var x = Math.round(box.left + box.width / 2), y = Math.round(box.top + box.height / 2);
          var top = document.elementFromPoint(x, y);
          var shown = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
          return { x: x, y: y, free: shown && !!top && el.contains(top), top: !shown ? 'nothing, but it is invisible' : top ? top.outerHTML.slice(0, 90) : 'nothing' };
        }
        var now = el && look();
        // Out of sight, or under the bar at the top of the page: a visitor scrolls. Some parts only fade in then.
        if (now && !now.free) { el.scrollIntoView({ block: 'center', behavior: 'instant' }); now = look(); }
        return now;
      })()`).catch(() => null); // between two pages there is nothing to ask
      const still = now && last && now.x === last.x && now.y === last.y && now.free;
      last = now;
      return still ? now : null;
    }, 4000);
    if (!spot) throw new Error(!last ? 'is not on the page, or not visible' : last.free ? 'never stands still' : `can't be pressed, this lies on top: ${last.top}`);
    const mouse = { x: spot.x, y: spot.y, button: 'left', clickCount: 1 };
    await this.send('Input.dispatchMouseEvent', { ...mouse, type: 'mousePressed', buttons: 1 });
    // The page may be on its way elsewhere before Chrome confirms this one.
    await within(3000, this.send('Input.dispatchMouseEvent', { ...mouse, type: 'mouseReleased' }).catch(() => {}));
  }

  // The bar at the bottom comes up once the first button is scrolled away.
  async showSticky() {
    for (let y = 300; ; y += 300) {
      const end = await this.ask(`(function () { scrollTo({ top: ${y}, behavior: 'instant' }); return scrollY + innerHeight >= document.documentElement.scrollHeight - 1; })()`);
      if (await until(() => this.ask(`!!document.querySelector('.stickybar[data-state="shown"]')`), 120)) return;
      if (end) throw new Error('never came up while scrolling down');
    }
  }

  async type(selector, text) {
    await this.press(selector);
    await this.send('Input.insertText', { text });
  }

  // The same cookie Meta's script would hold, set from outside for one visit.
  setClickCookie(value) {
    return this.send('Network.setCookie', { name: '_fbc', value, url: HOME + '/', domain: '.sprknetwork.com', path: '/' });
  }

  async close() {
    await this.browser.send('Target.closeTarget', { targetId: this.id });
  }
}

// ── The browser ─────────────────────────────────────────────────────────────────────────────────────────────────

const FLAGS = [
  '--headless', '--remote-debugging-pipe',
  '--disable-background-networking', '--disable-component-update', '--disable-domain-reliability', '--disable-sync', '--no-pings',
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-gpu', '--mute-audio',
  '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
];

// No address can be looked up, whatever slips past the catching above.
const NO_ADDRESSES = 'MAP * ~NOTFOUND';

export function findChrome() {
  const usual = [
    ...['/Applications', path.join(os.homedir(), 'Applications')].flatMap(folder => [`${folder}/Google Chrome.app`, `${folder}/Chromium.app`]),
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ];
  const given = process.env.CHROME_PATH;
  // On a Mac an app is a folder, and the program lies in it.
  const program = file => (/\.app\/?$/.test(file) ? path.join(file, 'Contents/MacOS', path.basename(file, '.app')) : file);
  return (given ? [given] : usual).map(program).find(file => fs.existsSync(file)) || null;
}

// What Chrome itself wrote down about the network. A log that can't be understood says nothing, and never "nothing left".
const CONNECTED = ['TCP_CONNECT', 'TCP_CONNECT_ATTEMPT', 'SSL_CONNECT', 'QUIC_SESSION'];
const SENT = ['SOCKET_BYTES_SENT', 'UDP_BYTES_SENT', 'SSL_SOCKET_BYTES_SENT'];
function readNetworkLog(file) {
  try {
    const { constants: { logEventTypes: numbers }, events } = JSON.parse(fs.readFileSync(file, 'utf8'));
    const unknown = [...CONNECTED, ...SENT].filter(name => !(name in numbers));
    if (unknown.length) return { unreadable: `this Chrome doesn't know ${unknown.join(', ')}` };
    if (!events.length) return { unreadable: 'it is empty' };
    const count = names => events.filter(event => names.some(name => numbers[name] === event.type)).length;
    return { connections: count(CONNECTED), sent: count(SENT) };
  } catch (error) {
    return { unreadable: error.message };
  }
}

export async function startBrowser(chrome, addresses = NO_ADDRESSES) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'page-checks-'));
  const networkLog = path.join(folder, 'network.json');
  const child = spawn(chrome, [...FLAGS, `--host-resolver-rules=${addresses}`, `--log-net-log=${networkLog}`, `--user-data-dir=${path.join(folder, 'profile')}`, 'about:blank'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  let stopped = ''; // why Chrome is no longer there
  const gone = new Promise(done => {
    child.once('error', error => { stopped = `Chrome can't be started: ${error.message}`; done(); });
    child.once('exit', () => { stopped = stopped || 'Chrome stopped'; done(); });
  });
  const cleanUp = () => { child.kill('SIGKILL'); fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }); };
  const [, , , toChrome, fromChrome] = child.stdio;
  toChrome.on('error', () => {});

  const jars = new Map();
  const tabs = new Map();
  const answers = new Map();
  const outside = new Map(); // host → { how it was handled: how often }
  let next = 1;

  // Nobody waits for an answer that can't come any more.
  gone.then(() => {
    for (const { fail } of [...answers.values(), ...[...jars.values()].flatMap(jar => jar.asked)]) fail(new Error(stopped));
    answers.clear();
  });

  const browser = {
    outside,
    get stopped() { return stopped; },
    note(host, how) {
      const row = outside.get(host) || {};
      row[how] = (row[how] || 0) + 1;
      outside.set(host, row);
    },
    send(method, params = {}, sessionId) {
      return new Promise((done, fail) => {
        if (stopped) return fail(new Error(stopped));
        const id = next++;
        answers.set(id, { done, fail, method });
        toChrome.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
      });
    },

    // One visitor's browser. Its tabs share cookies and memory like real tabs do; another jar knows nothing of them.
    async jar(site) {
      const { browserContextId } = await browser.send('Target.createBrowserContext');
      const jar = {
        site, asked: [],
        popups: [], // tabs a page opened by itself
        async tab(options = {}) {
          const made = new Promise((done, fail) => jar.asked.push({ options, done, fail }));
          const [, tab] = await Promise.all([browser.send('Target.createTarget', { url: 'about:blank', browserContextId }), made]);
          return tab;
        },
        async close() {
          jars.delete(browserContextId);
          await browser.send('Target.disposeBrowserContext', { browserContextId });
        },
      };
      jars.set(browserContextId, jar);
      return jar;
    },

    // Closes Chrome and reads what Chrome itself wrote down about the network.
    async close() {
      const why = stopped;
      browser.send('Browser.close').catch(() => {});
      await within(15000, gone);
      const witness = why ? { unreadable: why } : readNetworkLog(networkLog);
      cleanUp();
      return witness;
    },
  };

  // Every new tab, also one that a page opens, starts paused until its requests are caught.
  async function attached({ sessionId, targetInfo }) {
    const jar = jars.get(targetInfo.browserContextId);
    if (targetInfo.type !== 'page' || !jar) {
      if (targetInfo.type !== 'page') browser.note(`(${targetInfo.type}) ${targetInfo.url.slice(0, 80)}`, 'started');
      await browser.send('Runtime.runIfWaitingForDebugger', {}, sessionId).catch(() => {});
      return;
    }
    const asked = jar.asked.shift();
    const tab = new Tab(browser, sessionId, targetInfo, jar, asked ? asked.options : (jar.options || {}));
    tabs.set(sessionId, tab);
    if (asked) jar.options = asked.options;
    else jar.popups.push(tab);
    try {
      await tab.prepare();
      // The empty page has to be there first, or its "finished" could be taken for that of the page opened next.
      if (asked) await until(() => tab.ask(`document.readyState === 'complete'`), 5000);
      if (asked) asked.done(tab);
    } catch (error) {
      if (asked) asked.fail(error); // a tab that a page opened may be closed again by now
    }
  }

  let kept = Buffer.alloc(0);
  fromChrome.on('data', data => {
    kept = Buffer.concat([kept, data]);
    for (let end; (end = kept.indexOf(0)) !== -1; kept = kept.subarray(end + 1)) {
      const message = JSON.parse(kept.subarray(0, end).toString());
      if (message.id) {
        const waiting = answers.get(message.id);
        answers.delete(message.id);
        if (message.error) waiting.fail(new Error(`${waiting.method}: ${message.error.message}`));
        else waiting.done(message.result);
      } else if (message.method === 'Target.attachedToTarget') attached(message.params).catch(() => {});
      else if (message.method === 'Target.detachedFromTarget') tabs.delete(message.params.sessionId);
      else if (tabs.has(message.sessionId)) tabs.get(message.sessionId).on(message.method, message.params);
    }
  });

  try {
    await within(30000, browser.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }), 'Chrome does not answer');
  } catch (error) {
    cleanUp();
    throw error;
  }
  return browser;
}

// Would the log notice if something did leave? A page of this very computer is opened once, without the catching.
export async function whatTheLogNotices(chrome) {
  const server = http.createServer((_, reply) => reply.end('here'));
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  try {
    const asked = new Promise(done => server.once('request', done));
    const browser = await startBrowser(chrome, `${NO_ADDRESSES} , EXCLUDE 127.0.0.1`);
    await browser.send('Target.createTarget', { url: `http://127.0.0.1:${server.address().port}/` });
    await within(10000, asked);
    return await browser.close();
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
