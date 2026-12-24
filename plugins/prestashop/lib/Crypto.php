<?php
declare(strict_types=1);

namespace AgentTradeStandard\Sacp;

/** RFC 9421 subset and RFC 7638 thumbprints for SACP 1.3.0-draft. */
final class Crypto
{
    public const REQUEST_TAG = 'sacp-1';
    public const WEBHOOK_TAG = 'sacp-webhook-1';
    public const MAX_VALIDITY = 300;
    public const MAX_SKEW = 60;

    public static function thumbprint(array $jwk): ?string
    {
        if (($jwk['kty'] ?? '') === 'OKP' && ($jwk['crv'] ?? '') === 'Ed25519' && self::b64urlToken($jwk['x'] ?? '')) {
            $canonical = '{"crv":"Ed25519","kty":"OKP","x":"' . $jwk['x'] . '"}';
        } elseif (($jwk['kty'] ?? '') === 'EC' && ($jwk['crv'] ?? '') === 'P-256' && self::b64urlToken($jwk['x'] ?? '') && self::b64urlToken($jwk['y'] ?? '')) {
            $canonical = '{"crv":"P-256","kty":"EC","x":"' . $jwk['x'] . '","y":"' . $jwk['y'] . '"}';
        } else {
            return null;
        }
        return self::b64url(hash('sha256', $canonical, true));
    }

    public static function publicJwk(array $jwk): ?array
    {
        $thumb = self::thumbprint($jwk);
        if ($thumb === null) {
            return null;
        }
        $pub = [
            'kty' => $jwk['kty'],
            'crv' => $jwk['crv'],
            'x' => $jwk['x'],
            'kid' => $thumb,
            'use' => 'sig',
            'alg' => $jwk['kty'] === 'OKP' ? 'EdDSA' : 'ES256',
        ];
        if ($jwk['kty'] === 'EC') {
            $pub['y'] = $jwk['y'];
        }
        return $pub;
    }

    /** Verifier is chosen from the key type. HMAC, none, and a mismatched curve never verify. */
    public static function algForKey(array $jwk, string $sigAlg): ?string
    {
        if (!in_array($sigAlg, ['ed25519', 'ecdsa-p256-sha256'], true)) {
            return null;
        }
        if (str_starts_with(strtolower($sigAlg), 'hmac')) {
            return null;
        }
        if (($jwk['kty'] ?? '') === 'OKP' && ($jwk['crv'] ?? '') === 'Ed25519') {
            if ($sigAlg !== 'ed25519') {
                return null;
            }
            $declared = $jwk['alg'] ?? null;
            if ($declared !== null && !in_array($declared, ['EdDSA', 'ed25519', 'Ed25519'], true)) {
                return null;
            }
            return 'ed25519';
        }
        if (($jwk['kty'] ?? '') === 'EC' && ($jwk['crv'] ?? '') === 'P-256') {
            if ($sigAlg !== 'ecdsa-p256-sha256') {
                return null;
            }
            if (isset($jwk['alg']) && $jwk['alg'] !== 'ES256') {
                return null;
            }
            return 'ecdsa-p256-sha256';
        }
        return null;
    }

    public static function contentDigest(string $body): string
    {
        return 'sha-256=:' . base64_encode(hash('sha256', $body, true)) . ':';
    }

    public static function parseSignatureInput(string $field): ?array
    {
        if (!preg_match('/^([A-Za-z0-9_-]+)=\(([^)]*)\)(;.*)$/', trim($field), $match)) {
            return null;
        }
        $components = [];
        $inner = trim($match[2]);
        if ($inner !== '') {
            foreach (explode(' ', $inner) as $part) {
                if (!preg_match('/^"(@?[a-z0-9-]+)"$/', $part, $name)) {
                    return null;
                }
                $components[] = $name[1];
            }
        }
        if (count($components) !== count(array_unique($components))) {
            return null;
        }
        $params = [];
        $src = $match[3];
        $offset = 0;
        $length = strlen($src);
        while ($offset < $length) {
            if (!preg_match('/;([a-zA-Z0-9_-]+)=("(?:[^"\\\\]|\\\\.)*"|[0-9]+)/', $src, $found, PREG_OFFSET_CAPTURE, $offset)) {
                return null;
            }
            if ($found[0][1] !== $offset) {
                return null;
            }
            $name = $found[1][0];
            $raw = $found[2][0];
            if (isset($params[$name])) {
                return null;
            }
            if (str_starts_with($raw, '"')) {
                $params[$name] = substr($raw, 1, -1);
            } else {
                $params[$name] = (int) $raw;
            }
            $offset += strlen($found[0][0]);
        }
        $quoted = implode(' ', array_map(static fn ($name) => '"' . $name . '"', $components));
        return [
            'label' => $match[1],
            'components' => $components,
            'params' => $params,
            'signatureParams' => '(' . $quoted . ')' . $src,
        ];
    }

