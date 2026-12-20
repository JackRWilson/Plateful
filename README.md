# Plateful

Save recipes, plan the week, and shop from one list. Plateful is a free, installable web app that works offline and keeps all data on your device. It has no backend, accounts, API keys or paid services.

## Run it

```sh
npm install
npm run dev        # http://localhost:5173/Plateful/
npm test
npm run build
npm run preview    # production build, including the service worker
```

## Deploy to GitHub Pages

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Push to `main`. [The workflow](.github/workflows/deploy.yml) tests, builds and publishes the app.

The base path comes from the repository name, so a renamed fork still works. GitHub Pages is free for public repositories.

## Release a version

Bump `version` in `package.json` (`npm version minor --no-git-tag-version`). Settings shows it at the bottom, which tells you whether a device has updated.

## How it works

| Folder | Contents |
| --- | --- |
| `src/db` | IndexedDB schema (Dexie), meal and grocery writes, backup |
| `src/lib` | Units, ingredient parsing, grocery aggregation, recipe import, OCR, routing |
| `src/features` | One folder per section: plan, meals, groceries, settings |
| `src/components` | Shared UI |

- **The grocery list is calculated, not stored.** `buildGroceryList` derives it from the plan and recipes each time. Only ticks, hand-added items and aisle choices are saved. If the plan later needs more than you ticked off, the item unticks itself and says why.
- **Recipe photos** are read on the device, handwriting included, by [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) models running in a worker on [ONNX Runtime Web](https://onnxruntime.ai). Nothing is uploaded. The models (22 MB) and runtime (15 MB) are served with the app and cached after first use. `src/lib/ocr` goes photo → lines (`engine`) → columns and reading order (`layout`) → recipe words (`correct`) → amounts (`amounts`). Neat handwriting and print read well; flowing cursive does not.
- **Recipe links** are read directly when a site allows it. Many sites block cross-origin requests and a static app can't get around that, so the fallback is pasting the recipe or using the bundled bookmarklet.
- **Changing the database schema:** add the next `version()` in `src/db/db.ts`. Never edit a released version.

## Credits

Text recognition uses PP-OCRv6 by the PaddlePaddle authors (Apache 2.0, see `public/models/LICENSE`). The recognition model is modified: `scripts/slim-ocr-model.py` removes its non-Latin characters. Fonts are Gabarito and Figtree (SIL Open Font License).
