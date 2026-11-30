# Shadowrun 4e - Chummer Import

Foundry VTT module that imports Chummer data files and character exports into the [Shadowrun 4th Edition system](https://github.com/Tarislowatsch/Shadowrun4-FoundryVTT).

The module reads Chummer's XML and hands the data to the system through its versioned API at `game.system.api`. The system creates the items and actors.

## Features

- **Character import**: the Actors directory gets an _Import Character_ button for GMs; character sheets get an update button to re-import a character from a newer export.
- **Data import**: the _Import XML_ button in the Compendium directory and the module settings open the XML importer, which fills world compendia from Chummer data files, optionally translated with a Chummer language file.

The system importer hides its own buttons while this module is active. The data sources you enabled in the system importer are taken over once.

## Installation

Install the module from its [Foundry VTT package page](https://foundryvtt.com/packages/sr4-chummer-import) or search for "Chummer Import" in Foundry's module browser.

## Requirements

- Foundry VTT 14
- Shadowrun 4e system 1.31.0 or newer (system API 1.0.0 or a newer 1.x version)

## No game content included

This module contains no rules, items or other content from Shadowrun publications. It only reads files you provide, such as the data files of your own Chummer installation or your character exports.

Shadowrun is a trademark of The Topps Company, Inc. This module is not affiliated with or endorsed by The Topps Company, Catalyst Game Labs or the Chummer project.

## Development

```sh
npm install
npm test
npm run build
```

`tests/helpers/system-api-mock.js` is a copy of [`docs/system-api-mock.js`](https://github.com/Tarislowatsch/Shadowrun4-FoundryVTT/blob/main/docs/system-api-mock.js) from the system. Tests stub the API through it, so they fail when a stub does not match the API. Replace the copy when the system API changes and keep the two comment lines this repo puts above the system's header.

The module checks at `init` that the system reports API 1.0.0 or a newer 1.x version (SemVer precedence) and offers every member the importer calls and every `import.vocabulary` list it reads (listed in `REQUIRED_FUNCTIONS` and `REQUIRED_VOCABULARY` in `src/system-api-check.js`, kept in sync with the code by `tests/system-api-usage.test.js`). Otherwise the importer stays inactive and GMs see an error that names the wrong version or the missing members.

`npm run build` writes the module to `dist/`. Set `FOUNDRY_MODULES_PATH` in `.env` (see `.env.example`) to have `npm run build` and `npm run watch` copy it into Foundry's modules folder as well.

## License

MIT, see [LICENSE](LICENSE).
