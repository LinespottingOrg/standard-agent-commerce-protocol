<?php
declare(strict_types=1);

namespace AgentTradeStandard\Sacp;

final class MemoryStore
{
    /** @var array<string, array{value:string,expiresAt:int}> */
    private array $rows = [];

    public function get(string $bucket, string $key, int $now): ?string
    {
        $id = $bucket . "\0" . $key;
        $row = $this->rows[$id] ?? null;
        if ($row === null || $row['expiresAt'] <= $now) {
            unset($this->rows[$id]);
            return null;
        }
        return $row['value'];
    }

    public function set(string $bucket, string $key, string $value, int $expiresAt): void
    {
        $this->rows[$bucket . "\0" . $key] = ['value' => $value, 'expiresAt' => $expiresAt];
    }

    public function addIfAbsent(string $bucket, string $key, string $value, int $expiresAt, int $now): bool
    {
        if ($this->get($bucket, $key, $now) !== null) {
            return false;
        }
        $this->set($bucket, $key, $value, $expiresAt);
        return true;
    }

    public function delete(string $bucket, string $key): void
    {
        unset($this->rows[$bucket . "\0" . $key]);
    }
}
