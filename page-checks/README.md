# Page checks

A page can stop passing on where a visitor came from and still look right. These checks notice it. They open every page
of the site in an offline Chrome, press every button that leads to the application or to a checkout, and compare what
arrives there with [table.mjs](table.mjs).

```
node page-checks/run.mjs
```

It takes about a minute and needs Node 18.2 or newer and a Chrome. If Chrome isn't in the usual place, say where it is:
`CHROME_PATH=<file> node page-checks/run.mjs`. There is nothing to install. It was tried with Chrome 157 without a window
(chrome-headless-shell) on a Mac, and with nothing else yet.

Nothing leaves the computer. Every request of the pages is caught inside the browser, no address can be looked up, and
the last lines say what Chrome's own network log shows. No application is sent, no checkout opens, and Meta hears nothing.

## What is checked

- **What arrives, for every kind of visit:** an ad link (both texts used in the ads manager), the same on a computer, a
  second ad after an earlier one, the bio link, no tags, back 5 days later, nothing can be stored, scripts off. Typeform
  blocked is tried on the pages that open that form, an extra placement on the checkout pages.
- **What Meta is told,** when a page opens, when a button is pressed and when the application is sent: exactly what the
  table says, and nothing else. And nobody who isn't in the table is asked for or sent anything.
- **Every page opens cleanly:** no script error, no stranger among the addresses it asks, no button, field or link the
  table doesn't know, nothing that lies on top of the form, and every picture and page of ours that it names is there.
- **Copies stay the same:** the block that remembers the ad on `/`, `/slp` and `/form`, and the twin pages `/Funnel1` and
  `/Funnel2`.
- **Form and checkout numbers** are the ones in the table, everywhere they stand.
- **The root of the repository** holds nothing that takes a page off the live site or answers in its place, like a new
  line in `.vercelignore`, a `package.json`, a middleware or a folder `public`.
- **The file of `/slp` is untouched.** It only changes when the owner asks for it. The page also uses `styles.css`,
  `tokens.css` and `script.js`: a change there is only noticed when it breaks something these visits see.
- **A lead's first name** leaves the address before Meta's script could read it, on every link of that kind we send.
- **Longer stories:** two tabs, a browser that forgets, a form that never loads, Meta's script comes late or not at all
  ([stories.mjs](stories.mjs)).

## Something is red

The line names the page and says what is different. If the page is wrong, repair the page. If the page was changed on
purpose, change its rows in `table.mjs` in the same commit:

| Changed on purpose | Change in `table.mjs` |
|---|---|
| A new page | Add it to `PAGES` |
| Another form or checkout | The number at the top. On `/Funnel1` and `/Funnel2` also `asOf`, on `/slp` also `UNTOUCHED` |
| A button or link added or removed | `buttons`, `controls` and `names` of that page. A button that isn't in `buttons` is never pressed |
| The block that remembers the ad | All copies change together. That includes `/slp`, so it needs the owner's yes and the new fingerprint |
| `/Funnel1` or `/Funnel2` | Both have to change, then `asOf` gets the new fingerprints |
| `/slp`, with the owner's yes | The fingerprint in `UNTOUCHED` |
| Something new in the root, or in `.vercelignore` | `ROOT` or `KEPT_OFF`, once it is clear that the live site still serves the pages. What git doesn't hold never gets there: move it away instead |
| An address in `vercel.json` | `ALSO_SERVED`. Forwarding or headers have to be taught to `site.mjs` first |

On a busy computer a healthy page can turn red by luck. So up to ten red checks are run once more, alone, and what was
red only once is told at the end. Don't pass over that line: a fault that only strikes now and then looks the same.

## Can the checks still turn red?

```
node page-checks/run.mjs --prove
```

builds one fault after the other into the pages while they are read (no file is changed). The right check has to turn red
with the words that belong to the fault, and has to be green without it. No check may be left that was never seen red. It
takes about three minutes. Run it after changing a check. [faults.mjs](faults.mjs) holds the faults.

`--only <text>` runs a part, `--pages <folder>` checks the pages of another folder, for example an older version.

## What these checks can't tell

- They end where the pages end. Whether the form, the checkout and the systems behind them keep what they are given, only
  a real visit to the live site shows.
- The scripts of Meta and Typeform are replaced by small stand-ins, and the video never plays.
- Only Chrome is used, on one phone screen and one computer screen. What only an iPhone does stays unseen, and the
  browsers inside Instagram and Facebook are only imitated by their name.
- A visit is over after a few seconds. Something that comes up later, like a notice after half a minute, isn't seen.
- How a page looks and reads. A button only has to be there, visible and free to press.
- Addresses with a slash at the end (`/ID1/`), where a picture named without one isn't found.
