<?php
declare(strict_types=1);

require __DIR__ . '/../src/Crypto.php';
require __DIR__ . '/../src/Ssrf.php';
require __DIR__ . '/../src/MemoryStore.php';
require __DIR__ . '/../src/Shop.php';

use AgentTradeStandard\Sacp\Crypto;
use AgentTradeStandard\Sacp\MemoryStore;
use AgentTradeStandard\Sacp\Shop;
use AgentTradeStandard\Sacp\Ssrf;

$failed = 0;
function check(bool $ok, string $name): void
{
    global $failed;
    if ($ok) {
        echo "ok  $name\n";
        return;
    }
    $failed++;
    echo "FAIL $name\n";
}

$root = dirname(__DIR__, 3);
$vector = json_decode((string) file_get_contents($root . '/spec/examples/example-signed-request.json'), true);
$headers = [];
foreach ($vector['headers'] as $name => $value) {
    $headers[strtolower($name)] = $value;
}
$result = Crypto::verify($vector['method'], $vector['target_uri'], $headers, $vector['body'], 'sacp-1', 1796375000, $vector['agent_public_jwk']);
check(($result['ok'] ?? false) === true, 'prepare vector');

$expired = Crypto::verify($vector['method'], $vector['target_uri'], $headers, $vector['body'], 'sacp-1', 1796375170 + 61, $vector['agent_public_jwk']);
check(($expired['code'] ?? '') === 'signature_expired', 'expired');

$confused = $headers;
$confused['signature-input'] = str_replace('alg="ed25519"', 'alg="ecdsa-p256-sha256"', $confused['signature-input']);
$badAlg = Crypto::verify($vector['method'], $vector['target_uri'], $confused, $vector['body'], 'sacp-1', 1796375000, $vector['agent_public_jwk']);
check(($badAlg['code'] ?? '') === 'signature_invalid', 'alg confusion');

$mac = $headers;
$mac['signature-input'] = str_replace('alg="ed25519"', 'alg="hmac-sha256"', $mac['signature-input']);
$badMac = Crypto::verify($vector['method'], $vector['target_uri'], $mac, $vector['body'], 'sacp-1', 1796375000, $vector['agent_public_jwk']);
check(($badMac['code'] ?? '') === 'signature_invalid', 'hmac rejected');

$webhook = json_decode((string) file_get_contents($root . '/spec/examples/example-signed-webhook.json'), true);
$wh = [];
foreach ($webhook['headers'] as $name => $value) {
    $wh[strtolower($name)] = $value;
}
$whResult = Crypto::verify($webhook['method'], $webhook['target_uri'], $wh, $webhook['body'], 'sacp-webhook-1', 1796375300, $webhook['shop_public_jwk']);
check(($whResult['ok'] ?? false) === true, 'webhook vector');

$seed = random_bytes(SODIUM_CRYPTO_SIGN_SEEDBYTES);
$keypair = sodium_crypto_sign_seed_keypair($seed);
$public = sodium_crypto_sign_publickey($keypair);
$jwk = [
    'kty' => 'OKP',
    'crv' => 'Ed25519',
    'x' => Crypto::b64url($public),
    'd' => Crypto::b64url($seed),
];
$body = '{"items":[{"id":"sku-1042","qty":1}]}';
$signed = Crypto::sign('POST', 'https://shop.example/sacp/v1/checkout/prepare', [
    'content-type' => 'application/json',
    'sacp-agent-id' => 'agent:buyer',
    'idempotency-key' => '"0123456789abcdef"',
], $body, ['@method', '@target-uri', 'content-type', 'content-digest', 'sacp-agent-id', 'idempotency-key'], $jwk, 'sacp-1', 1700000100, 'n-php-round-1');
$round = [
    'content-type' => 'application/json',
    'sacp-agent-id' => 'agent:buyer',
    'idempotency-key' => '"0123456789abcdef"',
    'content-digest' => $signed['content-digest'],
    'signature-input' => $signed['signature-input'],
    'signature' => $signed['signature'],
];
$roundResult = Crypto::verify('POST', 'https://shop.example/sacp/v1/checkout/prepare', $round, $body, 'sacp-1', 1700000100, $jwk);
check(($roundResult['ok'] ?? false) === true, 'php round trip');

