# SACP for WooCommerce

Apache-2.0 reference plugin. It serves SACP on a WooCommerce shop and hands checkout to the existing WooCommerce checkout. It does not register a payment gateway and it does not read card data.

## Install

1. Copy this directory to `wp-content/plugins/sacp` so the directory name, and the plugin slug, is `sacp`.
2. Confirm PHP has the sodium extension.
3. Activate **SACP for WooCommerce**. Activation creates `wp_sacp_kv` and a shop signing key in the option `sacp_shop_private_jwk` (not autoloaded).
4. Open **WooCommerce → SACP**. The page requires the `manage_woocommerce` capability and a nonce. Paste the JSON map of agent ids to public keys. The private shop key is not shown; the public JWK is.

## What it serves

- `/.well-known/sacp.json`, `/.well-known/sacp`, `/.well-known/agent-commerce`
- `/.well-known/jwks.json`
- `/wp-json/agent-commerce/v1/…` as in [discovery/sacp.json](discovery/sacp.json)

`POST …/checkout/prepare` with `checkout_mode` `human_handoff` returns `status: awaiting_human`, a handoff URL on the shop origin, and `agent_reference`. Opening that URL adds the items to the WooCommerce cart and redirects to checkout. When WooCommerce creates the order, the plugin stores `_sacp_agent_reference` on the order and sends a signed webhook if the agent asked for one.

The shop must be served over HTTPS. Checkout responses do not send `Access-Control-Allow-Origin: *`.

## Library

`lib/` is the PHP reference from `packages/sacp-shop-php`. Do not edit it in place. Change the package and copy `Crypto.php`, `Ssrf.php`, and `Shop.php` again.
