<?php
declare(strict_types=1);

namespace AgentTradeStandard\Sacp;

/**
 * Shop profile for human_handoff. Does not take card data and does not create
 * a charged order. markConfirmed() is called by the shop after its own checkout.
 */
final class Shop
{
    private const MAX_BODY = 1048576;
    private const ERRORS = [
        'invalid_request' => [400, 'Invalid request', false],
        'phase_mismatch' => [400, 'Phase mismatch', false],
        'phase_undeclared' => [400, 'Phase undeclared', false],
        'phase_conflict' => [400, 'Phase conflict', false],
        'idempotency_key_missing' => [400, 'Idempotency-Key missing', false],
        'version_unsupported' => [400, 'Version unsupported', false],
        'signature_required' => [401, 'Signature required', false],
        'signature_invalid' => [401, 'Signature invalid', false],
        'signature_expired' => [401, 'Signature expired', true],
        'replay_detected' => [401, 'Replay detected', false],
        'autonomous_not_offered' => [403, 'Autonomous checkout not offered', false],
        'not_found' => [404, 'Not found', false],
        'terms_changed' => [409, 'Terms changed', false],
        'idempotency_in_progress' => [409, 'Idempotency in progress', true],
        'checkout_state_conflict' => [409, 'Checkout state conflict', false],
        'checkout_expired' => [410, 'Checkout expired', false],
        'precondition_failed' => [412, 'Precondition failed', false],
        'payload_too_large' => [413, 'Payload too large', false],
        'unsupported_media_type' => [415, 'Unsupported media type', false],
        'validation_failed' => [422, 'Validation failed', false],
        'idempotency_key_reuse' => [422, 'Idempotency-Key reused', false],
        'precondition_required' => [428, 'Precondition required', false],
        'rate_limited' => [429, 'Rate limited', true],
        'internal_error' => [500, 'Internal error', true],
    ];

    /** @param callable $now */
    public function __construct(
        private array $config,
        private object $store,
        private object $catalog,
        private $now,
    ) {
    }

    /** @param array<string,string|array<int,string>> $headers */
    public function handle(string $method, string $target, array $headers, string $body): array
    {
        $method = strtoupper($method);
        $now = (int) ($this->now)();
        $norm = [];
        $counts = [];
        foreach ($headers as $name => $value) {
            $lower = strtolower((string) $name);
            $text = is_array($value) ? implode(', ', $value) : trim((string) $value);
            $counts[$lower] = ($counts[$lower] ?? 0) + 1;
            $norm[$lower] = $text;
        }
        if (strlen($body) > self::MAX_BODY) {
            return $this->problem('payload_too_large');
        }
        foreach (['signature', 'signature-input', 'content-digest', 'idempotency-key'] as $name) {
            if (($counts[$name] ?? 0) > 1) {
                return $this->problem('invalid_request');
            }
        }
        $path = (string) (parse_url($target, PHP_URL_PATH) ?? '/');
        $route = $this->route($path);
        if ($route === null) {
            return $this->problem('not_found');
        }
        if ($route['name'] === 'discovery' || $route['name'] === 'jwks') {
            if (!in_array($method, ['GET', 'HEAD'], true)) {
                return $this->problem('invalid_request');
            }
            $payload = $route['name'] === 'jwks'
                ? ['keys' => [Crypto::publicJwk($this->config['privateJwk'])]]
                : $this->discovery();
            $response = $this->ok($payload, ['access-control-allow-origin' => '*', 'cache-control' => 'public, max-age=300']);
            if ($method === 'HEAD') {
                $response['body'] = '';
            }
            return $response;
        }
        if (isset($norm['sacp-version']) && !in_array($norm['sacp-version'], ['1.0', '1.1', '1.2', '1.3'], true)) {
            return $this->problem('version_unsupported', ['supported_versions' => ['1.0', '1.1', '1.2', '1.3']]);
        }
        $data = null;
        if ($method === 'POST') {
            if (!preg_match('#^application/json(?:\s*;\s*charset=utf-8)?$#i', $norm['content-type'] ?? '')) {
                return $this->problem('unsupported_media_type');
            }
            $data = json_decode($body, true);
            if (!is_array($data) || array_is_list($data)) {
                return $this->problem('invalid_request');
            }
            if ($this->forbidden($data)) {
                return $this->problem('validation_failed', ['errors' => [['pointer' => '/', 'detail' => 'The body contains a field this profile does not accept.']]]);
            }
        } elseif (!in_array($method, ['GET', 'HEAD'], true)) {
            return $this->problem('invalid_request');
        }
        $phase = $this->phase($norm, $data);
        if (isset($phase['error'])) {
            return $phase['error'];
        }
        $checkoutRoute = str_starts_with($route['name'], 'checkout/');
        if ($checkoutRoute && $phase['phase'] !== 'checkout') {
            return $this->problem('phase_mismatch', ['declared' => $phase['phase'], 'required' => 'checkout', 'path' => $path]);
        }
        if (!$checkoutRoute && $phase['phase'] !== 'shopping') {
            return $this->problem('phase_mismatch', ['declared' => $phase['phase'], 'required' => 'shopping', 'path' => $path]);
        }
        $keyid = null;
        if ($phase['phase'] === 'checkout' || isset($norm['signature'])) {
            if (!isset($norm['signature'], $norm['signature-input'])) {
                return $this->problem('signature_required', [], ['accept-signature' => 'alg="ed25519";alg="ecdsa-p256-sha256";tag="sacp-1"']);
            }
            $jwk = $this->agentKey($phase['id'], $this->keyId($norm['signature-input']));
            if ($jwk === null) {
                return $this->problem('signature_invalid');
            }
            $verified = Crypto::verify($method, $target, $norm, $body, Crypto::REQUEST_TAG, $now, $jwk);
            if (($verified['ok'] ?? false) !== true) {
                return $this->problem($verified['code'] ?? 'signature_invalid');
            }
            if (!$this->store->addIfAbsent('nonce', $verified['keyid'] . ':' . $verified['nonce'], '1', $verified['expires'] + Crypto::MAX_SKEW, $now)) {
                return $this->problem('replay_detected');
            }
            $keyid = $verified['keyid'];
        }
        $limit = $this->rateLimit($phase['id'], $phase['phase'], $now);
        if ($limit['limited']) {
            return $this->problem('rate_limited', ['retry_after_seconds' => $limit['reset']], ['retry-after' => (string) $limit['reset']]);
        }
        $run = fn () => $this->dispatch($method, $route, $data, $phase, $keyid, $now, $norm);
        if (!empty($route['idempotent'])) {
            return $this->idempotent($phase['id'], $method, $path, $body, $norm, $now, $run);
        }
        return $run();
    }

