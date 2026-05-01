# jkgirls

Vue 3 + Quasar recreation of an archived cjkgirls.com snapshot.

The app restores the gallery layout, drawer filters, account search, main-color filtering, image detail view, metadata panel, language switcher, and zoom controls using locally archived first-page data and assets.

## Run

```bash
npm install
npm run dev
```

For an external tunnel such as ngrok, pass the forwarded host to Vite:

```bash
VITE_ALLOWED_HOSTS=example.ngrok-free.dev npm run dev
```

## Build

```bash
npm run build
```

## Archive Data

- `src/data/pictures.json` contains 30 archived picture records from page 1.
- `public/archive/images/` contains the corresponding local WebP files.
- The archived API reported `7334` total records at capture time.

## Scripts

```bash
npm run archive:fetch
```

Fetches the archived list data and downloads the first-page assets used by the app.