    /**
     * @return array{ok:bool,code?:string,keyid?:string,nonce?:string,expires?:int}
     */
    public static function verify(string $method, string $target, array $headers, string $body, string $tag, int $now, array $jwk): array
    {
        $parsed = self::parseSignatureInput($headers['signature-input'] ?? '');
        if ($parsed === null) {
            return ['ok' => false, 'code' => 'signature_invalid'];
        }
        if (!preg_match('/^' . preg_quote($parsed['label'], '/') . '=:([A-Za-z0-9_+\\/=-]+):$/', trim($headers['signature'] ?? ''), $sigMatch)) {
            return ['ok' => false, 'code' => 'signature_invalid'];
        }
        $signature = base64_decode(strtr($sigMatch[1], '-_', '+/'), true);
        if ($signature === false || $signature === '') {
            return ['ok' => false, 'code' => 'signature_invalid'];
        }
        $created = $parsed['params']['created'] ?? null;
        $expires = $parsed['params']['expires'] ?? null;
        $nonce = $parsed['params']['nonce'] ?? null;
        $keyid = $parsed['params']['keyid'] ?? null;
        $alg = $parsed['params']['alg'] ?? null;
        $sigTag = $parsed['params']['tag'] ?? null;
        if (!is_int($created) || !is_int($expires) || !is_string($nonce) || strlen($nonce) < 8 || strlen($nonce) > 128) {
            return ['ok' => false, 'code' => 'signature_invalid'];
        }
        if (!is_string($keyid) || !is_string($alg) || !is_string($sigTag) || $sigTag !== $tag) {
            return ['ok' => false, 'code' => 'signature_invalid'];
        }
        if ($expires < $created || ($expires - $created) > self::MAX_VALIDITY) {
            return ['ok' => false, 'code' => 'signature_expired'];
        }
        if ($now < ($created - self::MAX_SKEW) || $now > ($expires + self::MAX_SKEW)) {
            return ['ok' => false, 'code' => 'signature_expired'];
        }
        $resolved = self::algForKey($jwk, $alg);
        $thumb = self::thumbprint($jwk);
        if ($resolved === null || $thumb === null || !hash_equals($thumb, $keyid)) {
            return ['ok' => false, 'code' => 'signature_invalid'];
        }
        if (isset($jwk['kid']) && !hash_equals((string) $jwk['kid'], $keyid)) {
            return ['ok' => false, 'code' => 'signature_invalid'];
        }
        $covered = array_flip($parsed['components']);
        $required = ['@method', '@target-uri'];
        if ($tag === self::REQUEST_TAG) {
            $required[] = 'sacp-agent-id';
        }
        if ($tag === self::WEBHOOK_TAG || $body !== '') {
            $required[] = 'content-type';
            $required[] = 'content-digest';
        }
        if ($tag === self::WEBHOOK_TAG) {
            $required[] = 'sacp-webhook-id';
        }
        if (isset($headers['idempotency-key'])) {
            $required[] = 'idempotency-key';
        }
        if (isset($headers['if-match'])) {
            $required[] = 'if-match';
        }
        foreach (array_unique($required) as $name) {
            if (!isset($covered[$name])) {
                return ['ok' => false, 'code' => 'signature_invalid'];
            }
        }
        if (isset($covered['content-digest']) && !hash_equals(self::contentDigest($body), trim((string) ($headers['content-digest'] ?? '')))) {
            return ['ok' => false, 'code' => 'signature_invalid'];
        }
        $lines = [];
        foreach ($parsed['components'] as $name) {
            if ($name === '@method') {
                $value = strtoupper($method);
            } elseif ($name === '@target-uri') {
                $value = $target;
            } elseif (!isset($headers[$name])) {
                return ['ok' => false, 'code' => 'signature_invalid'];
            } else {
                $value = $headers[$name];
            }
            $lines[] = '"' . $name . '": ' . $value;
        }
        $lines[] = '"@signature-params": ' . $parsed['signatureParams'];
        $base = implode("\n", $lines);
        $ok = $resolved === 'ed25519'
            ? self::verifyEd25519($jwk, $signature, $base)
            : self::verifyP256($jwk, $signature, $base);
        if (!$ok) {
            return ['ok' => false, 'code' => 'signature_invalid'];
        }
        return ['ok' => true, 'keyid' => $keyid, 'nonce' => $nonce, 'expires' => $expires];
    }

