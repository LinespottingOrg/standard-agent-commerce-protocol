<?php
declare(strict_types=1);

namespace AgentTradeStandard\Sacp\Controller\Router;

use AgentTradeStandard\Sacp\Controller\Dispatch\Index;
use Magento\Framework\App\ActionFactory;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\App\RouterInterface;

class Router implements RouterInterface
{
    public function __construct(private ActionFactory $actions)
    {
    }

    public function match(RequestInterface $request)
    {
        $path = trim((string) $request->getPathInfo(), '/');
        $known = in_array($path, [
            '.well-known/sacp.json',
            '.well-known/sacp',
            '.well-known/agent-commerce',
            '.well-known/jwks.json',
        ], true) || str_starts_with($path, 'sacp/v1/');
        if (!$known) {
            return null;
        }
        $request->setModuleName('sacp');
        $request->setControllerName('dispatch');
        $request->setActionName('index');
        $request->setParam('sacp_path', '/' . $path);
        return $this->actions->create(Index::class);
    }
}
