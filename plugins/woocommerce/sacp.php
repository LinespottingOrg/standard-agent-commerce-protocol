<?php
/**
 * Plugin Name: SACP for WooCommerce
 * Description: SACP (Agentic Trade Standard) discovery, catalog and checkout handoff for WooCommerce. Does not take card payments.
 * Version: 1.3.0
 * Author: Agentic Trade Standard
 * License: Apache-2.0
 * Text Domain: sacp
 * Requires Plugins: woocommerce
 */

declare(strict_types=1);

if (!defined('ABSPATH')) {
    exit;
}

require_once __DIR__ . '/lib/Crypto.php';
require_once __DIR__ . '/lib/Ssrf.php';
require_once __DIR__ . '/lib/Shop.php';

use AgentTradeStandard\Sacp\Crypto;
use AgentTradeStandard\Sacp\Shop;

const SACP_VERSION = '1.3.0';

register_activation_hook(__FILE__, 'sacp_activate');
register_uninstall_hook(__FILE__, 'sacp_uninstall');
add_action('admin_menu', 'sacp_admin_menu');
add_action('admin_init', 'sacp_save_settings');
add_action('rest_api_init', 'sacp_register_routes');
add_action('template_redirect', 'sacp_well_known', 0);
add_action('template_redirect', 'sacp_handoff', 1);
add_action('woocommerce_checkout_create_order', 'sacp_attach_reference', 20, 1);
add_action('woocommerce_checkout_order_processed', 'sacp_mark_confirmed', 20, 1);

function sacp_activate(): void
{
    global $wpdb;
    $table = $wpdb->prefix . 'sacp_kv';
    $charset = $wpdb->get_charset_collate();
    $sql = "CREATE TABLE {$table} (
        bucket varchar(32) NOT NULL,
        item_key varchar(191) NOT NULL,
        item_value longtext NOT NULL,
        expires_at bigint NOT NULL,
        PRIMARY KEY  (bucket, item_key)
    ) {$charset};";
    require_once ABSPATH . 'wp-admin/includes/upgrade.php';
    dbDelta($sql);
    if (!get_option('sacp_shop_private_jwk')) {
        $seed = random_bytes(SODIUM_CRYPTO_SIGN_SEEDBYTES);
        $pair = sodium_crypto_sign_seed_keypair($seed);
        $jwk = [
            'kty' => 'OKP',
            'crv' => 'Ed25519',
            'x' => Crypto::b64url(sodium_crypto_sign_publickey($pair)),
            'd' => Crypto::b64url($seed),
        ];
        add_option('sacp_shop_private_jwk', wp_json_encode($jwk), '', false);
    }
    add_option('sacp_agents', '{}', '', false);
}

function sacp_uninstall(): void
{
    global $wpdb;
    $wpdb->query("DROP TABLE IF EXISTS {$wpdb->prefix}sacp_kv");
    delete_option('sacp_shop_private_jwk');
    delete_option('sacp_agents');
}

function sacp_admin_menu(): void
{
    add_submenu_page(
        'woocommerce',
        __('SACP', 'sacp'),
        __('SACP', 'sacp'),
        'manage_woocommerce',
        'sacp',
        'sacp_render_settings'
    );
}

function sacp_save_settings(): void
{
    if (!isset($_POST['sacp_settings'])) {
        return;
    }
    if (!current_user_can('manage_woocommerce')) {
        wp_die(esc_html__('You cannot change SACP settings.', 'sacp'));
    }
    check_admin_referer('sacp_settings');
    $raw = isset($_POST['sacp_agents']) ? wp_unslash($_POST['sacp_agents']) : '{}';
    $decoded = json_decode(is_string($raw) ? $raw : '{}', true);
    if (!is_array($decoded)) {
        add_settings_error('sacp', 'agents', __('Agent keys must be JSON.', 'sacp'));
        return;
    }
    update_option('sacp_agents', wp_json_encode($decoded), false);
}

