<?php
declare(strict_types=1);

namespace AgentTradeStandard\Sacp\Setup\Patch\Data;

require_once dirname(__DIR__, 3) . '/lib/Crypto.php';

use AgentTradeStandard\Sacp\Crypto;
use Magento\Framework\App\Config\Storage\WriterInterface;
use Magento\Framework\Encryption\EncryptorInterface;
use Magento\Framework\Setup\Patch\DataPatchInterface;

class GenerateKey implements DataPatchInterface
{
    public function __construct(private WriterInterface $writer, private EncryptorInterface $encryptor)
    {
    }

    public function apply(): void
    {
        $seed = random_bytes(SODIUM_CRYPTO_SIGN_SEEDBYTES);
        $pair = sodium_crypto_sign_seed_keypair($seed);
        $jwk = [
            'kty' => 'OKP',
            'crv' => 'Ed25519',
            'x' => Crypto::b64url(sodium_crypto_sign_publickey($pair)),
            'd' => Crypto::b64url($seed),
        ];
        $this->writer->save('sacp/general/private_jwk', $this->encryptor->encrypt((string) json_encode($jwk)));
    }

    public static function getDependencies(): array
    {
        return [];
    }

    public function getAliases(): array
    {
        return [];
    }
}
