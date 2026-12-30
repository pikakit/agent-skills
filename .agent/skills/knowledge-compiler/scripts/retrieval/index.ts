export { bm25Score, buildLexicalIndex, tokenize, tokenizeRaw } from './bm25.ts';
export { buildContextPack } from './context-pack.ts';
export { ideContextQuery, parseIdeContextJson, validateIdeContext } from './ide-context.ts';
export {
  buildKnowledgeIndex,
  buildKnowledgeIndexFromRoot,
  generatedKnowledgeArtifacts,
  serializeCompiledArtifacts,
} from './indexer.ts';
export type { SerializedCompiledArtifacts } from './indexer.ts';
export {
  buildCatalogEntries,
  canonicalJson,
  contentDigest,
  isPathWithin,
  loadKnowledgeDocuments,
  loadKnowledgeIndex,
  tryLoadCompiledKnowledgeIndex,
} from './loader.ts';
export { queryKnowledge } from './query.ts';
export * from './types.ts';