    public function markConfirmed(string $checkoutId, string $orderId): ?array
    {
        $now = (int) ($this->now)();
        $raw = $this->store->get('checkout', $checkoutId, $now + 86400 * 30);
        if ($raw === null) {
            return null;
        }
        $checkout = json_decode($raw, true);
        if (!is_array($checkout) || $checkout['status'] === 'confirmed') {
            return is_array($checkout) ? $checkout : null;
        }
        if ($checkout['status'] !== 'awaiting_human') {
            return null;
        }
        $checkout['status'] = 'confirmed';
        $checkout['order'] = [
            'order_id' => $orderId,
            'confirmed_at' => gmdate('Y-m-d\TH:i:s\Z', $now),
            'agent_reference' => $checkout['agent_reference'],
        ];
        $this->store->set('checkout', $checkoutId, json_encode($checkout), $now + 86400 * 30);
        $this->deliver($checkout, 'checkout.confirmed', $now);
        return $checkout;
    }

    public function discovery(): array
    {
        $base = $this->config['basePath'];
        return [
            'protocol' => 'sacp',
            'version' => '1.3.0-draft',
            'name' => $this->config['name'] ?? $this->identity()['publicName'],
            'capabilities' => ['catalog.search', 'catalog.product', 'shipping.quote', 'negotiation.offer', 'collection.items', 'checkout.handoff', 'checkout.status', 'terms.binding', 'agent.lane', 'rest.profile'],
            'endpoints' => [
                'catalog_search' => $base . '/catalog/search',
                'catalog_product' => $base . '/catalog/product/{id}',
                'shipping_quote' => $base . '/shipping/quote',
                'negotiation_offer' => $base . '/negotiation/offer',
                'collection_items' => $base . '/collection/items',
                'checkout_prepare' => $base . '/checkout/prepare',
                'checkout_status' => $base . '/checkout/{checkout_id}',
                'checkout_cancel' => $base . '/checkout/{checkout_id}/cancel',
                'jwks' => '/.well-known/jwks.json',
            ],
            'payment_handoff' => $this->config['paymentHandoff'] ?? ['swish', 'iban', 'card', 'crypto'],
            'extensions' => [
                'rest' => [
                    'profile' => '1.3',
                    'level' => 'rest-checkout',
                    'webhooks' => true,
                    'signature' => ['algorithms' => ['ed25519', 'ecdsa-p256-sha256'], 'required_for' => ['checkout'], 'max_clock_skew_seconds' => 60, 'max_validity_seconds' => 300],
                ],
            ],
        ];
    }

