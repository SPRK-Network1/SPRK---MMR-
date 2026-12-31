// Opens every page of the site offline, presses every button that leads to the application or a checkout, and compares
// what arrives there with table.mjs.
//
//   node page-checks/run.mjs                   all checks
//   node page-checks/run.mjs --only /slp       only the checks whose page or name holds this text
//   node page-checks/run.mjs --pages <folder>  the pages of another folder, for example an older version
//   node page-checks/run.mjs --times           also says which checks took longest
//   node page-checks/run.mjs --prove           builds a fault into the pages for every check, one after the other, and
//                                              looks whether that check turns red (nothing is written to a file)
//
// It needs Node 18.2 or newer and a Chrome. CHROME_PATH=<file> says which one, if it isn't in the usual place.
// Exit code: 0 everything as in the table, 1 something is red, 2 the checks couldn't run.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, startBrowser, whatTheLogNotices } from './browser.mjs';
import { allChecks, idOf, runAndLookAgain } from './checks.mjs';
import { prove } from './faults.mjs';
import { openSite } from './site.mjs';
import { PAGES } from './table.mjs';

// An option that is spelled wrong must not end in "All green".
const OPTIONS = new Map([['--only', 'a text'], ['--pages', 'a folder'], ['--times', ''], ['--prove', '']]);
function readOptions(words) {
  const options = {};
  while (words.length) {
    const name = words.shift();
    if (!OPTIONS.has(name)) throw new Error(`"${name}" is not an option. There are ${[...OPTIONS.keys()].join(', ')}.`);
    const wants = OPTIONS.get(name);
    if (wants && (!words.length || words[0].startsWith('--'))) throw new Error(`${name} needs ${wants} after it.`);
    options[name.slice(2)] = wants ? words.shift() : true;
  }
  return options;
}

// What the pages asked for, and what Chrome's own network log says. True when nothing left this computer.
function printNetwork(browser, witness) {
  const rows = [...browser.outside].sort((a, b) => a[0].localeCompare(b[0]));
  const total = rows.reduce((sum, [, how]) => sum + Object.values(how).reduce((a, b) => a + b, 0), 0);
  console.log(`\nWhat the pages asked other addresses for: ${total} requests, every one caught inside the browser.`);
  for (const [host, how] of rows) console.log(`  ${host.padEnd(28)} ${Object.entries(how).map(([k, n]) => `${n} ${k}`).join(', ')}`);
  if (witness.unreadable) {
    console.log(`Chrome's own network log can't be read (${witness.unreadable}). So nobody can say that nothing left this computer.`);
    return false;
  }
  const quiet = witness.connections + witness.sent === 0;
  console.log(`Chrome's own network log: ${witness.connections} lines about a connection, ${witness.sent} about something sent. ${quiet ? 'No request left this computer.' : 'SOMETHING LEFT THIS COMPUTER.'}`);
  return quiet;
}

async function check(checks, browser, site, times) {
  const began = Date.now();
  const { results, luck, many } = await runAndLookAgain(checks, browser, site);
  for (const page of ['all pages', ...Object.keys(PAGES)]) {
    const mine = results.filter(([one]) => one.page === page);
    if (!mine.length) continue;
    console.log(`\n${page}`);
    for (const [one, problems] of mine) {
      console.log(`  ${!problems ? ' ? ' : problems.length ? 'RED' : 'ok '}  ${one.name}`);
      for (const problem of problems || []) console.log(`         ${problem}`);
    }
  }
  console.log(`\n${checks.length} checks on ${new Set(checks.map(one => one.page).filter(page => page in PAGES)).size} pages, ${Math.round((Date.now() - began) / 1000)} seconds.`);
  if (times) for (const [one, , seconds] of [...results].sort((a, b) => b[2] - a[2]).slice(0, 15)) console.log(`  ${seconds.toFixed(1).padStart(5)} s  ${idOf(one)}`);
  for (const [one, problems] of luck) console.log(`Red at first, green when run again alone (a busy computer?): ${idOf(one)}: ${problems[0]}`);
  const red = results.filter(([, problems]) => problems && problems.length);
  const open = results.filter(([, problems]) => !problems);
  if (red.length) console.log(`RED: ${red.length} of ${checks.length}, on ${[...new Set(red.map(([one]) => one.page))].join(', ')}`);
  if (many) console.log('That are too many to run them once more alone. If the computer was busy, run it all again.');
  if (open.length) console.log(`NOT FINISHED: Chrome stopped, ${open.length} checks have no result (?).`);
  if (!red.length && !open.length) console.log(`All green${luck.length ? `, ${luck.length} of them only at the second look` : ''}.`);
  return open.length ? 2 : red.length ? 1 : 0;
}

async function main() {
  const options = readOptions(process.argv.slice(2));
  const root = path.resolve(options.pages || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  const site = openSite(root);
  const checks = allChecks(site).filter(one => !options.only || idOf(one).includes(options.only));
  if (!options.prove && !checks.length) throw new Error(`no check's page or name holds "${options.only}" (capitals count).`);
  if (options.pages) console.log(`The pages in ${root}`);

  const chrome = findChrome();
  if (!chrome) throw new Error(process.env.CHROME_PATH ? 'there is no Chrome at CHROME_PATH.' : 'no Chrome found. Say where one is: CHROME_PATH=<file> node page-checks/run.mjs');
  const browser = await startBrowser(chrome);
  let code = 2, quiet = false;
  try {
    code = options.prove ? await prove({ root, browser, only: options.only }) : await check(checks, browser, site, options.times);
  } finally {
    quiet = printNetwork(browser, await browser.close());
  }
  if (options.prove) {
    const { connections, sent, unreadable } = await whatTheLogNotices(chrome);
    const notices = connections > 0 && sent > 0;
    const lines = `${connections} lines about a connection, ${sent} about something sent`;
    console.log(notices ? `And the log does notice: for one page of this very computer, opened without the catching, it holds ${lines}.`
      : `NOT PROVEN: one page was opened without the catching, and the log ${unreadable ? `can't be read (${unreadable})` : `holds ${lines}`}.`);
    if (!notices) code = Math.max(code, 1);
  }
  return quiet ? code : Math.max(code, 1);
}

process.exitCode = await main().catch(error => { console.log(`The checks couldn't run: ${error.message}`); return 2; });
