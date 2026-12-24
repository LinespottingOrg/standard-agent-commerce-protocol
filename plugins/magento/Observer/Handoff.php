<?php
declare(strict_types=1);

namespace AgentTradeStandard\Sacp\Observer;

use AgentTradeStandard\Sacp\Model\Runtime;
use Magento\Catalog\Api\ProductRepositoryInterface;
use Magento\Checkout\Model\Session as CheckoutSession;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;

class Handoff implements ObserverInterface
{
    public function __construct(
        private RequestInterface $request,
        private Runtime $runtime,
        private CheckoutSession $checkout,
        private ProductRepositoryInterface $products,
    ) {
    }

    public function execute(Observer $observer): void
    {
        $id = (string) $this->request->getParam('sacp');
        if (preg_match('/^co_[a-f0-9]{32}$/', $id) !== 1) {
            return;
        }
        $raw = $this->runtime->store()->get('checkout', $id, time());
        $checkout = json_decode((string) $raw, true);
        if (!is_array($checkout) || ($checkout['status'] ?? '') !== 'awaiting_human') {
            return;
        }
        $quote = $this->checkout->getQuote();
        foreach ($checkout['items'] as $item) {
            $product = $this->products->getById((int) $item['id']);
            $quote->addProduct($product, (int) $item['qty']);
        }
        $quote->setData('sacp_checkout_id', $id);
        $quote->collectTotals()->save();
    }
}