foreach (['127.0.0.1', '10.1.2.3', '192.168.1.1', '169.254.169.254', '::1'] as $ip) {
    check(Ssrf::isBlockedAddress($ip) === true, "blocked $ip");
}
check(Ssrf::inspect('https://127.0.0.1/hook')['ok'] === false, 'ssrf literal');
check(Ssrf::inspect('http://shop.example/hook')['ok'] === false, 'ssrf scheme');
check(Ssrf::inspect('https://shop.example/hook')['ok'] === true, 'ssrf public');

$catalog = new class {
    public function search(string $query, int $limit, int $offset): array
    {
        return ['items' => [[
            'id' => 'sku-1042',
            'name' => 'Trail running shoes',
            'price' => ['amount' => '1290.00', 'currency' => 'SEK'],
            'availability' => 'in_stock',
        ]]];
    }
    public function getProduct(string $id): ?array
    {
        return $id === 'sku-1042' ? $this->search('', 1, 0)['items'][0] : null;
    }
    public function quoteShipping(array $items, array $destination): array
    {
        return ['options' => [['method' => 'home-delivery', 'cost' => ['amount' => '59.00', 'currency' => 'SEK']]]];
    }
};
$shop = new Shop([
    'origin' => 'https://shop.example',
    'basePath' => '/sacp/v1',
    'currency' => 'SEK',
    'merchantName' => 'Example',
    'privateJwk' => $jwk,
    'agents' => ['agent:buyer' => ['keys' => [$jwk]]],
    'checkoutPath' => '/checkout',
    'resolve' => static fn () => ['93.184.216.34'],
    'poster' => static function () { },
], new MemoryStore(), $catalog, static fn () => 1700000100);
$prepareBody = json_encode([
    'agent' => ['id' => 'agent:buyer', 'agent_phase' => 'checkout', 'checkout_mode' => 'human_handoff'],
    'items' => [['id' => 'sku-1042', 'qty' => 1]],
    'payment_handoff' => 'swish',
    'webhook' => ['url' => 'https://agent.example/hooks/sacp', 'events' => ['checkout.cancelled']],
]);
$signedPrepare = Crypto::sign('POST', 'https://shop.example/sacp/v1/checkout/prepare', [
    'content-type' => 'application/json',
    'sacp-agent-id' => 'agent:buyer',
    'sacp-agent-phase' => 'checkout',
    'sacp-checkout-mode' => 'human_handoff',
    'idempotency-key' => '"idem-php-prepare-1"',
], $prepareBody, ['@method', '@target-uri', 'content-type', 'content-digest', 'sacp-agent-id', 'idempotency-key'], $jwk, 'sacp-1', 1700000100, 'n-php-prepare-1');
$prepared = $shop->handle('POST', 'https://shop.example/sacp/v1/checkout/prepare', [
    'content-type' => 'application/json',
    'sacp-agent-id' => 'agent:buyer',
    'sacp-agent-phase' => 'checkout',
    'sacp-checkout-mode' => 'human_handoff',
    'idempotency-key' => '"idem-php-prepare-1"',
    'content-digest' => $signedPrepare['content-digest'],
    'signature-input' => $signedPrepare['signature-input'],
    'signature' => $signedPrepare['signature'],
], $prepareBody);
$parsedPrepare = json_decode($prepared['body'], true);
check(($prepared['status'] ?? 0) === 200, 'php prepare status');
check(($parsedPrepare['status'] ?? '') === 'awaiting_human', 'php handoff status');
check(str_starts_with($parsedPrepare['handoff']['url'] ?? '', 'https://shop.example/checkout?sacp=co_'), 'php handoff url');
check(isset($parsedPrepare['agent_reference']['ref']), 'php agent reference');
foreach ([-3, 0, 1001, 2] as $n => $qty) {
    $collected = $shop->handle('POST', 'https://shop.example/sacp/v1/collection/items', [
        'content-type' => 'application/json',
        'sacp-agent-id' => 'agent:buyer',
        'sacp-agent-phase' => 'shopping',
        'idempotency-key' => '"idem-php-collection-' . $n . '"',
    ], (string) json_encode(['items' => [['id' => 'sku-1042', 'qty' => $qty]]]));
    $expected = $qty === 2 ? 200 : 422;
    check(($collected['status'] ?? 0) === $expected, "php collection qty $qty");
}
$private = $shop->handle('POST', 'https://shop.example/sacp/v1/checkout/prepare', [
    'content-type' => 'application/json',
    'sacp-agent-id' => 'agent:buyer',
    'sacp-agent-phase' => 'checkout',
    'sacp-checkout-mode' => 'human_handoff',
    'idempotency-key' => '"idem-php-prepare-2"',
], json_encode(['webhook' => ['url' => 'https://127.0.0.1/hook'], 'items' => [['id' => 'sku-1042', 'qty' => 1]]]));
check(($private['status'] ?? 0) === 401, 'php unsigned checkout rejected');

