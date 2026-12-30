export type KnowledgeStatus =
  | 'observed'
  | 'reproduced'
  | 'verified'
  | 'accepted'
  | 'proposed'
  | 'superseded';

export type KnowledgeKind = 'signal' | 'decision' | 'concept' | 'gotcha' | 'playbook' | 'invariant';
export type Confidence = 'low' | 'medium' | 'high';

export interface EvidenceReference {
  type: 'repo_file' | 'regression_test' | 'command_result' | 'user_decision' | 'official_url' | 'observation';
  ref: string;
  result: 'supports' | 'contradicts' | 'inconclusive';
  verified_at?: string;
  digest?: string;
  note?: string;
}

export interface EvidenceSource {
  type: EvidenceReference['type'];
  ref: string;
  exit_code?: number;
}

export interface KnowledgeScope {
  workspace: string;
  components?: string[];
  symbols?: string[];
  languages?: string[];
  platforms?: string[];
  ide?: string[];
}

export type ProvenanceType =
  | 'repository_verification'
  | 'user_report'
  | 'accepted_decision'
  | 'official_source'
  | 'historical_migration';

export interface KnowledgeProvenance {
  type: ProvenanceType;
  refs?: string[];
}

export interface ApplicabilityCondition {
  field: 'workspace' | 'component' | 'language' | 'platform' | 'ide' | 'runtime' | 'framework';
  operator: 'equals' | 'contains' | 'exists';
  value: string;
}

export interface CaptureInput {
  id?: string;
  evidence_id?: string;
  title?: string;
  claim?: string;
  observation?: string;
  status: KnowledgeStatus;
  scope: KnowledgeScope;
  source: EvidenceSource;
  evidence?: EvidenceReference[];
  provenance: KnowledgeProvenance;
  confidence: Confidence;
  valid_when?: ApplicabilityCondition[];
  observed_at: string;
  review_interval_days?: number;
}

export interface KnowledgeMetadata extends Record<string, unknown> {
  id: string;
  schema_version: '1.0.0';
  kind: KnowledgeKind;
  title: string;
  status: KnowledgeStatus;
  scope: KnowledgeScope;
  claim: string;
  evidence: EvidenceReference[];
  provenance: KnowledgeProvenance;
  confidence: Confidence;
  valid_when: ApplicabilityCondition[];
  last_verified: string;
  review_interval_days: number;
  supersedes: string[];
}

export interface OperationResult {
  status: 'passed' | 'failed' | 'error';
  operation: 'capture' | 'promote' | 'compile' | 'status' | 'query' | 'context' | 'verify' | 'supersede';
  applied?: boolean;
  changed?: boolean;
  code?: string;
  message?: string;
  files?: string[];
  details?: Record<string, unknown>;
}

export class KnowledgeCompilerError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly exitCode: 1 | 2,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'KnowledgeCompilerError';
  }
}