    /** @return array{publicName:string,site:string} */
    private function identity(): array
    {
        static $cached = null;
        if (is_array($cached)) {
            return $cached;
        }
        $fallback = [
            'publicName' => 'Agentic Trade Standard',
            'site' => 'https://agentictradestandard.org',
        ];
        $dir = __DIR__;
        for ($i = 0; $i < 6; $i++) {
            $candidate = $dir . '/sacp.identity.json';
            if (is_file($candidate)) {
                $parsed = json_decode((string) file_get_contents($candidate), true);
                if (is_array($parsed)) {
                    $name = $parsed['publicName'] ?? '';
                    $site = $parsed['site'] ?? '';
                    $cached = [
                        'publicName' => is_string($name) && $name !== '' ? $name : $fallback['publicName'],
                        'site' => is_string($site) && $site !== '' ? rtrim($site, '/') : $fallback['site'],
                    ];
                    return $cached;
                }
            }
            $parent = dirname($dir);
            if ($parent === $dir) {
                break;
            }
            $dir = $parent;
        }
        $cached = $fallback;
        return $cached;
    }

    private function dispatch(string $method, array $route, ?array $data, array $phase, ?string $keyid, int $now, array $headers): array
    {
        return match ($route['name']) {
            'catalog/search' => $this->search($data ?? []),
            'catalog/product' => $this->product($route['id']),
            'shipping/quote' => $this->shipping($data ?? []),
            'negotiation/offer' => $this->offer($data ?? []),
            'collection/items' => $this->collection($data ?? [], $phase, $now),
            'checkout/prepare' => $this->prepare($data ?? [], $phase, (string) $keyid, $now),
            'checkout/status' => $this->status($route['id'], $phase, $now, $headers),
            'checkout/confirm' => $this->confirm($route['id'], $phase, $now, $headers),
            'checkout/cancel' => $this->cancel($route['id'], $phase, $now),
            default => $this->problem('not_found'),
        };
    }

    private function search(array $data): array
    {
        $limit = $data['limit'] ?? 20;
        if (!is_int($limit) || $limit < 1 || $limit > 100) {
            return $this->problem('validation_failed', ['errors' => [['pointer' => '/limit', 'detail' => 'limit must be from 1 to 100.']]]);
        }
        $page = $this->catalog->search((string) ($data['query'] ?? ''), $limit, 0);
        return $this->ok(['items' => $page['items'], 'next_cursor' => null]);
    }

    private function product(string $id): array
    {
        $product = $this->catalog->getProduct($id);
        return $product === null ? $this->problem('not_found') : $this->ok($product);
    }

    private function shipping(array $data): array
    {
        $country = $data['destination']['country'] ?? '';
        if (!is_string($country) || preg_match('/^[A-Z]{2}$/', $country) !== 1) {
            return $this->problem('validation_failed', ['errors' => [['pointer' => '/destination/country', 'detail' => 'Country must be ISO 3166-1 alpha-2.']]]);
        }
        $quote = $this->catalog->quoteShipping($data['items'] ?? [], $data['destination']);
        return $this->ok(['options' => $quote['options']]);
    }

    private function offer(array $data): array
    {
        $product = $this->catalog->getProduct((string) ($data['item']['id'] ?? ''));
        if ($product === null) {
            return $this->problem('not_found');
        }
        $listed = $product['price']['amount'] ?? '';
        $proposed = $data['proposal']['unit_price']['amount'] ?? '';
        if ($proposed === $listed) {
            return $this->ok(['status' => 'accepted']);
        }
        return $this->ok(['status' => 'countered', 'counter' => ['unit_price' => $product['price']]]);
    }

