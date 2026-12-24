<?php
declare(strict_types=1);

if (!defined('_PS_VERSION_')) {
    exit;
}

require_once __DIR__ . '/lib/Crypto.php';

use AgentTradeStandard\Sacp\Crypto;

class Sacp extends Module
{
    public function __construct()
    {
        $this->name = 'sacp';
        $this->tab = 'checkout';
        $this->version = '1.3.0';
        $this->author = 'Agentic Trade Standard';
        $this->need_instance = 0;
        $this->bootstrap = true;
        parent::__construct();
        $this->displayName = $this->l('SACP');
        $this->description = $this->l('SACP discovery, catalog and checkout handoff. Does not take card payments.');
    }

    public function install(): bool
    {
        $seed = random_bytes(SODIUM_CRYPTO_SIGN_SEEDBYTES);
        $pair = sodium_crypto_sign_seed_keypair($seed);
        $jwk = json_encode([
            'kty' => 'OKP',
            'crv' => 'Ed25519',
            'x' => Crypto::b64url(sodium_crypto_sign_publickey($pair)),
            'd' => Crypto::b64url($seed),
        ]);
        return parent::install()
            && $this->registerHook('actionValidateOrder')
            && $this->registerHook('actionFrontControllerInitBefore')
            && Db::getInstance()->execute('CREATE TABLE IF NOT EXISTS `' . _DB_PREFIX_ . 'sacp_kv` (
                `bucket` varchar(32) NOT NULL,
                `item_key` varchar(191) NOT NULL,
                `item_value` longtext NOT NULL,
                `expires_at` bigint NOT NULL,
                PRIMARY KEY (`bucket`, `item_key`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4')
            && Configuration::updateValue('SACP_PRIVATE_JWK', $jwk)
            && Configuration::updateValue('SACP_AGENTS', '{}');
    }

    public function uninstall(): bool
    {
        Db::getInstance()->execute('DROP TABLE IF EXISTS `' . _DB_PREFIX_ . 'sacp_kv`');
        Configuration::deleteByName('SACP_PRIVATE_JWK');
        Configuration::deleteByName('SACP_AGENTS');
        return parent::uninstall();
    }

    public function getContent(): string
    {
        if (Tools::isSubmit('submitSacp')) {
            if (!$this->context->employee->id || !Tools::getValue('token') || Tools::getValue('token') !== Tools::getAdminTokenLite('AdminModules')) {
                return $this->displayError($this->l('The admin token is missing.'));
            }
            $agents = Tools::getValue('SACP_AGENTS');
            json_decode((string) $agents, true);
            if (json_last_error() !== JSON_ERROR_NONE) {
                return $this->displayError($this->l('Agent keys must be JSON.'));
            }
            Configuration::updateValue('SACP_AGENTS', pSQL((string) $agents, true));
        }
        $public = Crypto::publicJwk(json_decode((string) Configuration::get('SACP_PRIVATE_JWK'), true) ?: []);
        $token = Tools::getAdminTokenLite('AdminModules');
        $value = htmlspecialchars((string) Configuration::get('SACP_AGENTS'), ENT_QUOTES, 'UTF-8');
        $pub = htmlspecialchars(json_encode($public), ENT_QUOTES, 'UTF-8');
        return '<form method="post"><input type="hidden" name="token" value="' . htmlspecialchars($token, ENT_QUOTES, 'UTF-8') . '">'
            . '<p>' . $this->l('Checkout is a handoff to the PrestaShop checkout. This module does not collect card numbers.') . '</p>'
            . '<pre>' . $pub . '</pre>'
            . '<textarea name="SACP_AGENTS" rows="12" cols="80">' . $value . '</textarea>'
            . '<button type="submit" name="submitSacp">' . $this->l('Save agent keys') . '</button></form>';
    }

    public function hookActionFrontControllerInitBefore(array $params): void
    {
        $id = (string) Tools::getValue('sacp');
        if (preg_match('/^co_[a-f0-9]{32}$/', $id) !== 1) {
            return;
        }
        require_once __DIR__ . '/classes/Front.php';
        SacpFront::addHandoffToCart($id);
    }

    public function hookActionValidateOrder(array $params): void
    {
        $order = $params['order'] ?? null;
        if (!$order) {
            return;
        }
        $id = (string) $this->context->cookie->__get('sacp_checkout_id');
        if ($id === '') {
            return;
        }
        require_once __DIR__ . '/classes/Front.php';
        SacpFront::markConfirmed($id, (string) $order->reference);
    }
}
