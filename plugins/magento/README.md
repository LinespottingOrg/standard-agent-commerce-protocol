# SACP for Magento 2

Apache-2.0 module `AgentTradeStandard_Sacp`. Checkout is a handoff to Magento checkout. The module does not take card data.

## Install

1. Copy this directory to `app/code/AgentTradeStandard/Sacp`.
2. Enable the module and run setup so `sacp_kv` is created and the signing key is generated:

```bash
bin/magento module:enable AgentTradeStandard_Sacp
bin/magento setup:upgrade
bin/magento cache:flush
```

3. In **Stores → Configuration → Sales → SACP**, which requires the ACL resource `AgentTradeStandard_Sacp::config`, paste the JSON map of registered agent public keys. The shop private key is written encrypted to `sacp/general/private_jwk` by the data patch and is not a visible field.

## Routes

A frontend router matches `/.well-known/sacp.json`, `/.well-known/sacp`, `/.well-known/agent-commerce`, `/.well-known/jwks.json`, and `/sacp/v1/…`. The discovery example is [discovery/sacp.json](discovery/sacp.json).

Opening `/checkout?sacp=co_…` adds the prepared items to the quote. `sales_order_place_after` stores `agent_reference` on the order and sends a signed webhook. That observer does not collect payment.

`lib/` is copied from `packages/sacp-shop-php`. Edit the package, then copy the three PHP files again.
