<?php
declare(strict_types=1);

class SacpApiModuleFrontController extends ModuleFrontController
{
    public $ajax = true;

    public function initContent(): void
    {
        parent::initContent();
        require_once _PS_MODULE_DIR_ . 'sacp/classes/Front.php';
        $path = (string) Tools::getValue('sacp_path');
        if ($path === '') {
            $path = (string) parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH);
        }
        $target = rtrim(Tools::getShopDomainSsl(true), '/') . $path;
        $headers = [];
        if (function_exists('getallheaders')) {
            foreach (getallheaders() as $name => $value) {
                $headers[$name] = $value;
            }
        }
        $body = (string) file_get_contents('php://input');
        $result = SacpFront::shop()->handle((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'), $target, $headers, $body);
        http_response_code((int) $result['status']);
        foreach ($result['headers'] as $name => $value) {
            if (preg_match('/[\r\n]/', $name . $value) === 1) {
                continue;
            }
            header($name . ': ' . $value);
        }
        echo $result['body'];
        exit;
    }
}
