# replicaskill.org

Independent, educational guide to the [Replica skill pack](https://github.com/Jakeschincariol/replica-skill) for Claude Code.
Not affiliated with the pack's author, opusjake.ai or Anthropic.

Built with Astro and deployed as a static site on Cloudflare Workers.

## Develop

```bash
npm install
npm run dev
```

## Build and deploy

```bash
npm run build        # outputs dist/
npx wrangler deploy  # serves dist/ as Workers static assets (see wrangler.jsonc)
```

Analytics ID and the Search Console token live in `src/config.ts`.

UI direction follows [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky (CC BY 4.0).
