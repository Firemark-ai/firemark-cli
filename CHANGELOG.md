# Changelog

## 0.2.0 (unreleased)

- `--market <market>` on `results`, `prompts` and `answers`: read one market of a brand tracked in several countries, by its id (`GB-en`), or `all` for All markets. Sent to the API as `market`; left out, the brand's primary market. The id's shape is checked before any request.
- `results` prints the market and the run's markets under its first line when the run was asked in several markets.
- `prompts` adds a MARKET column when the document holds rows of more than one market (`--market all`), and counts prompts and markets in its first line. Single-market output is unchanged.

## 0.1.1 (2026-11-19)

- First release published from GitHub Actions through npm Trusted Publishing, with provenance. No changes to commands or output.

## 0.1.0 (2026-11-19)

- First release: `login`, `logout`, `brands`, `results`, `prompts` and `answers`, each with `--json`.