    public static function sign(string $method, string $target, array $headers, string $body, array $components, array $privateJwk, string $tag, int $now, string $nonce, string $label = 'sacp1'): array
    {
        $pub = self::publicJwk($privateJwk);
        if ($pub === null || !isset($privateJwk['d'])) {
            throw new \RuntimeException('sign_key');
        }
        $alg = $privateJwk['kty'] === 'OKP' ? 'ed25519' : 'ecdsa-p256-sha256';
        if ($body !== '') {
            $headers['content-digest'] = self::contentDigest($body);
        }
        $params = ';created=' . $now . ';expires=' . ($now + self::MAX_VALIDITY)
            . ';nonce="' . $nonce . '";keyid="' . $pub['kid'] . '";alg="' . $alg . '";tag="' . $tag . '"';
        $quoted = implode(' ', array_map(static fn ($name) => '"' . $name . '"', $components));
        $signatureParams = '(' . $quoted . ')' . $params;
        $lines = [];
        foreach ($components as $name) {
            if ($name === '@method') {
                $value = strtoupper($method);
            } elseif ($name === '@target-uri') {
                $value = $target;
            } else {
                $value = $headers[$name];
            }
            $lines[] = '"' . $name . '": ' . $value;
        }
        $lines[] = '"@signature-params": ' . $signatureParams;
        $base = implode("\n", $lines);
        if ($alg === 'ed25519') {
            $seed = self::b64decode($privateJwk['d']);
            $public = self::b64decode($privateJwk['x']);
            $secret = $seed . $public;
            $raw = sodium_crypto_sign_detached($base, $secret);
        } else {
            throw new \RuntimeException('p256_sign_unsupported');
        }
        return [
            'content-digest' => $headers['content-digest'] ?? null,
            'signature-input' => $label . '=' . $signatureParams,
            'signature' => $label . '=:' . base64_encode($raw) . ':',
        ];
    }

    private static function verifyEd25519(array $jwk, string $signature, string $base): bool
    {
        $public = self::b64decode((string) ($jwk['x'] ?? ''));
        if (strlen($public) !== SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES || strlen($signature) !== SODIUM_CRYPTO_SIGN_BYTES) {
            return false;
        }
        try {
            return sodium_crypto_sign_verify_detached($signature, $base, $public);
        } catch (\SodiumException) {
            return false;
        }
    }

    private static function verifyP256(array $jwk, string $signature, string $base): bool
    {
        if (strlen($signature) !== 64) {
            return false;
        }
        $pem = self::p256Pem($jwk);
        if ($pem === null) {
            return false;
        }
        $key = openssl_pkey_get_public($pem);
        if ($key === false) {
            return false;
        }
        $der = self::ecdsaDer($signature);
        $ok = openssl_verify($base, $der, $key, OPENSSL_ALGO_SHA256);
        return $ok === 1;
    }

    private static function ecdsaDer(string $raw): string
    {
        $r = self::asn1Int(substr($raw, 0, 32));
        $s = self::asn1Int(substr($raw, 32, 32));
        $seq = $r . $s;
        return "\x30" . self::asn1Len(strlen($seq)) . $seq;
    }

    private static function asn1Int(string $bytes): string
    {
        $bytes = ltrim($bytes, "\x00");
        if ($bytes === '') {
            $bytes = "\x00";
        }
        if ((ord($bytes[0]) & 0x80) === 0x80) {
            $bytes = "\x00" . $bytes;
        }
        return "\x02" . self::asn1Len(strlen($bytes)) . $bytes;
    }

    private static function asn1Len(int $len): string
    {
        if ($len < 128) {
            return chr($len);
        }
        return "\x81" . chr($len);
    }

    private static function p256Pem(array $jwk): ?string
    {
        $x = self::b64decode((string) ($jwk['x'] ?? ''));
        $y = self::b64decode((string) ($jwk['y'] ?? ''));
        if (strlen($x) !== 32 || strlen($y) !== 32) {
            return null;
        }
        $point = "\x04" . $x . $y;
        $bit = "\x03" . self::asn1Len(strlen($point) + 1) . "\x00" . $point;
        $oid = "\x06\x07\x2a\x86\x48\xce\x3d\x02\x01" . "\x06\x08\x2a\x86\x48\xce\x3d\x03\x01\x07";
        $alg = "\x30" . self::asn1Len(strlen($oid)) . $oid;
        $spki = "\x30" . self::asn1Len(strlen($alg . $bit)) . $alg . $bit;
        return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($spki), 64, "\n") . "-----END PUBLIC KEY-----\n";
    }

    public static function b64url(string $raw): string
    {
        return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
    }

    public static function b64decode(string $value): string
    {
        $pad = strtr($value, '-_', '+/');
        $pad .= str_repeat('=', (4 - strlen($pad) % 4) % 4);
        $out = base64_decode($pad, true);
        return $out === false ? '' : $out;
    }

    private static function b64urlToken(mixed $value): bool
    {
        return is_string($value) && preg_match('/^[A-Za-z0-9_-]+$/', $value) === 1;
    }
}
