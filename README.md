# Prospect demo site starter

A plain HTML/CSS/JS template for building concept websites for potential clients
and hosting them on GitHub Pages. There's no build step, so it works as-is.

## Structure

```
index.html        One-page site: hero, services, about, gallery, reviews, visit, contact
css/styles.css    All styling. Re-theme via the variables at the top
js/main.js        Mobile menu and scroll-reveal
assets/           Favicon; put images in assets/img/
CLAUDE.md         Instructions Claude Code reads at the start of every session
robots.txt        Blocks search engines while it's a demo
.nojekyll         Tells GitHub Pages to serve files untouched
```

## New prospect in 5 steps

1. **Make the template a GitHub template repo (one time):** push this folder to a repo
   called e.g. `site-starter`, then go to Settings → check **Template repository**.
2. **Create the prospect's repo:** on the template's page, click **Use this template →
   Create a new repository** (name it e.g. `joes-bakery-demo`, Public). Clone it to your computer.
3. **Fill in `CLAUDE.md`:** the "Project facts" section at the top.
4. **Build with Claude:** open the folder in the Claude desktop app's **Code** tab and ask,
   e.g. *"Read CLAUDE.md, then turn this template into a site for this business. Pick a
   palette and fonts that suit them."* Then iterate. Finish with *"commit and push"*.
5. **Publish:** in the repo on GitHub go to Settings → Pages → Source: *Deploy from a
   branch*, Branch: `main` / `(root)` → Save. After a minute it's live at
   `https://YOUR-USERNAME.github.io/joes-bakery-demo/`.

## Preview locally

Open `index.html` in a browser, or run a tiny server from the folder:

```
python3 -m http.server 8000
```

then visit http://localhost:8000.

## When a client signs

Follow the **Going live** checklist at the bottom of `CLAUDE.md` (remove the demo
banner and `noindex`, swap placeholders for real content, and connect a domain or move
to Netlify / Vercel / Cloudflare Pages).
