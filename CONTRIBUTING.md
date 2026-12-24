# Contributing

Issues are the feedback channel. Security reports go to the `securityEmail` in [sacp.identity.json](sacp.identity.json) and not to a public issue. There is no phone contact.

- Specification text in `spec/` is CC BY 4.0. Say what changed in `spec/CHANGELOG.md`. Keep schema `$ref` paths relative to `spec/schemas/`.
- Plugin code is Apache-2.0. Do not put secrets, phone numbers, or the word `linespotting` in a package name or slug. Use `sacp` or `agenttradestandard`.
- Plugins do not collect card numbers. Checkout stays a handoff to the shop.
- Run `npm test`, `npm run validate:examples`, `php packages/sacp-shop-php/tests/run.php`, and `npx --yes @redocly/cli@2.15.0 lint spec/openapi/sacp-v1.yaml --config redocly.yaml` before sending a change.
- If you change `packages/sacp-shop-php/src/*.php`, copy `Crypto.php`, `Ssrf.php`, and `Shop.php` into `plugins/woocommerce/lib`, `plugins/magento/lib`, and `plugins/prestashop/lib`.

The steward is LineSpotting AB. See [GOVERNANCE.md](GOVERNANCE.md).