    private function collection(array $data, array $phase, int $now): array
    {
        $items = [];
        $minor = 0;
        foreach ($data['items'] ?? [] as $item) {
            $product = $this->catalog->getProduct((string) ($item['id'] ?? ''));
            if ($product === null) {
                return $this->problem('not_found');
            }
            $qty = (int) ($item['qty'] ?? 0);
            $unit = $this->minor($product['price']['amount']);
            if ($unit === null || $qty < 1 || $qty > 1000) {
                return $this->problem('validation_failed', ['errors' => [['pointer' => '/items', 'detail' => 'Item is not valid.']]]);
            }
            $minor += $unit * $qty;
            $items[] = ['id' => $item['id'], 'qty' => $qty, 'unit_price' => $product['price']];
        }
        $id = 'col_' . bin2hex(random_bytes(8));
        $this->store->set('collection', $id, json_encode(['agent_id' => $phase['id'], 'items' => $data['items']]), $now + 86400);
        return $this->ok([
            'collection_id' => $id,
            'items' => $items,
            'subtotal' => ['amount' => $this->major($minor), 'currency' => $this->config['currency'] ?? 'SEK'],
        ]);
    }

    private function prepare(array $data, array $phase, string $keyid, int $now): array
    {
        if (($phase['mode'] ?? '') !== 'human_handoff') {
            return $this->problem('autonomous_not_offered');
        }
        $allowed = $this->config['paymentHandoff'] ?? ['swish', 'iban', 'card', 'crypto'];
        if (isset($data['payment_handoff']) && !in_array($data['payment_handoff'], $allowed, true)) {
            return $this->problem('validation_failed', ['errors' => [['pointer' => '/payment_handoff', 'detail' => 'The handoff name is not offered.']]]);
        }
        if (isset($data['webhook']['url'])) {
            $inspected = Ssrf::inspect((string) $data['webhook']['url']);
            if ($inspected['ok'] !== true) {
                return $this->problem('validation_failed', ['errors' => [['pointer' => '/webhook/url', 'detail' => 'Webhook URL is not a public https address.']]]);
            }
        }
        $lines = [];
        $subtotal = 0;
        foreach ($data['items'] ?? [] as $item) {
            $product = $this->catalog->getProduct((string) ($item['id'] ?? ''));
            if ($product === null) {
                return $this->problem('not_found');
            }
            if (($product['availability'] ?? '') === 'out_of_stock') {
                return $this->problem('validation_failed', ['errors' => [['pointer' => '/items', 'detail' => 'The item is out of stock.']]]);
            }
            $qty = (int) ($item['qty'] ?? 0);
            $unit = $this->minor($product['price']['amount'] ?? '');
            if ($unit === null || $qty < 1 || $qty > 1000) {
                return $this->problem('validation_failed', ['errors' => [['pointer' => '/items', 'detail' => 'Quantity or price is not valid.']]]);
            }
            $line = $unit * $qty;
            $subtotal += $line;
            $lines[] = [
                'id' => $product['id'],
                'name' => $product['name'],
                'qty' => $qty,
                'unit_price' => $this->major($unit),
                'line_total' => $this->major($line),
                'availability' => ($product['availability'] ?? '') === 'preorder' ? 'backorder' : 'in_stock',
            ];
        }
        if ($lines === []) {
            return $this->problem('validation_failed', ['errors' => [['pointer' => '/items', 'detail' => 'At least one item is required.']]]);
        }
        $ship = 0;
        $method = 'collect';
        if (isset($data['shipping'])) {
            $quote = $this->catalog->quoteShipping($data['items'], $data['shipping']['destination'] ?? []);
            $option = $quote['options'][0] ?? null;
            if ($option === null) {
                return $this->problem('validation_failed', ['errors' => [['pointer' => '/shipping', 'detail' => 'No shipping option.']]]);
            }
            $ship = $this->minor($option['cost']['amount']) ?? 0;
            $method = $option['method'];
        }
        $origin = $this->config['origin'];
        $currency = $this->config['currency'] ?? 'SEK';
        $snapshot = [
            'sacp_terms_version' => '1.1',
            'quote_id' => 'q_' . bin2hex(random_bytes(8)),
            'merchant' => ['id' => (string) parse_url($origin, PHP_URL_HOST), 'name' => $this->config['merchantName'] ?? (string) parse_url($origin, PHP_URL_HOST), 'origin' => $origin],
            'items' => $lines,
            'currency' => $currency,
            'subtotal' => $this->major($subtotal),
            'taxes' => [],
            'shipping' => ['method' => $method, 'cost' => $this->major($ship)],
            'total' => $this->major($subtotal + $ship),
            'valid_from' => gmdate('Y-m-d\TH:i:s\Z', $now),
            'valid_until' => gmdate('Y-m-d\TH:i:s\Z', $now + 900),
        ];
        $termsHash = 'sha256:' . hash('sha256', $this->jcs($snapshot));
        if (isset($data['approved_terms']['terms_hash']) && $data['approved_terms']['terms_hash'] !== $termsHash) {
            return $this->problem('terms_changed', [
                'approved_terms_hash' => $data['approved_terms']['terms_hash'],
                'current_terms_hash' => $termsHash,
                'within_tolerance' => false,
                'reconfirm_required' => true,
                'current_terms' => $snapshot,
            ]);
        }
        $checkoutId = 'co_' . bin2hex(random_bytes(16));
        $mandate = $this->mandateId($data['authority'] ?? null);
        $reference = [
            'key_id' => $keyid,
            'checkout_id' => $checkoutId,
            'ref' => $keyid . '/' . ($mandate ?? '-') . '/' . $checkoutId,
        ];
        if ($mandate !== null) {
            $reference = ['key_id' => $keyid, 'mandate_id' => $mandate, 'checkout_id' => $checkoutId, 'ref' => $reference['ref']];
        }
        $handoffType = $data['payment_handoff'] ?? $allowed[0];
        $url = $origin . ($this->config['checkoutPath'] ?? '/checkout') . '?sacp=' . rawurlencode($checkoutId);
        $checkout = [
            'checkout_id' => $checkoutId,
            'agent_id' => $phase['id'],
            'status' => 'awaiting_human',
            'created_at' => gmdate('Y-m-d\TH:i:s\Z', $now),
            'expires_at' => $snapshot['valid_until'],
            'terms_hash' => $termsHash,
            'items' => $data['items'],
            'webhook' => $data['webhook'] ?? null,
            'agent_reference' => $reference,
            'handoff' => ['type' => $handoffType, 'url' => $url, 'expires_at' => $snapshot['valid_until']],
        ];
        $this->store->set('checkout', $checkoutId, json_encode($checkout), $now + 86400 * 30);
        return $this->ok($this->publicCheckout($checkout), ['etag' => $this->etag($checkout)]);
    }

