# Recipe photos

Each recipe can have one optional cover photo, in one of two ways:

- **Linked** (`image.url`): the photo stays on its original site, usually the recipe source, and the app loads it from there. This is what recipe imports use.
- **Stored** (`image.file`): your own or an openly licensed photo committed to `recipes/images/`.

Without a photo, or when a photo cannot load, the app shows a coloured cover with a symbol for the category.

## Linked photos

```json
"image": { "url": "https://example.org/fotos/creme-de-cenoura.jpg", "alt": "Creme de cenoura numa taça" }
```

- Take the URL from the source page's `og:image` tag or its main recipe photo. It must be `https://` and point to the image itself. `width` and `height` are optional.
- Never download the photo or commit it to the repository: storing someone else's photo would be redistributing it.
- The recipe page credits it as "Foto: da fonte original" with a link to the source.
- Trade-offs: the source site can change or remove the photo at any time (the app then shows the coloured cover); it may block loading from other sites; visitors' browsers contact that site (no referrer is sent); and a photo shows offline only after it has been seen once. Whether a site allows its photos to be shown this way is up to its terms; when a source objects, remove the `image`.

## Stored photos: rights (read first)

Only two kinds of photo may be stored in the repository and published, because the site is public:

- **Your own photo** of the dish (`license: "own"`).
- **An openly licensed photo**: `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, or the Unsplash or Pexels licenses. Every license except CC0 and `own` needs `credit.url` pointing to the original page.

Never store a copy of a photo from the recipe's source site or from any page without a license that allows it; link it instead. The validator rejects a stored photo credited to the recipe source's site, but it cannot detect every copy: the reviewer must check.

## Add a stored photo

1. Resize and compress it **before** committing. Limits (enforced by `npm run validate`): JPEG or WebP, at most 1200 × 1200 px, at least 320 × 200 px, at most 200 KB. A landscape photo between 4:3 and 2:1 looks best. Remove location data (EXIF GPS) from your own photos.
   - Browser, no install: [Squoosh](https://squoosh.app) → Resize width 1200 → WebP, quality ~70.
   - Command line: `cwebp -resize 1200 0 -q 70 -metadata none in.jpg -o recipes/images/<id>.webp`
2. Save it as `recipes/images/<recipe-id>.webp` (or `<recipe-id>-2.webp` etc.).
3. Add to the recipe JSON, after `source`:

   ```json
   "image": {
     "file": "<recipe-id>.webp",
     "sha256": "<filled in from the validator message>",
     "width": 1200,
     "height": 800,
     "alt": "Short description of the photo in Portuguese",
     "credit": { "author": "Nuno", "license": "own", "url": null }
   }
   ```

4. Run `npm run validate`. It reports the correct `sha256`, the real width and height, and any size or rights problem. Fix the JSON, not the validator.
5. Increase the recipe `revision` (adding or changing a photo changes the recipe), then open a PR as usual.

## How it is served

The build copies the photos used by recipes to `catalog/images/` on the site. The app loads them lazily with `?v=<hash>` in the URL, so a new photo is never hidden by an old cached one. Linked photos are loaded straight from their address. The service worker keeps each photo after it is first seen (caches `recipe-photos` and `linked-recipe-photos`), so recipes you have opened show their photo offline; the others show the coloured cover.
