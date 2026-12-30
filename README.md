# Family wiki starter

A private website for your family's history: a page for every person, a fan-shaped family tree, a timeline, a globe of the places your family lived and the journeys between them, town maps, a library of scanned records, search, and a print-ready book of the whole thing. It runs on Next.js and reads everything from one folder, `family/`.

**The family in this starter is made up.** The Lafonts (Lyon) and the Brennans (Ireland and Boston) do not exist. Every name, date, source and record here was invented for the demo, and the "documents" are drawn placeholder pages, not scans.

![The home page](docs/screenshots/home-light.png)

## Quick start

You need Node.js 20 or later.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000 and sign in with the demo passphrase **demo-family**.

## The `family/` folder

Everything about your family lives in `family/`, in the "family bundle" format described in Step 5 of the family history research prompt: https://dutilh.net/familywiki/prompt.md

```
family/
  family.json      the wiki's title, tagline, the root person and the two sides
  tree.json        direct ancestors and their spouses
  articles/*.md    one article per person, couple, family line, place or topic
  timeline.json    dated events
  places.json      every place the family lived
  crossings.json   moves and emigrations between places
  documents.json   the records, with captions and sources
  documents/       the record images (JPG or PNG)
```

A few optional extras the viewer understands, beyond the prompt's format:

- `family.json`: `home` (the place id shown on the About page map), `surnames` (`{ "paternal": "Lafont", "maternal": "Brennan" }`, if the side names don't end in a plural surname), `intro`.
- `family.json`: `globe`, to choose where the globes face and how close: `{ "lon": -60, "lat": -35, "zoom": 1.5 }` (each one optional). Without it the globes face the middle of your places, wherever in the world they are, and come closer when they are all in one region.
- `tree.json`: `relatives`, a list of `{ name, life, relation, slug }` for brothers, sisters, aunts, uncles and cousins outside the direct line.
- `places.json`: `weight` (1 to 3, how big the place is drawn; otherwise worked out from how often it is mentioned), `slugs` (articles that belong to it), `aliases` (other names for it in the articles) and `guard: true` (link the name only when it is clearly the place, for names that are also ordinary words).
- `articles/index.md`: its first three paragraphs become the home page introduction (the family, then each side).
- `articles/about.md` and `articles/questions.md` (`kind: meta`): the About page and a numbered list of **bold** questions for the family.
- `documents/thumbs/`: smaller copies of the images, same file names. Without them the full images are used.
- `maps/`: town outlines and maps for the place pages (see below). Without them a place page simply has no map.

Image sizes are read from the files themselves, so documents.json needs no width or height.

## Using your own family

1. Delete the demo folder's contents (or move it aside) and put your own bundle in `family/`. Or keep it elsewhere and set `FAMILY_DIR=/path/to/your/family` in `.env.local`.
2. Delete `app/login/wall/*.jpg` and replace them with your own images, or keep the blank sheets. That wall is shown on the sign-in page, which anyone can see, so blur every name on whatever you put there.
3. Rebuild the globe and maps for your places (below), and replace `public/og.png` and `public/icon.svg` if you like.
4. Run `npm run dev` and read through every page type: the home page, a person, the tree, the timeline, places, a place, documents.

## The passphrase

There are no accounts. Anyone with a passphrase can read the whole wiki. Pick a passphrase of at least 10 letters and run:

```bash
npm run hash -- "the passphrase you chose" family
```

Paste the line it prints into `.env.local` as `WIKI_USERS`. You can have several readers: `{"family":"scrypt:...","cousins":"scrypt:..."}`. Set `SESSION_SECRET` to a long random string (the command is in `.env.example`). Changing it signs everyone out.

## Town outlines and maps

The place pages open with a perspective map of the town and its neighbors. The data comes from public sources and is fetched once, into `family/maps/`:

```bash
npm run outlines     # each place's boundary: French communes from geo.api.gouv.fr, elsewhere OpenStreetMap (Nominatim)
npm run neighbors    # the towns around each place, from the OpenStreetMap Overpass API
npm run basemaps     # coastline, lakes and rivers around each place, from Natural Earth
npm run globe        # world/globe.json, the globe's land, borders and rivers, from Natural Earth
```

The first two ask public servers, slowly (about a request a second, and a few seconds between places), and only for places that don't have data yet; add `-- --only lyon,boston` to fetch particular places again. Overpass is often busy: if a place fails, run it again later. The last two need Natural Earth's GeoJSON files in `.ne/` (from https://www.naturalearthdata.com, or the GeoJSON copies at https://github.com/nvkelso/natural-earth-vector): `ne_10m_land`, `ne_50m_land`, `ne_50m_lakes`, `ne_50m_rivers_lake_centerlines`, `ne_50m_admin_0_boundary_lines_land` and `ne_10m_admin_1_states_provinces_lines`.

Neighbors are the towns at OpenStreetMap's admin level 8 (communes in France, towns in New England). Where a country draws only a few large districts at that level, the script takes the finer level instead: in Ireland that's the electoral divisions, which is what the demo's Skibbereen, Cobh and Ennis pages show. If Overpass is busy, run `npm run neighbors -- --only <place-id>` again later.

Credits for the map data: town outlines © OpenStreetMap contributors (ODbL) and IGN via geo.api.gouv.fr (Licence Ouverte); land, lakes, rivers and borders from Natural Earth (public domain).

## Deploying to Vercel

1. Push the project to a private Git repository (your family folder is in it).
2. Import it at https://vercel.com/new. The defaults for Next.js are right.
3. Under Settings, Environment Variables, add `WIKI_USERS` and `SESSION_SECRET` (and `SITE_URL`, your address).
4. Deploy. Every page except the sign-in page needs the passphrase, and search engines are asked not to index anything.

## Fonts

Cormorant Garamond and Inter, both under the SIL Open Font License, loaded with `next/font/google`. They are downloaded when the site is built; no font files are included here.

## What's not included

The site this starter comes from also had a French translation, separate editions for different relatives, a "suggest an edit" box and analytics. They were removed to keep this simple.

## License and credit

MIT License with Attribution (see LICENSE). You can use and change it freely, but any public site built with it must keep the visible "Design by Ari" credit linking to https://dutilh.net/familywiki, which is in the footer of every page (`app/(wiki)/credit.tsx`).