    private function status(string $id, array $phase, int $now, array $headers): array
    {
        $checkout = $this->load($id, $phase['id'], $now);
        if ($checkout === null) {
            return $this->problem('not_found');
        }
        $tag = $this->etag($checkout);
        if (($headers['if-none-match'] ?? '') === $tag) {
            return ['status' => 304, 'headers' => $this->baseHeaders(['etag' => $tag]), 'body' => ''];
        }
        return $this->ok($this->publicCheckout($checkout), ['etag' => $tag]);
    }

    private function confirm(string $id, array $phase, int $now, array $headers): array
    {
        if (!isset($headers['if-match'])) {
            return $this->problem('precondition_required');
        }
        $checkout = $this->load($id, $phase['id'], $now);
        if ($checkout === null) {
            return $this->problem('not_found');
        }
        if ($headers['if-match'] !== $this->etag($checkout)) {
            return $this->problem('precondition_failed');
        }
        if ($checkout['status'] === 'expired') {
            return $this->problem('checkout_expired');
        }
        return $this->problem('checkout_state_conflict');
    }

    private function cancel(string $id, array $phase, int $now): array
    {
        $checkout = $this->load($id, $phase['id'], $now);
        if ($checkout === null) {
            return $this->problem('not_found');
        }
        if ($checkout['status'] !== 'awaiting_human') {
            return $this->problem('checkout_state_conflict');
        }
        $checkout['status'] = 'cancelled';
        $this->store->set('checkout', $id, json_encode($checkout), $now + 86400 * 30);
        $this->deliver($checkout, 'checkout.cancelled', $now);
        return $this->ok($this->publicCheckout($checkout), ['etag' => $this->etag($checkout)]);
    }

    private function load(string $id, string $agentId, int $now): ?array
    {
        $raw = $this->store->get('checkout', $id, $now + 86400 * 30);
        if ($raw === null) {
            return null;
        }
        $checkout = json_decode($raw, true);
        if (!is_array($checkout) || ($checkout['agent_id'] ?? '') !== $agentId) {
            return null;
        }
        if ($checkout['status'] === 'awaiting_human' && strtotime($checkout['expires_at'] . ' UTC') <= $now) {
            $checkout['status'] = 'expired';
            $this->store->set('checkout', $id, json_encode($checkout), $now + 86400 * 30);
        }
        return $checkout;
    }

