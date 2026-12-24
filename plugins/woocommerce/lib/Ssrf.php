<?php
declare(strict_types=1);

namespace AgentTradeStandard\Sacp;

/** HTTPS webhook address checks. Callers must not follow redirects. */
final class Ssrf
{
    public static function isBlockedAddress(string $ip): bool
    {
        if (str_starts_with(strtolower($ip), '::ffff:')) {
            return self::isBlockedAddress(substr($ip, 7));
        }
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)) {
            $long = ip2long($ip);
            if ($long === false) {
                return true;
            }
            $ranges = [
                ['0.0.0.0', '0.255.255.255'],
                ['10.0.0.0', '10.255.255.255'],
                ['100.64.0.0', '100.127.255.255'],
                ['127.0.0.0', '127.255.255.255'],
                ['169.254.0.0', '169.254.255.255'],
                ['172.16.0.0', '172.31.255.255'],
                ['192.0.0.0', '192.0.0.255'],
                ['192.0.2.0', '192.0.2.255'],
                ['192.168.0.0', '192.168.255.255'],
                ['198.18.0.0', '198.19.255.255'],
                ['198.51.100.0', '198.51.100.255'],
                ['203.0.113.0', '203.0.113.255'],
                ['224.0.0.0', '255.255.255.255'],
            ];
            foreach ($ranges as [$start, $end]) {
                if ($long >= ip2long($start) && $long <= ip2long($end)) {
                    return true;
                }
            }
            return false;
        }
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) {
            $packed = inet_pton($ip);
            if ($packed === false) {
                return true;
            }
            $hex = bin2hex($packed);
            if ($hex === '00000000000000000000000000000000' || $hex === '00000000000000000000000000000001') {
                return true;
            }
            $first = hexdec(substr($hex, 0, 4));
            if (($first & 0xfe00) === 0xfc00) {
                return true;
            }
            if (($first & 0xffc0) === 0xfe80) {
                return true;
            }
            if (($first & 0xff00) === 0xff00) {
                return true;
            }
            return false;
        }
        return true;
    }

    /** @return array{ok:bool,reason?:string,host?:string,url?:string} */
    public static function inspect(string $raw): array
    {
        $parts = parse_url($raw);
        if (!is_array($parts) || ($parts['scheme'] ?? '') !== 'https' || isset($parts['user']) || isset($parts['pass'])) {
            return ['ok' => false, 'reason' => 'url'];
        }
        $host = strtolower(rtrim((string) ($parts['host'] ?? ''), '.'));
        if ($host === '' || str_ends_with($host, '.local') || str_ends_with($host, '.localhost') || str_ends_with($host, '.internal')) {
            return ['ok' => false, 'reason' => 'name'];
        }
        if (in_array($host, ['localhost', 'metadata.google.internal', 'metadata.google.com'], true)) {
            return ['ok' => false, 'reason' => 'name'];
        }
        if (preg_match('/^\d+$/', $host) === 1) {
            return ['ok' => false, 'reason' => 'decimal-ip'];
        }
        if (filter_var($host, FILTER_VALIDATE_IP) && self::isBlockedAddress($host)) {
            return ['ok' => false, 'reason' => 'address'];
        }
        return ['ok' => true, 'host' => $host, 'url' => $raw];
    }
}