function sacp_render_settings(): void
{
    if (!current_user_can('manage_woocommerce')) {
        return;
    }
    $public = Crypto::publicJwk(json_decode((string) get_option('sacp_shop_private_jwk'), true) ?: []);
    echo '<div class="wrap"><h1>' . esc_html__('SACP', 'sacp') . '</h1>';
    settings_errors('sacp');
    echo '<p>' . esc_html__('Checkout is a handoff to the WooCommerce checkout. This plugin does not collect card numbers.', 'sacp') . '</p>';
    echo '<h2>' . esc_html__('Shop public key', 'sacp') . '</h2><pre>' . esc_html(wp_json_encode($public)) . '</pre>';
    echo '<form method="post">';
    wp_nonce_field('sacp_settings');
    echo '<input type="hidden" name="sacp_settings" value="1">';
    echo '<label for="sacp_agents">' . esc_html__('Registered agent keys (JSON map of agent id to {keys: [...]})', 'sacp') . '</label><br>';
    echo '<textarea id="sacp_agents" name="sacp_agents" rows="12" cols="80">' . esc_textarea((string) get_option('sacp_agents', '{}')) . '</textarea>';
    submit_button(__('Save agent keys', 'sacp'));
    echo '</form></div>';
}

function sacp_store(): object
{
    return new class {
        public function get(string $bucket, string $key, int $now): ?string
        {
            global $wpdb;
            $row = $wpdb->get_row($wpdb->prepare(
                "SELECT item_value, expires_at FROM {$wpdb->prefix}sacp_kv WHERE bucket = %s AND item_key = %s",
                $bucket,
                $key
            ));
            if (!$row || (int) $row->expires_at <= $now) {
                return null;
            }
            return (string) $row->item_value;
        }

        public function set(string $bucket, string $key, string $value, int $expiresAt): void
        {
            global $wpdb;
            $wpdb->query($wpdb->prepare(
                "INSERT INTO {$wpdb->prefix}sacp_kv (bucket, item_key, item_value, expires_at) VALUES (%s, %s, %s, %d)
                 ON DUPLICATE KEY UPDATE item_value = VALUES(item_value), expires_at = VALUES(expires_at)",
                $bucket,
                $key,
                $value,
                $expiresAt
            ));
        }

        public function addIfAbsent(string $bucket, string $key, string $value, int $expiresAt, int $now): bool
        {
            global $wpdb;
            $wpdb->query($wpdb->prepare(
                "DELETE FROM {$wpdb->prefix}sacp_kv WHERE bucket = %s AND item_key = %s AND expires_at <= %d",
                $bucket,
                $key,
                $now
            ));
            $wpdb->query($wpdb->prepare(
                "INSERT IGNORE INTO {$wpdb->prefix}sacp_kv (bucket, item_key, item_value, expires_at) VALUES (%s, %s, %s, %d)",
                $bucket,
                $key,
                $value,
                $expiresAt
            ));
            return (int) $wpdb->rows_affected === 1;
        }

        public function delete(string $bucket, string $key): void
        {
            global $wpdb;
            $wpdb->delete($wpdb->prefix . 'sacp_kv', ['bucket' => $bucket, 'item_key' => $key], ['%s', '%s']);
        }
    };
}

function sacp_catalog(): object
{
    return new class {
        public function search(string $query, int $limit, int $offset): array
        {
            $products = wc_get_products([
                'status' => 'publish',
                'limit' => $limit,
                'offset' => $offset,
                's' => $query,
                'orderby' => 'id',
                'order' => 'ASC',
            ]);
            return ['items' => array_map([$this, 'map'], $products)];
        }

        public function getProduct(string $id): ?array
        {
            $product = wc_get_product((int) $id);
            if (!$product || $product->get_status() !== 'publish') {
                return null;
            }
            return $this->map($product);
        }

        public function quoteShipping(array $items, array $destination): array
        {
            $currency = get_woocommerce_currency();
            return ['options' => [[
                'method' => 'flat',
                'carrier' => 'WooCommerce',
                'cost' => ['amount' => '0.00', 'currency' => $currency],
            ]]];
        }

        private function map($product): array
        {
            $currency = get_woocommerce_currency();
            $amount = wc_format_decimal((string) $product->get_price(), 2);
            return [
                'id' => (string) $product->get_id(),
                'name' => wp_strip_all_tags($product->get_name()),
                'price' => ['amount' => $amount === '' ? '0.00' : $amount, 'currency' => $currency],
                'availability' => $product->is_in_stock() ? 'in_stock' : 'out_of_stock',
                'url' => get_permalink($product->get_id()),
            ];
        }
    };
}