    private function publicCheckout(array $checkout): array
    {
        $body = [
            'checkout_id' => $checkout['checkout_id'],
            'status' => $checkout['status'],
            'created_at' => $checkout['created_at'],
            'expires_at' => $checkout['expires_at'],
            'terms_hash' => $checkout['terms_hash'],
            'agent_reference' => $checkout['agent_reference'],
        ];
        if ($checkout['status'] === 'awaiting_human') {
            $body['handoff'] = $checkout['handoff'];
            $body['terms_check'] = ['status' => 'match', 'terms_hash' => $checkout['terms_hash']];
        }
        if ($checkout['status'] === 'confirmed' && isset($checkout['order'])) {
            $body['order'] = $checkout['order'];
        }
        return $body;
    }

    private function deliver(array $checkout, string $type, int $now): void
    {
        $hook = $checkout['webhook'] ?? null;
        if (!is_array($hook) || !in_array($type, $hook['events'] ?? [], true)) {
            return;
        }
        $inspected = Ssrf::inspect((string) ($hook['url'] ?? ''));
        if ($inspected['ok'] !== true) {
            return;
        }
        $records = $this->resolve((string) $inspected['host']);
        foreach ($records as $address) {
            if (Ssrf::isBlockedAddress($address)) {
                return;
            }
        }
        if ($records === []) {
            return;
        }
        $eventId = 'evt_' . bin2hex(random_bytes(8));
        $event = [
            'id' => $eventId,
            'type' => $type,
            'created' => gmdate('Y-m-d\TH:i:s\Z', $now),
            'checkout_id' => $checkout['checkout_id'],
            'agent_reference' => $checkout['agent_reference'],
            'data' => ['checkout' => $this->publicCheckout($checkout)],
        ];
        $body = json_encode($event);
        if ($body === false) {
            return;
        }
        $signed = Crypto::sign('POST', $inspected['url'], [
            'content-type' => 'application/json',
            'sacp-webhook-id' => $eventId,
        ], $body, ['@method', '@target-uri', 'content-type', 'content-digest', 'sacp-webhook-id'], $this->config['privateJwk'], Crypto::WEBHOOK_TAG, $now, 'w-' . bin2hex(random_bytes(8)), 'sacpwh');
        $this->postPinned($inspected['url'], $records[0], $body, [
            'content-type: application/json',
            'content-digest: ' . $signed['content-digest'],
            'signature-input: ' . $signed['signature-input'],
            'signature: ' . $signed['signature'],
            'sacp-webhook-id: ' . $eventId,
            'user-agent: sacp-shop-php/1.3',
        ]);
    }

    /** @return list<string> */
    private function resolve(string $host): array
    {
        if (isset($this->config['resolve']) && is_callable($this->config['resolve'])) {
            return ($this->config['resolve'])($host);
        }
        if (filter_var($host, FILTER_VALIDATE_IP)) {
            return [$host];
        }
        $records = @dns_get_record($host, DNS_A + DNS_AAAA);
        if (!is_array($records)) {
            return [];
        }
        $out = [];
        foreach ($records as $record) {
            if (isset($record['ip'])) {
                $out[] = $record['ip'];
            }
            if (isset($record['ipv6'])) {
                $out[] = $record['ipv6'];
            }
        }
        return $out;
    }

    /** @param list<string> $headers */
    private function postPinned(string $url, string $address, string $body, array $headers): void
    {
        if (isset($this->config['poster']) && is_callable($this->config['poster'])) {
            ($this->config['poster'])($url, $address, $body, $headers);
            return;
        }
        $parts = parse_url($url);
        $host = $parts['host'] ?? '';
        $path = ($parts['path'] ?? '/') . (isset($parts['query']) ? '?' . $parts['query'] : '');
        $context = stream_context_create([
            'ssl' => [
                'peer_name' => $host,
                'verify_peer' => true,
                'verify_peer_name' => true,
                'SNI_enabled' => true,
            ],
        ]);
        $port = isset($parts['port']) ? (int) $parts['port'] : 443;
        $endpoint = str_contains($address, ':') ? '[' . $address . ']' : $address;
        $stream = @stream_socket_client('ssl://' . $endpoint . ':' . $port, $errno, $errstr, 8, STREAM_CLIENT_CONNECT, $context);
        if ($stream === false) {
            return;
        }
        stream_set_timeout($stream, 8);
        $request = "POST {$path} HTTP/1.1\r\nHost: {$host}\r\nConnection: close\r\nContent-Length: " . strlen($body) . "\r\n" . implode("\r\n", $headers) . "\r\n\r\n" . $body;
        fwrite($stream, $request);
        $status = fgets($stream);
        if (is_string($status) && preg_match('/\s3\d\d\s/', $status) === 1) {
            fclose($stream);
            return;
        }
        fclose($stream);
    }

