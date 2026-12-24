<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/lib/Crypto.php';
require_once dirname(__DIR__) . '/lib/Ssrf.php';
require_once dirname(__DIR__) . '/lib/Shop.php';

use AgentTradeStandard\Sacp\Shop;

final class SacpFront
{
    public static function shop(): Shop
    {
        $currency = (string) Context::getContext()->currency->iso_code;
        return new Shop([
            'origin' => rtrim(Tools::getShopDomainSsl(true), '/'),
            'basePath' => '/module/sacp/api',
            'currency' => $currency !== '' ? $currency : 'SEK',
            'merchantName' => Configuration::get('PS_SHOP_NAME'),
            'privateJwk' => json_decode((string) Configuration::get('SACP_PRIVATE_JWK'), true) ?: [],
            'agents' => json_decode((string) Configuration::get('SACP_AGENTS'), true) ?: [],
            'checkoutPath' => '/order',
        ], self::store(), self::catalog($currency), static fn () => time());
    }

    public static function addHandoffToCart(string $id): void
    {
        $raw = self::store()->get('checkout', $id, time());
        $checkout = json_decode((string) $raw, true);
        if (!is_array($checkout) || ($checkout['status'] ?? '') !== 'awaiting_human') {
            return;
        }
        $cart = Context::getContext()->cart;
        foreach ($checkout['items'] as $item) {
            $cart->updateQty((int) $item['qty'], (int) $item['id']);
        }
        $cart->save();
        Context::getContext()->cookie->__set('sacp_checkout_id', $id);
    }

    public static function markConfirmed(string $id, string $reference): void
    {
        $raw = self::store()->get('checkout', $id, time());
        $checkout = json_decode((string) $raw, true);
        $ref = $checkout['agent_reference']['ref'] ?? '';
        if (is_string($ref) && $ref !== '') {
            $orderId = (int) Db::getInstance()->getValue(
                'SELECT id_order FROM ' . _DB_PREFIX_ . 'orders WHERE reference = "' . pSQL($reference) . '"'
            );
            if ($orderId > 0) {
                Db::getInstance()->insert('message', [
                    'id_order' => $orderId,
                    'message' => 'SACP ' . $ref,
                    'private' => 1,
                ]);
            }
        }
        self::shop()->markConfirmed($id, $reference);
    }

    public static function store(): object
    {
        return new class {
            public function get(string $bucket, string $key, int $now): ?string
            {
                $row = Db::getInstance()->getRow(
                    'SELECT item_value, expires_at FROM ' . _DB_PREFIX_ . 'sacp_kv WHERE bucket = "' . pSQL($bucket) . '" AND item_key = "' . pSQL($key) . '"'
                );
                if (!$row || (int) $row['expires_at'] <= $now) {
                    return null;
                }
                return (string) $row['item_value'];
            }
            public function set(string $bucket, string $key, string $value, int $expiresAt): void
            {
                Db::getInstance()->execute(
                    'REPLACE INTO ' . _DB_PREFIX_ . 'sacp_kv (bucket, item_key, item_value, expires_at) VALUES ("'
                    . pSQL($bucket) . '", "' . pSQL($key) . '", "' . pSQL($value, true) . '", ' . (int) $expiresAt . ')'
                );
            }
            public function addIfAbsent(string $bucket, string $key, string $value, int $expiresAt, int $now): bool
            {
                Db::getInstance()->execute(
                    'DELETE FROM ' . _DB_PREFIX_ . 'sacp_kv WHERE bucket = "' . pSQL($bucket) . '" AND item_key = "' . pSQL($key) . '" AND expires_at <= ' . (int) $now
                );
                return Db::getInstance()->execute(
                    'INSERT IGNORE INTO ' . _DB_PREFIX_ . 'sacp_kv (bucket, item_key, item_value, expires_at) VALUES ("'
                    . pSQL($bucket) . '", "' . pSQL($key) . '", "' . pSQL($value, true) . '", ' . (int) $expiresAt . ')'
                );
            }
            public function delete(string $bucket, string $key): void
            {
                Db::getInstance()->delete('sacp_kv', 'bucket = "' . pSQL($bucket) . '" AND item_key = "' . pSQL($key) . '"');
            }
        };
    }

    private static function catalog(string $currency): object
    {
        return new class($currency) {
            public function __construct(private string $currency)
            {
            }
            public function search(string $query, int $limit, int $offset): array
            {
                $rows = Db::getInstance()->executeS(
                    'SELECT id_product, name, price, active FROM ' . _DB_PREFIX_ . 'product_lang pl
                     INNER JOIN ' . _DB_PREFIX_ . 'product p ON p.id_product = pl.id_product
                     WHERE pl.id_lang = ' . (int) Context::getContext()->language->id . ' AND p.active = 1 AND pl.name LIKE "%' . pSQL($query) . '%"
                     LIMIT ' . (int) $limit
                );
                return ['items' => array_map([$this, 'map'], $rows ?: [])];
            }
            public function getProduct(string $id): ?array
            {
                $row = Db::getInstance()->getRow(
                    'SELECT p.id_product, pl.name, p.price, p.active FROM ' . _DB_PREFIX_ . 'product p
                     INNER JOIN ' . _DB_PREFIX_ . 'product_lang pl ON pl.id_product = p.id_product
                     WHERE p.id_product = ' . (int) $id . ' AND pl.id_lang = ' . (int) Context::getContext()->language->id
                );
                if (!$row || !(int) $row['active']) {
                    return null;
                }
                return $this->map($row);
            }
            public function quoteShipping(array $items, array $destination): array
            {
                return ['options' => [['method' => 'flat', 'cost' => ['amount' => '0.00', 'currency' => $this->currency]]]];
            }
            private function map(array $row): array
            {
                return [
                    'id' => (string) $row['id_product'],
                    'name' => (string) $row['name'],
                    'price' => ['amount' => number_format((float) $row['price'], 2, '.', ''), 'currency' => $this->currency],
                    'availability' => 'in_stock',
                ];
            }
        };
    }
}
