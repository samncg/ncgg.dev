# ncgg.dev

Personal portfolio. Plain HTML, CSS and JavaScript with no dependencies: an ASCII fluid simulation (WebGL), generative ASCII media for each project, and an isometric FTC match scene.

## Run locally

```sh
python -m http.server 5173
```

Then open http://localhost:5173.

## Deploy (Cloudflare Pages)

Connect this repo in Cloudflare Pages and use:

| Setting | Value |
|---|---|
| Framework preset | None |
| Build command | `mkdir -p dist && cp -r index.html favicon.svg css js assets sticker aperture artpcb brawl dist/` |
| Build output directory | `dist` |

The build step copies only the site into `dist/`, so the design notes in the repo root (`PRODUCT.md`, `DESIGN.md`, `.impeccable/`) are never served. Add `ncgg.dev` under **Custom domains** once the first deploy succeeds.

## Layout

- `index.html` — the page
- `css/style.css` — styles and the light/dark themes
- `js/fluid.js` — the ASCII fluid background
- `js/media.js` — ASCII animations for the work section
- `js/ftc.js` — the isometric FTC match
- `js/main.js` — wiring, themes, drawers, contact details
- `assets/` — photos and renders
- `artpcb/` — the ArtPCB tool (image to PCB art), served at `/artpcb`. This is a built copy of [samncg/artpcb](https://github.com/samncg/artpcb): run `npm run build` there and copy its `dist/` here.
- `brawl/` — XMUM Brawl: Final Exam, a 3D fighting game, served at `/brawl`. This is a built copy of [samncg/xmum-brawl](https://github.com/samncg/xmum-brawl) (private): run `npm run build` there and copy its `dist/` here. Online play needs its match server, so on this static site it offers a bot instead.
- `aperture/` — the product page for the Aperture Discord bot, served at `/aperture`. `commands.js` is generated from the bot's source: run `cargo test export_commands -- --ignored` in the bot repo and copy its `target/commands.js` here, and `aperture.js` holds the page's animation, command list and offline demo console.
