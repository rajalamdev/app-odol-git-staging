# Nuxt Tailwind Boilerplate

Starter project for building Nuxt 3 applications using JavaScript and Tailwind CSS. It comes with sensible defaults, a full-screen Leaflet landing view, Tailwind utilities, and a ready-to-go map integration so you can focus on shipping features.

## Getting Started

```bash
npm install
npm run dev
```

The app will be available at `http://localhost:3000`.

## Available Scripts

- `npm run dev` – start a local development server with hot module replacement.
- `npm run build` – create an optimized production build.
- `npm run generate` – generate a static version of the site.
- `npm run preview` – preview the production build locally.

## Project Structure

- `nuxt.config.js` – Nuxt configuration with Tailwind and global metadata.
- `app.vue` – root component that wires layouts and pages.
- `layouts/default.vue` – default layout with header and footer.
- `layouts/blank.vue` – minimal layout for full-bleed experiences such as the map view.
- `pages/index.vue` – full-screen Leaflet page using the reusable map component.
- `assets/css/tailwind.css` – Tailwind layers and global styles.
- `tailwind.config.js` – Tailwind setup (PostCSS plugins configured via `nuxt.config.js`).
- `components/LeafletMap.vue` – reusable Leaflet map focused on the Indonesian archipelago.

## Leaflet Integration

The default map is powered by [Leaflet](https://leafletjs.com/) with dark tiles from Carto and is preconfigured to stay within Indonesia’s bounds. The core component lives in `components/LeafletMap.vue`, and you can tweak:

- `center` / `zoom` props to reposition the initial camera.
- Tile layer or styling inside the component to swap providers.
- Bounds configuration to keep the viewport constrained to the region you need.

## Customizing Tailwind

Add components, utilities, and theme extensions within `tailwind.config.js`. Update `assets/css/tailwind.css` if you need global styles or font imports.

## Deployment

Build the project with `npm run build` and deploy the generated `.output` directory to your preferred hosting provider. For static hosting, run `npm run generate` and upload the contents of the `dist` folder.
