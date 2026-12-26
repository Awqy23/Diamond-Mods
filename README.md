# Diamond Mods — Away Mods 🌹
The **White Rose Collection** is a luxury, responsive Minecraft Java mod library. Both current releases are free: White Rose Cosmetics (collection V1) and White Rose Randomizer.

## Live storefront
The static storefront is in `site/`. Configure repository **Settings → Pages → Build and deployment → Source: GitHub Actions** once. The workflow verifies and publishes every new release.

## Release a new free version
1. Build and verify the intended production JAR. Use a new version number in `fabric.mod.json`; never replace a released binary.
2. Run `python3 scripts/release.py --add /path/to/WhiteRoseCosmetics-x.y.z.jar` or the Randomizer JAR.
3. Run `python3 scripts/release.py --check`. Commit the new `site/downloads/` JAR plus `site/catalog.json` together and push to main.
4. The catalogue displays the newest verified version, filename, size and SHA-256 automatically. Previous releases remain available.

For a new free mod, add a new catalogue listing and preview assets before running the release script. Paid items are only a placeholder now; no payment collection or paid binaries are published. Do not commit credentials, private user data, unpublished test builds, or paid JARs.

Alternate static hosting can serve the same storefront, which loads the current official catalogue from this GitHub repository. The website updates its listings, not Minecraft mods already installed on a user's computer.

Minecraft Java 1.21.11 • Fabric • Java 21. Not affiliated with Mojang Studios or Microsoft.
