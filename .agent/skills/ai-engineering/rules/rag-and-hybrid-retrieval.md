---
title: RAG and Hybrid Retrieval Architecture
summary: Use structure-aware chunking with mandatory tenant/ACL metadata pre-filtering, hybrid BM25 plus vector fusion with reranking, and strict citation-grounded abstention invariants.
kind: reference
impact: standard
tags: [ai-engineering, rag, retrieval, embeddings]
applies_to: [typescript, python, edge, cloud]
last_reviewed: "2026-12-30"
sources:
  - title: Google Gemini Embeddings Documentation
    url: https://ai.google.dev/gemini-api/docs/embeddings
  - title: Vercel AI SDK Introduction
    url: https://ai-sdk.dev/docs/introduction
---

# RAG and Hybrid Retrieval Architecture

## Guidance

### 1. Structure-Aware Chunking and Metadata Indexing

- Split documents along semantic boundaries first (Markdown headings, HTML sections, AST functions/classes, table rows) before falling back to token-bounded windows with modest overlap (10–15%).
- Never split code blocks, JSON tables, or legal clauses mid-record when a parent heading or record boundary is available.
- Store immutable provenance metadata on every chunk: `doc_id`, `chunk_id`, `tenant_id`, `acl_principals`, `source_uri`, `section_path`, `updated_at`, and `content_hash` for idempotent re-indexing and deletion sync.
- Pin the embedding model ID and vector dimension in schema metadata; changing embedding models requires re-indexing into a versioned collection/column before traffic cutover.

### 2. Mandatory Pre-Filtering (Zero Cross-Tenant Leakage)

- Apply `tenant_id` and user ACL filters **inside the retrieval query before top-K similarity scoring**—never fetch global top-K vectors and filter in application memory (which leaks existence and degrades recall when restricted docs dominate top-K).
- Propagate document deletions and permission revocations to the lexical and vector indexes on a documented SLA; treat stale ACLs as a security defect.

### 3. Hybrid Retrieval: Lexical + Vector + RRF + Rerank

Dense vectors miss exact identifiers (error codes, SKUs, symbol names, version numbers), while lexical search misses paraphrases. Combine both:

1. **Candidate retrieval**: Run BM25/FTS lexical search (top 30–50) and dense vector search (top 30–50) in parallel with identical pre-filters.
2. **Fusion**: Merge ranked lists via Reciprocal Rank Fusion: $\text{RRF}(d) = \sum_r \frac{1}{k + \text{rank}_r(d)}$ (typically $k = 60$), avoiding brittle score normalization across incompatible scales.
3. **Reranking**: Pass the fused top 20–40 candidates through a cross-encoder reranker and send only the top 5–8 highest-signal chunks (within a strict token budget) to the generator.

### 4. Strict Citation Grounding and No-Evidence Abstention

- Wrap each retrieved chunk with an explicit stable ID (`<source id="doc-42#c3">...</source>`) and require the structured output schema to attach `citations: [{ sourceId, quote }]` to every factual claim.
- Programmatically verify every returned `sourceId` exists in the retrieved set for that request before displaying it to users.
- Enforce an **abstention invariant**: if reranked top scores fall below a calibrated threshold or retrieved chunks do not directly answer the question, return a structured insufficient-evidence response rather than guessing from parametric memory.
- Evaluate retrieval (`Recall@K`, `MRR`, `NDCG@K`) separately from generation (faithfulness, citation accuracy, abstention rate) so indexing regressions are caught before prompt tuning.