function sacp_shop(): Shop
{
    $origin = set_url_scheme(home_url(), 'https');
    $origin = rtrim($origin, '/');
    return new Shop([
        'origin' => $origin,
        'basePath' => '/wp-json/agent-commerce/v1',
        'currency' => function_exists('get_woocommerce_currency') ? get_woocommerce_currency() : 'SEK',
        'merchantName' => get_bloginfo('name'),
        'privateJwk' => json_decode((string) get_option('sacp_shop_private_jwk'), true) ?: [],
        'agents' => json_decode((string) get_option('sacp_agents', '{}'), true) ?: [],
        'checkoutPath' => '/checkout',
    ], sacp_store(), sacp_catalog(), static fn () => time());
}

function sacp_register_routes(): void
{
    $paths = [
        '/catalog/search' => 'POST',
        '/catalog/product/(?P<id>[^/]+)' => 'GET',
        '/shipping/quote' => 'POST',
        '/negotiation/offer' => 'POST',
        '/collection/items' => 'POST',
        '/checkout/prepare' => 'POST',
        '/checkout/(?P<checkout_id>[^/]+)' => 'GET',
        '/checkout/(?P<checkout_id>[^/]+)/confirm' => 'POST',
        '/checkout/(?P<checkout_id>[^/]+)/cancel' => 'POST',
    ];
    foreach ($paths as $route => $method) {
        register_rest_route('agent-commerce/v1', $route, [
            'methods' => $method,
            'callback' => 'sacp_rest',
            'permission_callback' => '__return_true',
        ]);
    }
}

function sacp_rest(WP_REST_Request $request): void
{
    $target = set_url_scheme(home_url('/wp-json' . $request->get_route()), is_ssl() ? 'https' : 'http');
    $headers = [];
    foreach ($request->get_headers() as $name => $values) {
        $headers[$name] = implode(', ', $values);
    }
    $result = sacp_shop()->handle($request->get_method(), $target, $headers, $request->get_body());
    sacp_emit($result);
    exit;
}

function sacp_well_known(): void
{
    $path = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
    if (!in_array($path, ['/.well-known/sacp.json', '/.well-known/sacp', '/.well-known/agent-commerce', '/.well-known/jwks.json'], true)) {
        return;
    }
    $target = set_url_scheme(home_url($path), is_ssl() ? 'https' : 'http');
    sacp_emit(sacp_shop()->handle('GET', $target, [], ''));
    exit;
}

function sacp_handoff(): void
{
    if (!function_exists('WC') || !isset($_GET['sacp'])) {
        return;
    }
    $id = sanitize_text_field(wp_unslash((string) $_GET['sacp']));
    if (preg_match('/^co_[a-f0-9]{32}$/', $id) !== 1) {
        return;
    }
    $raw = sacp_store()->get('checkout', $id, time());
    $checkout = json_decode((string) $raw, true);
    if (!is_array($checkout) || ($checkout['status'] ?? '') !== 'awaiting_human') {
        return;
    }
    if (!WC()->cart) {
        return;
    }
    foreach ($checkout['items'] as $item) {
        WC()->cart->add_to_cart((int) $item['id'], (int) $item['qty']);
    }
    WC()->session->set('sacp_checkout_id', $id);
    wp_safe_redirect(wc_get_checkout_url());
    exit;
}

function sacp_attach_reference($order): void
{
    if (!WC()->session) {
        return;
    }
    $id = WC()->session->get('sacp_checkout_id');
    if (!is_string($id) || $id === '') {
        return;
    }
    $raw = sacp_store()->get('checkout', $id, time());
    $checkout = json_decode((string) $raw, true);
    if (!is_array($checkout['agent_reference'] ?? null)) {
        return;
    }
    $order->update_meta_data('_sacp_checkout_id', $id);
    $order->update_meta_data('_sacp_agent_reference', wp_json_encode($checkout['agent_reference']));
}

function sacp_mark_confirmed($order_id): void
{
    $order = wc_get_order($order_id);
    if (!$order) {
        return;
    }
    $id = (string) $order->get_meta('_sacp_checkout_id');
    if ($id === '') {
        return;
    }
    sacp_shop()->markConfirmed($id, (string) $order->get_order_number());
}

function sacp_emit(array $result): void
{
    status_header((int) $result['status']);
    foreach ($result['headers'] as $name => $value) {
        $line = $name . ': ' . $value;
        if (preg_match('/[\r\n]/', $line) === 1) {
            continue;
        }
        header($line);
    }
    echo $result['body'];
}
