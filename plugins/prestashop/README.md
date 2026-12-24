# SACP for PrestaShop

Apache-2.0 module. Copy this directory to `modules/sacp` and install it from the Back Office. The class and directory name are `sacp`.

The module creates `ps_sacp_kv`, generates a signing key in `SACP_PRIVATE_JWK`, and serves the protocol from the front controller. It does not take card payments. Checkout redirects through PrestaShop's `/order` page. `actionValidateOrder` stores the agent reference as a private order message and sends a signed webhook.

## Well-known paths

PrestaShop does not route `/.well-known` to a module by default. Add a rewrite to the front controller and keep the original path in the request so the signature target matches:

```
RewriteRule ^\.well-known/(sacp\.json|sacp|agent-commerce|jwks\.json)$ /module/sacp/api [L,QSA]
```

The controller reads `REQUEST_URI` and passes that path to the shop handler. API calls use `/module/sacp/api/…` as in [discovery/sacp.json](discovery/sacp.json). If your front controller strips the extra path, set the `sacp_path` query to the original path.

The configuration form checks the Back Office module token. SQL values are passed through `pSQL`. Output in the form is escaped.

`lib/` is the PHP reference. Change `packages/sacp-shop-php` and copy `Crypto.php`, `Ssrf.php`, and `Shop.php` again.
