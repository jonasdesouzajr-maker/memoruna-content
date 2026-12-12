# MEMORUNA • The Grove

[Play MEMORUNA on Android](https://play.google.com/store/apps/details?id=com.jonas.luminamatch) · [Catalog checks](https://github.com/jonasdesouzajr-maker/memoruna-content/actions/workflows/catalog.yml) · [Adv_Dev_Ops by Jonas Junior](https://github.com/jonasdesouzajr-maker)

These illustrated card sets add new boards to MEMORUNA. Each board draws its pairs from a named set of faces. The catalog supplies English, Portuguese and Spanish names and descriptions.

## Grove Field Notes

<img src="docs/fox.webp" width="96" alt="Fox"> <img src="docs/stag.webp" width="96" alt="Stag"> <img src="docs/owl.webp" width="96" alt="Owl">

Look for woodland pairs across **24 boards** with **8 faces**. [View the pack](packs/grove-field-notes-1.json)

## Lantern Garden

<img src="docs/lantern.webp" width="96" alt="Lantern"> <img src="docs/teacup.webp" width="96" alt="Teacup"> <img src="docs/robin.webp" width="96" alt="Robin">

Follow an untimed garden trail across **18 boards** with **9 faces**. [View the pack](packs/lantern-garden-1.json)

## How the app receives content

The Android reader downloads [catalog.json](catalog.json) from `main` and checks its signature before trusting the pack list. For each selected pack it verifies the file size and SHA-256 digest before decoding the artwork. The images above are copies from the packs. Only the signed catalog and the files it references are needed for delivery.

## Checking an update

Run from the repository root with Node.js 22 or later. No dependencies, service account or signing credentials are needed.

```sh
node scripts/verify.mjs
node --test scripts/verify.test.mjs
```

The verifier checks the P-256 signature, metadata, pack bytes, image headers and board references. The Android reader performs the final image decoding and dimension checks.

Pull requests and pushes to `main` also compare revisions with the previous catalog. The checks reject changes, renames or deletions of published pack files, even for packs that have left the catalog. A player with a saved catalog may still need that exact file.

Keep published files available at their original paths. For changed artwork or boards, create a new pack revision, regenerate the signed catalog off GitHub and verify both files together. Test the new pack and a previously installed pack in the app. Never commit a signing key.