$events = [];
$flowShop = new Shop([
    'origin' => 'https://shop.example',
    'basePath' => '/sacp/v1',
    'currency' => 'SEK',
    'merchantName' => 'Example',
    'privateJwk' => $jwk,
    'agents' => ['agent:buyer' => ['keys' => [$jwk]]],
    'checkoutPath' => '/checkout',
    'resolve' => static fn () => ['93.184.216.34'],
    'poster' => static function (string $url, string $address, string $body) use (&$events): void {
        $events[] = json_decode($body, true)['type'] ?? '';
    },
], new MemoryStore(), $catalog, static fn () => 1700000100);
$call = static function (string $method, string $path, string $body, array $extra, string $nonce) use ($flowShop, $jwk): array {
    $target = 'https://shop.example/sacp/v1' . $path;
    $headers = ['sacp-agent-id' => 'agent:buyer', 'sacp-agent-phase' => 'checkout'] + $extra;
    $components = ['@method', '@target-uri', 'sacp-agent-id'];
    if ($body !== '') {
        $headers['content-type'] = 'application/json';
        array_push($components, 'content-type', 'content-digest');
    }
    if (isset($headers['idempotency-key'])) {
        $components[] = 'idempotency-key';
    }
    $signed = Crypto::sign($method, $target, $headers, $body, $components, $jwk, 'sacp-1', 1700000100, $nonce);
    if ($body !== '') {
        $headers['content-digest'] = $signed['content-digest'];
    }
    $headers['signature-input'] = $signed['signature-input'];
    $headers['signature'] = $signed['signature'];
    $response = $flowShop->handle($method, $target, $headers, $body);
    return [$response['status'] ?? 0, json_decode($response['body'] ?? '', true) ?? []];
};
$flowBody = (string) json_encode([
    'agent' => ['id' => 'agent:buyer', 'agent_phase' => 'checkout', 'checkout_mode' => 'human_handoff'],
    'items' => [['id' => 'sku-1042', 'qty' => 1]],
    'payment_handoff' => 'swish',
    'webhook' => ['url' => 'https://agent.example/hooks/sacp', 'events' => ['checkout.confirmed', 'checkout.cancelled']],
]);
$handoff = ['sacp-checkout-mode' => 'human_handoff'];
[, $first] = $call('POST', '/checkout/prepare', $flowBody, $handoff + ['idempotency-key' => '"idem-php-readback-1"'], 'n-php-readback-1');
[$readStatus, $read] = $call('GET', '/checkout/' . ($first['checkout_id'] ?? ''), '', [], 'n-php-readback-2');
check($readStatus === 200 && ($read['status'] ?? '') === 'awaiting_human', 'php checkout read back');
$confirmed = $flowShop->markConfirmed((string) ($first['checkout_id'] ?? ''), 'order-1001');
check(($confirmed['status'] ?? '') === 'confirmed', 'php checkout confirmed');
[$orderStatus, $order] = $call('GET', '/checkout/' . ($first['checkout_id'] ?? ''), '', [], 'n-php-readback-3');
check($orderStatus === 200 && ($order['order']['order_id'] ?? '') === 'order-1001', 'php confirmed order read back');
[, $second] = $call('POST', '/checkout/prepare', $flowBody, $handoff + ['idempotency-key' => '"idem-php-readback-2"'], 'n-php-readback-4');
[$cancelStatus, $cancelled] = $call('POST', '/checkout/' . ($second['checkout_id'] ?? '') . '/cancel', '{"reason":"plans changed"}', $handoff + ['idempotency-key' => '"idem-php-readback-3"'], 'n-php-readback-5');
check($cancelStatus === 200 && ($cancelled['status'] ?? '') === 'cancelled', 'php checkout cancelled');
check($events === ['checkout.confirmed', 'checkout.cancelled'], 'php checkout webhooks');

exit($failed === 0 ? 0 : 1);
