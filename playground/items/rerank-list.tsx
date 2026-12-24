import type { Demo } from "../demos";
import { RerankList } from "../../src/components/rerank-list";

export default {
  component: RerankList,
  props: {
    model: { id: "rerank", name: "Rerank 3", subtitle: "Cross-encoder" }, topK: 3, autoPlay: true,
    queries: [
      { id: "rotate", query: "How do I rotate an API key without downtime?", chunks: [
        { id: "create", title: "API keys › Creating a key", snippet: "Create a key under Settings → API keys.", source: { name: "Docs" }, similarity: 0.86, relevance: 0.31 },
        { id: "rotate", title: "API keys › Rotating keys", snippet: "Create the new key first, then revoke the old one.", source: { name: "Docs" }, similarity: 0.84, relevance: 0.96 },
        { id: "limits", title: "Rate limits per key", snippet: "Every key has its own limit of requests per minute.", source: { name: "Docs" }, similarity: 0.81, relevance: 0.12 },
        { id: "thread", title: "Key rotation at peak", snippet: "Revoke only once the deploy is done.", source: { name: "Support" }, similarity: 0.77, relevance: 0.74 },
        { id: "audit", title: "Who created which key", snippet: "The audit log keeps every key event for a year.", source: { name: "Wiki" }, similarity: 0.72, relevance: 0.22 },
        { id: "overlap", title: "Changelog › Overlapping keys", snippet: "Two keys can now be active at the same time.", source: { name: "Changelog" }, similarity: 0.69, relevance: 0.83 },
      ] },
      { id: "refund", query: "Can a customer get a refund after 30 days?", topK: 1, chunks: [
        { id: "policy", title: "Refunds › Time limits", snippet: "Refunds are open for 30 days after payment.", source: { name: "Docs" }, similarity: 0.79, relevance: 0.91 },
        { id: "how", title: "Refunds › Sending a refund", snippet: "Open the payment and choose Refund.", source: { name: "Docs" }, similarity: 0.83, relevance: 0.44 },
        { id: "exception", title: "Exceptions for annual plans", snippet: "Annual plans are refunded pro rata.", source: { name: "Support" }, similarity: 0.7, relevance: 0.66 },
      ] },
    ],
  },
} satisfies Demo;