    private function idempotent(string $agentId, string $method, string $path, string $body, array $headers, int $now, \Closure $run): array
    {
        $header = $headers['idempotency-key'] ?? '';
        if ($header === '') {
            return $this->problem('idempotency_key_missing');
        }
        if (preg_match('/^"([A-Za-z0-9._~-]{16,255})"$/', $header, $match) !== 1) {
            return $this->problem('invalid_request', ['detail' => 'Idempotency-Key must be a quoted token of 16 to 255 characters.']);
        }
        $fp = hash('sha256', $method . "\n" . $path . "\n" . $body);
        $key = $agentId . ':' . $match[1];
        $existing = $this->store->get('idem', $key, $now);
        if ($existing !== null) {
            $saved = json_decode($existing, true);
            if (($saved['fingerprint'] ?? '') !== $fp) {
                return $this->problem('idempotency_key_reuse');
            }
            if (($saved['status'] ?? '') === 'inflight') {
                return $this->problem('idempotency_in_progress', ['retry_after_seconds' => 1], ['retry-after' => '1']);
            }
            $saved['response']['headers']['idempotent-replayed'] = 'true';
            return $saved['response'];
        }
        if (!$this->store->addIfAbsent('idem', $key, json_encode(['fingerprint' => $fp, 'status' => 'inflight']), $now + 86400, $now)) {
            return $this->problem('idempotency_in_progress', ['retry_after_seconds' => 1], ['retry-after' => '1']);
        }
        $response = $run();
        if ($response['status'] >= 500) {
            $this->store->delete('idem', $key);
            return $response;
        }
        $this->store->set('idem', $key, json_encode(['fingerprint' => $fp, 'status' => 'done', 'response' => $response]), $now + 86400);
        return $response;
    }

    private function rateLimit(string $agentId, string $phase, int $now): array
    {
        $quota = $phase === 'checkout' ? 10 : 60;
        $slot = intdiv($now, 60);
        $key = $phase . ':' . $agentId . ':' . $slot;
        $current = (int) ($this->store->get('rate', $key, $now) ?? '0');
        if ($current >= $quota) {
            return ['limited' => true, 'reset' => 60 - ($now % 60)];
        }
        $this->store->set('rate', $key, (string) ($current + 1), ($slot + 1) * 60);
        return ['limited' => false, 'reset' => 60 - ($now % 60)];
    }

    private function route(string $path): ?array
    {
        if (in_array($path, ['/.well-known/sacp.json', '/.well-known/sacp', '/.well-known/agent-commerce'], true)) {
            return ['name' => 'discovery'];
        }
        if ($path === '/.well-known/jwks.json') {
            return ['name' => 'jwks'];
        }
        $base = $this->config['basePath'];
        if (!str_starts_with($path, $base)) {
            return null;
        }
        $rest = trim(substr($path, strlen($base)), '/');
        return match (true) {
            $rest === 'catalog/search' => ['name' => 'catalog/search'],
            (bool) preg_match('#^catalog/product/([^/]+)$#', $rest, $m) => ['name' => 'catalog/product', 'id' => rawurldecode($m[1])],
            $rest === 'shipping/quote' => ['name' => 'shipping/quote'],
            $rest === 'negotiation/offer' => ['name' => 'negotiation/offer'],
            $rest === 'collection/items' => ['name' => 'collection/items', 'idempotent' => true],
            $rest === 'checkout/prepare' => ['name' => 'checkout/prepare', 'idempotent' => true],
            (bool) preg_match('#^checkout/([^/]+)$#', $rest, $m) => ['name' => 'checkout/status', 'id' => $m[1]],
            (bool) preg_match('#^checkout/([^/]+)/confirm$#', $rest, $m) => ['name' => 'checkout/confirm', 'id' => $m[1], 'idempotent' => true],
            (bool) preg_match('#^checkout/([^/]+)/cancel$#', $rest, $m) => ['name' => 'checkout/cancel', 'id' => $m[1], 'idempotent' => true],
            default => null,
        };
    }

    private function phase(array $headers, ?array $data): array
    {
        $body = is_array($data['agent'] ?? null) ? $data['agent'] : [];
        $phase = $headers['sacp-agent-phase'] ?? ($body['agent_phase'] ?? null);
        $id = $headers['sacp-agent-id'] ?? ($body['id'] ?? null);
        $mode = $headers['sacp-checkout-mode'] ?? ($body['checkout_mode'] ?? null);
        if (!is_string($phase) || !is_string($id) || $phase === '' || $id === '') {
            return ['error' => $this->problem('phase_undeclared')];
        }
        if (isset($headers['sacp-agent-phase'], $body['agent_phase']) && $headers['sacp-agent-phase'] !== $body['agent_phase']) {
            return ['error' => $this->problem('phase_conflict')];
        }
        if (!in_array($phase, ['shopping', 'checkout'], true)) {
            return ['error' => $this->problem('phase_mismatch')];
        }
        return ['phase' => $phase, 'id' => $id, 'mode' => is_string($mode) ? $mode : null];
    }

