import { z } from 'zod';
import { createHash, randomUUID } from 'node:crypto';

export const VERIFICATION_POLICY = 4;
export const hash = (value: string | Buffer): string => createHash('sha256').update(value).digest('hex');
export const id = (prefix: string): string => `${prefix}_${randomUUID()}`;
export const now = (): string => new Date().toISOString();
const text = z.string().min(1).max(8000);
const ids = z.array(z.string().min(1).max(150)).min(1).max(30);
export const Agent = z.enum(['claude-code', 'codex', 'manual']);
export type Agent = z.infer<typeof Agent>;
export const EventType = z.enum(['session-start', 'prompt', 'tool-result', 'tool-failure', 'turn-end', 'session-end', 'compact', 'subagent', 'manual']);
export const Observation = z.object({
  schemaVersion: z.literal(1), adapterVersion: z.enum(['1','2']), id: text,
  agent: Agent, agentVersion: z.string().max(100).nullable(), repoId: text, worktree: text,
  cwd: text, branch: z.string().max(300).nullable(), session: z.string().min(1).max(300),
  turn: z.string().max(300).nullable(), timestamp: z.iso.datetime(), type: EventType,
  hostEvent: z.string().max(100), fingerprint: z.string().length(64),
  excerpt: z.string().max(8192), signal: z.enum(['correction', 'regression', 'verification-failure', 'none']),
  source: z.string().max(300), ingestedAt:z.iso.datetime().optional(), sourceTimestamp:z.iso.datetime().nullable().optional(), historical:z.boolean().optional(), executionStatus:z.enum(['host-success','host-failure','interrupted','ambiguous','unknown']).optional(), executionProvenance:z.enum(['structured-host-report','untrusted-body','none']).optional(), command: z.string().max(1000).optional(), exitCode: z.number().int().nullable().optional(), sensitivity: z.literal('redacted-local'),
  stopActive: z.boolean(), tool: z.string().max(100).nullable()
}).strict();
export type Observation = z.infer<typeof Observation>;
export const Scope = z.object({
  kind: z.enum(['task', 'subsystem', 'repository', 'technology', 'preference', 'global']),
  target: z.string().min(1).max(300)
}).strict();
export type Scope = z.infer<typeof Scope>;
export const Classification = z.enum(['implementation-failure', 'regression', 'requirement-violation', 'architecture', 'verification-failure', 'tooling', 'security', 'repeated-behaviour', 'requirement-change', 'preference', 'routine-debugging', 'insufficient-evidence']);
export type Classification = z.infer<typeof Classification>;
export const Analysis = z.object({
  candidateId: text, classification: Classification, confidence: z.number().min(0).max(1),
  description: text, originalRequirement: z.string().max(8000), observed: text, expected: text,
  evidenceIds: ids, requirementEvidenceIds: z.array(z.string()).max(30),
  files: z.array(z.string().max(300)).max(30), scope: Scope,
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  rootCauseHypotheses: z.array(text).max(8),
  confirmedRootCause: z.object({ description: text, evidenceIds: ids }).strict().nullable(),
  uncertainty: text, decision: z.enum(['confirm', 'dismiss', 'investigate']),
  reason: text
}).strict();
export type Analysis = z.infer<typeof Analysis>;
export const States = ['candidate','investigating','confirmed','dismissed','duplicate','proposed','approved','implemented','verified','monitoring','reopened','retired'] as const;
export type State = typeof States[number];
const transitions: Record<State, readonly State[]> = {
  candidate: ['investigating','confirmed','dismissed','duplicate'], investigating: ['confirmed','dismissed','duplicate'],
  confirmed: ['proposed','investigating','dismissed','duplicate','retired'], dismissed: ['investigating'], duplicate: [],
  proposed: ['approved','confirmed','investigating','dismissed','retired'], approved: ['implemented','proposed'],
  implemented: ['verified','reopened'], verified: ['monitoring','reopened','retired'],
  monitoring: ['reopened','retired'], reopened: ['investigating','confirmed','proposed','dismissed','duplicate','retired'], retired: ['reopened']
};
export function assertTransition(from: State, to: State): void {
  if (!transitions[from].includes(to)) throw new Error(`Invalid incident transition: ${from} → ${to}`);
}
export const nonFailures = new Set<Classification>(['requirement-change','preference','routine-debugging','insufficient-evidence']);
export function validateAnalysis(value: unknown): Analysis {
  const a = Analysis.parse(value);
  if (a.scope.kind === 'global' || a.scope.kind === 'preference' || a.scope.kind === 'technology') throw new Error('Cross-project propagation and permanent preference promotion are disabled');
  if (a.decision === 'confirm') {
    if (nonFailures.has(a.classification)) throw new Error('Non-failures cannot become confirmed incidents');
    if (a.confidence < 0.8 || !a.originalRequirement.trim() || !a.requirementEvidenceIds.length) throw new Error('Confirmation requires confidence ≥ 0.8 and established requirement evidence');
  }
  if (a.confirmedRootCause && (a.confidence < 0.9 || new Set(a.confirmedRootCause.evidenceIds).size < 2)) throw new Error('Consequential root-cause claims need confidence ≥ 0.9 and corroborating evidence');
  for (const e of [...a.requirementEvidenceIds, ...(a.confirmedRootCause?.evidenceIds ?? [])]) {
    if (!a.evidenceIds.includes(e)) throw new Error('Claims must cite supplied evidence');
  }
  return a;
}
export const FileChange = z.object({
  path: z.string().min(1).max(300), content: z.string().min(1).max(65536),
  originalContent: z.string().max(65536).optional(), expectedOriginalHash: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  purpose: z.enum(['regression-test','verification-integration','validation','architecture']).optional()
}).strict().superRefine((f,ctx)=>{
  if((f.originalContent===undefined)!==(f.expectedOriginalHash===undefined))ctx.addIssue({code:'custom',message:'Existing edits need paired originalContent and expectedOriginalHash'});
  if(f.originalContent!==undefined&&(!f.purpose||hash(f.originalContent)!==f.expectedOriginalHash))ctx.addIssue({code:'custom',message:'Existing edits need a purpose and an exact original hash'});
});
export type FileChange = z.infer<typeof FileChange>;
export const Command = z.object({ executable: z.string().min(1).max(500), args: z.array(z.string().max(1000)).max(40), timeoutMs: z.number().int().min(100).max(60000).default(10000) }).strict();
export type Command = z.infer<typeof Command>;
export const ProposalInput = z.object({
  incidentId: text, title: z.string().min(1).max(300),
  category: z.enum(['architecture','types-schema','static-check','behavioural-test','runtime-verification','tool','skill','instructions','none']),
  rationale: text, alternatives: text, maintenanceCost: text,
  files: z.array(FileChange).min(1).max(10),
  verification: z.object({
    brokenRef: z.string().min(1).max(200), fixedRef: z.string().min(1).max(200),
    level: z.enum(['historical','representative-fixture']).describe('Use representative-fixture for synthetic/replayed development fixtures, even if they are committed. historical means the actual original failure state.'),
    command: Command, baseline: Command,
    integrationCommand: Command.optional().describe('Existing normal project test/verify command which must detect the broken state and pass the corrected state with this safeguard.'),
    provider: z.enum(['process','macos-seatbelt']).optional(),
    expectedFailure: z.string().min(1).max(2000).describe('Exact literal substring printed by the failing check, preferably a unique assertion message such as CARD_INTERACTION_REQUIRED. Not a prose description or expected outcome.')
  }).strict().nullable()
}).strict();
export type ProposalInput = z.infer<typeof ProposalInput>;
export const Config = z.object({
  paused: z.boolean().default(false), automaticAnalysis: z.boolean().default(true),
  stopContinuation: z.boolean().default(true), minIntervalMs: z.number().int().min(60000).max(86400000).default(600000),
  perSessionLimit: z.number().int().min(0).max(5).default(3), candidateLimit: z.number().int().min(1).max(5).default(3),
  contextChars: z.number().int().min(1500).max(12000).default(6000),
  retentionDays: z.number().int().min(1).max(365).default(30),
  queueLimit: z.number().int().min(10).max(10000).default(1000)
}).strict();
export type Config = z.infer<typeof Config>;
