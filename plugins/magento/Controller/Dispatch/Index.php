<?php
declare(strict_types=1);

namespace AgentTradeStandard\Sacp\Controller\Dispatch;

use AgentTradeStandard\Sacp\Model\Runtime;
use Magento\Framework\App\Action\Action;
use Magento\Framework\App\Action\Context;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Controller\Result\RawFactory;

class Index extends Action
{
    public function __construct(
        Context $context,
        private Runtime $runtime,
        private RawFactory $rawFactory,
        private RequestInterface $request,
    ) {
        parent::__construct($context);
    }

    public function execute()
    {
        $path = (string) $this->request->getParam('sacp_path');
        $target = rtrim($this->runtime->origin(), '/') . $path;
        $headers = [];
        foreach ($this->request->getHeaders()->toArray() as $name => $value) {
            $headers[$name] = is_array($value) ? implode(', ', $value) : (string) $value;
        }
        $result = $this->runtime->shop()->handle(
            (string) $this->request->getMethod(),
            $target,
            $headers,
            (string) $this->request->getContent()
        );
        $raw = $this->rawFactory->create();
        $raw->setHttpResponseCode((int) $result['status']);
        foreach ($result['headers'] as $name => $value) {
            if (preg_match('/[\r\n]/', $name . $value) === 1) {
                continue;
            }
            $raw->setHeader($name, $value, true);
        }
        $raw->setContents($result['body']);
        return $raw;
    }
}