    private function agentKey(string $agentId, string $keyid): ?array
    {
        foreach ($this->config['agents'][$agentId]['keys'] ?? [] as $key) {
            $pub = Crypto::publicJwk($key);
            if ($pub !== null && hash_equals($pub['kid'], $keyid)) {
                return $key;
            }
        }
        return null;
    }

    private function keyId(string $input): string
    {
        return preg_match('/(?:^|;)keyid="([^"]+)"/', $input, $match) === 1 ? $match[1] : '';
    }

    private function mandateId(mixed $authority): ?string
    {
        if (!is_array($authority) || !is_string($authority['mandate'] ?? null)) {
            return null;
        }
        $parts = explode('.', $authority['mandate']);
        if (count($parts) !== 3) {
            return null;
        }
        $json = json_decode(Crypto::b64decode($parts[1]), true);
        $id = $json['mandate_id'] ?? null;
        if (!is_string($id) || $id === '' || str_contains($id, '/') || strlen($id) > 64) {
            return null;
        }
        return $id;
    }

    private function forbidden(array $value): bool
    {
        $blocked = ['pan', 'cvv', 'cvc', 'card_number', 'cardnumber', 'private_key', 'password', 'client_secret'];
        foreach ($value as $key => $child) {
            if (in_array(strtolower((string) $key), $blocked, true)) {
                return true;
            }
            if (is_array($child) && $this->forbidden($child)) {
                return true;
            }
        }
        return false;
    }

    private function minor(string $amount): ?int
    {
        if (preg_match('/^(0|[1-9][0-9]*)(?:\.([0-9]{1,2}))?$/', $amount, $match) !== 1) {
            return null;
        }
        $frac = str_pad($match[2] ?? '', 2, '0');
        return (int) ($match[1] . $frac);
    }

    private function major(int $minor): string
    {
        $neg = $minor < 0;
        $value = (string) abs($minor);
        $value = str_pad($value, 3, '0', STR_PAD_LEFT);
        return ($neg ? '-' : '') . substr($value, 0, -2) . '.' . substr($value, -2);
    }

    private function jcs(array $value): string
    {
        $json = json_encode($this->sort($value), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        return $json === false ? '' : $json;
    }

    private function sort(mixed $value): mixed
    {
        if (!is_array($value)) {
            return $value;
        }
        if (array_is_list($value)) {
            return array_map(fn ($item) => $this->sort($item), $value);
        }
        ksort($value);
        foreach ($value as $key => $item) {
            $value[$key] = $this->sort($item);
        }
        return $value;
    }

    private function etag(array $checkout): string
    {
        $version = substr(hash('sha256', $checkout['terms_hash'] . '|' . $checkout['status'] . '|' . $checkout['expires_at']), 0, 16);
        return '"' . $checkout['checkout_id'] . '-' . $version . '"';
    }

    private function problem(string $code, array $extra = [], array $headers = []): array
    {
        [$status, $title, $retryable] = self::ERRORS[$code];
        $body = array_merge([
            'type' => 'https://agenthandelstandard.se/api/#err-' . $code,
            'title' => $title,
            'status' => $status,
            'code' => $code,
            'retryable' => $retryable,
            'trace_id' => bin2hex(random_bytes(8)),
        ], $extra);
        return ['status' => $status, 'headers' => $this->baseHeaders(array_merge(['content-type' => 'application/problem+json'], $headers)), 'body' => json_encode($body)];
    }

    private function ok(array $data, array $headers = []): array
    {
        return ['status' => 200, 'headers' => $this->baseHeaders(array_merge(['content-type' => 'application/json'], $headers)), 'body' => json_encode($data)];
    }

    private function baseHeaders(array $extra): array
    {
        return array_merge([
            'x-content-type-options' => 'nosniff',
            'x-frame-options' => 'DENY',
            'referrer-policy' => 'no-referrer',
            'strict-transport-security' => 'max-age=31536000',
            'cache-control' => 'no-store',
            'sacp-version' => '1.3',
        ], $extra);
    }
}
