<?php
declare(strict_types=1);

namespace AgentTradeStandard\Sacp\Observer;

use AgentTradeStandard\Sacp\Model\Runtime;
use Magento\Framework\Event\Observer;
use Magento\Framework\Event\ObserverInterface;
use Magento\Quote\Api\CartRepositoryInterface;

class OrderReference implements ObserverInterface
{
    public function __construct(private Runtime $runtime, private CartRepositoryInterface $quotes)
    {
    }

    public function execute(Observer $observer): void
    {
        $order = $observer->getEvent()->getOrder();
        $quote = $this->quotes->get((int) $order->getQuoteId());
        $id = (string) $quote->getData('sacp_checkout_id');
        if ($id === '') {
            return;
        }
        $raw = $this->runtime->store()->get('checkout', $id, time());
        $checkout = json_decode((string) $raw, true);
        $reference = $checkout['agent_reference'] ?? null;
        if (!is_array($reference)) {
            return;
        }
        $order->setData('sacp_agent_reference', json_encode($reference));
        $order->addCommentToStatusHistory('SACP ' . $reference['ref']);
        $order->save();
        $this->runtime->shop()->markConfirmed($id, (string) $order->getIncrementId());
    }
}
