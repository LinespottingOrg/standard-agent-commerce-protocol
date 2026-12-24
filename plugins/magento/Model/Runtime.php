<?php
declare(strict_types=1);

namespace AgentTradeStandard\Sacp\Model;

use AgentTradeStandard\Sacp\Shop;
use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Framework\Api\SearchCriteriaBuilder;
use Magento\Framework\App\Config\ScopeConfigInterface;
use Magento\Framework\App\ResourceConnection;
use Magento\Framework\Encryption\EncryptorInterface;
use Magento\Store\Model\StoreManagerInterface;

require_once dirname(__DIR__) . '/lib/Crypto.php';
require_once dirname(__DIR__) . '/lib/Ssrf.php';
require_once dirname(__DIR__) . '/lib/Shop.php';

class Runtime
{
    public function __construct(
        private ScopeConfigInterface $scopeConfig,
        private EncryptorInterface $encryptor,
        private ResourceConnection $resource,
        private ProductRepositoryInterface $products,
        private SearchCriteriaBuilder $search,
        private StoreManagerInterface $stores,
    ) {
    }

    public function origin(): string
    {
        return rtrim($this->stores->getStore()->getBaseUrl(\Magento\Framework\UrlInterface::URL_TYPE_WEB, true), '/');
    }

    public function shop(): Shop
    {
        $encrypted = (string) $this->scopeConfig->getValue('sacp/general/private_jwk');
        $private = json_decode($this->encryptor->decrypt($encrypted), true) ?: [];
        $agents = json_decode((string) $this->scopeConfig->getValue('sacp/general/agents'), true) ?: [];
        $currency = $this->stores->getStore()->getCurrentCurrencyCode();
        return new Shop([
            'origin' => $this->origin(),
            'basePath' => '/sacp/v1',
            'currency' => $currency,
            'merchantName' => $this->stores->getStore()->getName(),
            'privateJwk' => $private,
            'agents' => $agents,
            'checkoutPath' => '/checkout',
        ], $this->store(), $this->catalog($currency), static fn () => time());
    }

    public function store(): object
    {
        $connection = $this->resource->getConnection();
        $table = $this->resource->getTableName('sacp_kv');
        return new class($connection, $table) {
            public function __construct(private $connection, private string $table)
            {
            }
            public function get(string $bucket, string $key, int $now): ?string
            {
                $row = $this->connection->fetchRow(
                    $this->connection->select()->from($this->table)->where('bucket = ?', $bucket)->where('item_key = ?', $key)
                );
                if (!$row || (int) $row['expires_at'] <= $now) {
                    return null;
                }
                return (string) $row['item_value'];
            }
            public function set(string $bucket, string $key, string $value, int $expiresAt): void
            {
                $this->connection->insertOnDuplicate($this->table, [
                    'bucket' => $bucket,
                    'item_key' => $key,
                    'item_value' => $value,
                    'expires_at' => $expiresAt,
                ]);
            }
            public function addIfAbsent(string $bucket, string $key, string $value, int $expiresAt, int $now): bool
            {
                $this->connection->delete($this->table, ['bucket = ?' => $bucket, 'item_key = ?' => $key, 'expires_at <= ?' => $now]);
                try {
                    $this->connection->insert($this->table, [
                        'bucket' => $bucket,
                        'item_key' => $key,
                        'item_value' => $value,
                        'expires_at' => $expiresAt,
                    ]);
                } catch (\Throwable) {
                    return false;
                }
                return true;
            }
            public function delete(string $bucket, string $key): void
            {
                $this->connection->delete($this->table, ['bucket = ?' => $bucket, 'item_key = ?' => $key]);
            }
        };
    }

    private function catalog(string $currency): object
    {
        return new class($this->products, $this->search, $currency) {
            public function __construct(private ProductRepositoryInterface $products, private SearchCriteriaBuilder $search, private string $currency)
            {
            }
            public function search(string $query, int $limit, int $offset): array
            {
                $criteria = $this->search->addFilter('name', '%' . $query . '%', 'like')->setPageSize($limit)->create();
                $items = [];
                foreach ($this->products->getList($criteria)->getItems() as $product) {
                    $items[] = $this->map($product);
                }
                return ['items' => $items];
            }
            public function getProduct(string $id): ?array
            {
                try {
                    return $this->map($this->products->getById((int) $id));
                } catch (\Magento\Framework\Exception\NoSuchEntityException) {
                    return null;
                }
            }
            public function quoteShipping(array $items, array $destination): array
            {
                return ['options' => [['method' => 'flat', 'cost' => ['amount' => '0.00', 'currency' => $this->currency]]]];
            }
            private function map($product): array
            {
                return [
                    'id' => (string) $product->getId(),
                    'name' => (string) $product->getName(),
                    'price' => ['amount' => number_format((float) $product->getFinalPrice(), 2, '.', ''), 'currency' => $this->currency],
                    'availability' => $product->isAvailable() ? 'in_stock' : 'out_of_stock',
                ];
            }
        };
    }
}
