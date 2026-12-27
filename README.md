# Applywell

Applywell finds remote jobs that hire where you live. It checks each one against your CV, then prepares a CV, a cover letter and form answers. You check them and send them yourself.

You open it in your browser, like any website. You can run it on your own computer or put it online in your own Cloudflare account. Either way, it's your copy, with your data.

**It costs nothing to run.** Every job source is free, and the AI runs on a free allowance. You only pay if you choose a paid AI.

## Run it on your computer

You need [Node 22 or newer](https://nodejs.org).

1. [Download the ZIP](https://github.com/abdulkabeerkhan-dev/applywell/archive/refs/heads/main.zip) and unzip it. You get a folder called `applywell-main`.
2. Open a terminal inside that folder and run:

   ```
   npm install
   npm start
   ```

   You may see a yellow warning about install scripts for `esbuild` and `workerd`. That's fine, carry on.

3. Open http://localhost:8787 and add your CV. Reading it can take half a minute, and a job search about a minute.

The first time, we need an AI to read your CV. If you do nothing, we use Cloudflare's free daily allowance, and a browser window asks you to sign in or make a free account.

Want to use a different AI? Copy `.dev.vars.example` to `.dev.vars` and fill in one choice. Groq has a free plan, Ollama runs free on your own computer, and Claude is a paid option.

## Put it online

This gives you a web address you can open from your phone. You need a free [Cloudflare](https://dash.cloudflare.com/sign-up) account.

```
npm install
npm run deploy
```

That makes the database, publishes the site and prints your address. It takes about two hours to fill the job list the first time.

Anyone who has your address can use your copy and your AI allowance. `GLOBAL_DAILY_AI` in `wrangler.mine.jsonc` caps the AI calls a day.

To add a key, run `npx wrangler secret put ANTHROPIC_API_KEY -c wrangler.mine.jsonc`. Use the same command for `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` and `HIMALAYAS_KEY`.

## How it works

1. **It reads your CV** and turns it into a profile you can fix.
2. **It collects jobs** on a timer from Himalayas, Remote OK, Jobicy and about 90 company career boards. You need no keys for any of them.
3. **It drops jobs that can't hire you**, based on your country.
4. **The AI scores what's left** against your CV and shows its reasons.
5. **You pick a job**, and it prepares your application. It checks every line against your CV and cuts what your CV doesn't show.
6. **You send it** on the company's own form, and it tracks your follow-ups.

It never submits anything for you. When a company says it doesn't want AI-written applications, it tells you and writes nothing.

### Do I need a Himalayas key?

No. On your own computer it normally works without one. Online, Himalayas may turn your copy away for too many requests, because many Cloudflare sites share the same addresses. A [free key](https://himalayas.app/signup/developer) fixes that. Everything else works without it.

### Where does my CV go?

It's saved in your copy only: in the `.wrangler` folder on your computer, or in your own Cloudflare database. The AI service you choose reads the text to do its work, unless you run Ollama. Delete everything from your profile page at any time.

## Change it

- `src/worker/feeds.ts`: job sources. Add a company by adding its board name to `BOARDS`.
- `src/geo.ts`: who a job is open to.
- `src/worker/kit.ts`: the checks that keep invented facts out.
- `npm run check`: types and tests.

Himalayas, Remote OK and Jobicy ask you to credit them and keep their links, and not to pass their jobs to other job boards. Applywell already does this, so keep it that way in your copy.

## Licence

[MIT](LICENSE)
