# The automated future

Buying is becoming a job for software. An AI agent will call the shop, read the offer, and hand a person a checkout. Agentic Trade Standard is the draft for that call.

The shop counter is moving. A person used to open a page, search, compare, and pay. That sequence is work an agent can do. The agent does not need a new storefront. It needs the shop to answer a small set of calls the same way every time.

## The call

Agentic Trade Standard (SACP) is an online API trade standard so an AI agent can buy on its own. Draft 1.3.0, December 2026. The agent finds a product, checks price and stock, asks for a shipping quote, and receives a checkout URL. A person still pays. The merchant stays merchant of record.

The calls named in this draft are discovery, catalog search, one product, a shipping quote, negotiation, item collection, and checkout prepare. Checkout prepare returns a handoff. It does not create an order and it does not charge a card. Swish, IBAN, card, and crypto are names for that handoff. A shop may name another service. BankID is identity, not a payment. The API does not carry a card number or a private key. The person completes payment with the merchant.

## What stays with the merchant

The shop still owns the goods, the price, the stock, and the customer. The agent is a buyer. It is not the seller. A reference plugin returns the checkout URL. It does not take the payment.

The open draft is free to read. Reference plugins are free software under the Apache License 2.0. This specification defines no verification mark and no certification.

## Why one standard

Each shop speaks its own private API today. An agent that learns one dialect cannot be trusted on the next shop. A shared set of calls means the agent can buy where the shop has published the draft. The pages of the shop can stay as they are. The API is the part the agent needs.

## This is a draft

This document is not an ISO standard. A New Work Item proposal for ISO/TC 321 via SIS is written in this repository. It has been proposed. ISO has not adopted it. Three discovery names are still in use, and they are not unified. The OpenAPI document defines the calls with request and response schemas. The REST profile is a draft too. English is the language of the rules.

## The future this draft is for

The automated future is not a new website. It is a shop that a program can buy from, with a person still at the payment. A shop that publishes the calls can be in that future. A shop that only publishes a page leaves the agent outside.
