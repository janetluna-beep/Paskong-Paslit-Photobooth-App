# Paskong Paslit Photobooth

A browser-only photobooth for taking four photos in one of the supplied photo-strip designs, saving the strip on the current device, and exporting an A4 PDF with 1–16 copies of a selected strip. Start the photo timer to take four photos automatically, with a three-second countdown before each. Review and retake individual photos before creating the strip; each photo is center-cropped to fit its slot.

Follow the on-screen steps to choose a design, capture four photos, review and save your strip, and prepare the print sheet. Select **View saved strips** to reopen a previously saved strip.

## Run locally

Install Node.js 22.18 or later, then:

```sh
npm ci
npm run dev
```

Open the displayed localhost URL. Camera access requires localhost or HTTPS and permission from the browser. The app is intended for modern Chrome, Edge, Firefox, and Safari on Windows and macOS; browser and device permissions can affect camera availability.

Run `npm run build` to type-check and create the `dist` directory. Run `npm test` for layout tests.

## Deploy on Vercel

Import this repository into a Vercel account. Vercel can detect Vite; use `npm run build` as the build command and `dist` as the output directory. The deployed site must use HTTPS for camera access. No backend or environment variables are required.

## Photos and printing

Photos are saved in IndexedDB in the same browser and device, not in an account or on the hosting server. Browser storage can be cleared or evicted, and private browsing may not retain it. Delete a photo from the gallery when it is no longer needed. Downloaded PDFs are stored wherever the browser saves downloads.

Select a photo and choose 1–16 copies to see the automatically fitted A4 preview and the physical size of each image. Download the PDF and print on A4 at 100% / actual size. Printer margins and scaling can affect the final result.
