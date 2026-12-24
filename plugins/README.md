# Reference plugins

Every plugin here is free software under the Apache License 2.0. None of them collect or charge a card. Checkout is `human_handoff`: the response carries a URL for the shop's existing checkout, and `agent_reference` is stored when that checkout creates an order.

| Platform | Directory | In this repository | Notes |
|---|---|---|---|
| WooCommerce | [woocommerce](woocommerce) | Reference implementation | Reads the WooCommerce catalog. |
| Shopify | [shopify](shopify) | Reference app | App proxy, HMAC, optional Admin API catalog. |
| Magento 2 | [magento](magento) | Reference module | Admin config is behind an ACL. |
| PrestaShop | [prestashop](prestashop) | Reference module | Front controller plus a rewrite note for `/.well-known`. |
| Generic | [generic](generic) | Node middleware and Cloudflare Worker | Fixture catalog. Production requires a shared nonce store. |
| Wix | — | Not implemented | Named on the source plugins page. No source was published. |
| Squarespace | — | Not implemented | Named on the source plugins page. No source was published. |
| 1C-Bitrix | — | Not implemented | Named on the source plugins page. No source was published. |
| OpenCart | — | Not implemented | Named on the source plugins page. No source was published. |
| Tiendanube | — | Not implemented | Named on the source plugins page. Nuvemshop is the same platform. |
| BigCommerce | — | Not implemented | Named on the source plugins page. No source was published. |

Abicart is discussed in the specification as a hosted shop and was never given a plugin.

Package and module names use `sacp` or `agenttradestandard`.
