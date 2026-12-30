export type KnowledgeStatus =
  | 'observed'
  | 'reproduced'
  | 'verified'
  | 'accepted'
  | 'proposed'
  | 'superseded'
  | 'deprecated'
  | 'unknown';

export type KnowledgeKind =
  | 'decision'
  | 'concept'
  | 'gotcha'
  | 'playbook'
  | 'invariant'
  | 'signal'
  | 'unknown';

export interface KnowledgeScope {
  workspace?: string[];
  component?: string[];
  paths?: string[];
  symbols?: string[];
  languages?: string[];
  platforms?: string[];
  workflows?: string[];
  [key: string]: string[] | undefined;
}

export interface ApplicabilityContext {
  schema_version?: '1.0.0';
  workspace: string;
  task: string;
  active_file?: string;
  symbol?: string;
  ide?: string;
  language?: string;
  platform?: string;
  workflow?: string;
  diagnostics?: IdeDiagnostic[];
  runtime?: string;
  frameworks?: string[];
  budget_bytes?: number;
}

export interface IdeDiagnostic {
  code?: string | number;
  message: string;
  severity: 'error' | 'warning' | 'information' | 'hint';
  file?: string;
  symbol?: string;
}

export interface EvidenceSummary {
  type: string;
  ref: string;
  result?: 'supports' | 'contradicts' | 'inconclusive';
}

export interface KnowledgeContradiction {
  with: string;
  status: 'open' | 'resolved';
  rationale?: string;
}

export interface KnowledgeCondition {
  field: 'workspace' | 'component' | 'language' | 'platform' | 'ide' | 'runtime' | 'framework';
  operator: 'equals' | 'contains' | 'exists';
  value: string;
}

export interface KnowledgeDocument {
  id: string;
  kind: KnowledgeKind;
  status: KnowledgeStatus;
  implementationStatus?: string;
  relativePath: string;
  title: string;
  claim: string;
  action?: string;
  scope: KnowledgeScope;
  validWhen: KnowledgeCondition[];
  evidence: EvidenceSummary[];
  confidence: 'low' | 'medium' | 'high' | 'unknown';
  lastVerified?: string;
  reviewIntervalDays?: number;
  supersedes: string[];
  related: string[];
  contradictions: KnowledgeContradiction[];
  body: string;
  metadata: Record<string, unknown>;
}

export interface CatalogDocument extends Omit<KnowledgeDocument, 'body' | 'metadata'> {
  contentDigest: string;
}

export interface KnowledgeCatalog {
  schemaVersion: '1.0.0';
  sourceDigest: string;
  documents: CatalogDocument[];
}

export interface KnowledgeGraphEdge {
  from: string;
  to: string;
  type: 'evidence' | 'related' | 'supersedes' | 'links';
}

export interface KnowledgeGraph {
  schemaVersion: '1.0.0';
  nodes: Array<{ id: string; kind: KnowledgeKind; path: string; status: KnowledgeStatus }>;
  edges: KnowledgeGraphEdge[];
}

export interface LexicalDocument {
  length: number;
  termFrequencies: Record<string, number>;
}

export interface LexicalIndex {
  schemaVersion: '1.0.0';
  documentCount: number;
  averageDocumentLength: number;
  documentFrequencies: Record<string, number>;
  documents: Record<string, LexicalDocument>;
}

export interface KnowledgeIndex {
  catalog: KnowledgeCatalog;
  graph: KnowledgeGraph;
  lexical: LexicalIndex;
  documents: KnowledgeDocument[];
}

export type SkipReason =
  | 'superseded'
  | 'contradiction_open'
  | 'stale'
  | 'future_review_date'
  | 'status_filtered'
  | 'scope_mismatch'
  | 'valid_when_mismatch'
  | 'no_lexical_match'
  | 'rank_limit'
  | 'budget_exceeded';

export interface QueryRequest {
  query: string;
  context: ApplicabilityContext;
  topK?: number;
  includeStale?: boolean;
  statuses?: KnowledgeStatus[];
  now?: Date;
}

export interface QueryMatch {
  id: string;
  relativePath: string;
  title: string;
  claim: string;
  action?: string;
  evidence: EvidenceSummary[];
  score: number;
  reasons: string[];
  lastVerified?: string;
  stale?: boolean;
}

export interface SkippedMatch {
  id: string;
  relativePath: string;
  reason: SkipReason;
}

export interface QueryResponse {
  selected: QueryMatch[];
  skipped: SkippedMatch[];
}

export interface ContextPackRequest extends QueryRequest {
  byteBudget: number;
}

export interface ContextPack {
  text: string;
  byteLength: number;
  byteBudget: number;
  selected: QueryMatch[];
  skipped: SkippedMatch[];
}

export class KnowledgeRetrievalError extends Error {
  constructor(
    readonly code:
      | 'ERR_INVALID_ARGUMENT'
      | 'ERR_INVALID_CONTEXT'
      | 'ERR_KNOWLEDGE_LOAD'
      | 'ERR_PATH_OUTSIDE_ROOT',
    message: string,
  ) {
    super(message);
    this.name = 'KnowledgeRetrievalError';
  }
}
