// Schéma `aziz:data` (fragments B.0.3), formes de transport du chapitre B de P3 et types de ligne des sept tables (chapitre A, 5.2).
import type { ApprovalId, ChangeSetId, Digest, FileId, MigrationId, PlanId, RunId, SourceId, TenantId, UserId } from '../ids.js';
import type { ResourceRef } from '../resource-ref.js';
import type { ActorRef } from '../subject.js';
import type { ErrorCode } from '../errors.js';
import type { QueuePayload } from '../runs.js';
import type { LineageReason, MigrationPlan } from './migration-plan.js';

// ---- Références de P3 (référentiel, « Data Studio (P3) : références seulement ») ----
export type SourceRef = ResourceRef & { type: 'file'; version: string; sha256: Digest; sheets?: string[] };
export type MigrationPlanRef = { planId: PlanId; version: number; digest: Digest };
export type RowOp = { op: 'insert' | 'update' | 'delete'; pk?: Record<string, string | number>;
  values?: Record<string, string | number | boolean | null>; expectedVersion?: string };
export type RowError = { index: number; code: ErrorCode; column?: string; messageKey: string };

// ---- B.0.3 : fragments de schéma JSON partagés ----
export const DATA_SCHEMA = { $id: 'aziz:data', $defs: {
  Uuid:       { type: 'string', format: 'uuid' },
  Digest:     { type: 'string', pattern: '^[0-9a-f]{64}$' },
  FileId:     { type: 'string', minLength: 1, maxLength: 512 },
  TableName:  { type: 'string', pattern: '^[a-z][a-z0-9_]{0,62}$' },
  ColumnName: { type: 'string', pattern: '^[a-z][a-z0-9_]{0,62}$' },
  Locale:     { enum: ['fr', 'ar', 'en'] },
  IdemKey:    { type: 'string', minLength: 8, maxLength: 200, pattern: '^[\\x21-\\x7e]+$' },
  Scalar:     { type: ['string', 'number', 'boolean', 'null'], maxLength: 10000 },
  Pk:         { type: 'object', minProperties: 1, maxProperties: 4,
                propertyNames: { $ref: '#/$defs/ColumnName' }, additionalProperties: { type: ['string', 'number'], maxLength: 200 } },
  Values:     { type: 'object', minProperties: 1, maxProperties: 200,
                propertyNames: { $ref: '#/$defs/ColumnName' }, additionalProperties: { $ref: '#/$defs/Scalar' } },
  FileRef:    { type: 'object', additionalProperties: false, required: ['tenantId', 'type', 'id'],
                properties: { tenantId: { $ref: '#/$defs/Uuid' }, type: { const: 'file' },
                              id: { $ref: '#/$defs/FileId' }, version: { type: 'string', minLength: 1, maxLength: 128 } } },
  RowOp:      { type: 'object', additionalProperties: false, required: ['op'],
                properties: { op: { enum: ['insert', 'update', 'delete'] }, pk: { $ref: '#/$defs/Pk' },
                              values: { $ref: '#/$defs/Values' }, expectedVersion: { type: 'string', maxLength: 32 } },
                allOf: [
                  { if: { properties: { op: { const: 'insert' } } }, then: { required: ['values'], not: { required: ['expectedVersion'] } } },
                  { if: { properties: { op: { const: 'update' } } }, then: { required: ['pk', 'values'] } },
                  { if: { properties: { op: { const: 'delete' } } }, then: { required: ['pk'], not: { required: ['values'] } } } ] },
} } as const;

// ---- B.0.6 : valeurs de ligne ----
export type Row = { pk: Record<string, string | number>; pkToken: string; version: string;
  values: Record<string, string | number | boolean | null>; display?: Record<string, string> };
// display : pour chaque colonne clé étrangère, la valeur de la colonne d'affichage de la ligne référencée (data_tables.display_column).
export type ActorOut = ActorRef & { displayName?: string };   // displayName lu dans memberships ; absent pour un agent ou le système

// ---- R02, R03 : sources ----
export type SourceStatus = 'loading' | 'loaded' | 'profiled' | 'failed' | 'purged';
export type SourceSummary = { sourceId: SourceId; file: ResourceRef; name: string; status: SourceStatus; sha256: Digest;
  runId: RunId | null; errorCode?: ErrorCode; pinnedUntil: string; rawPurgeAt: string; createdBy: UserId; createdAt: string;
  plans: { planId: PlanId; latestVersion: number; status: string }[] };   // plans dont source_ids contient cette source
export type SourceDetail = SourceSummary & { sheets: SheetInfo[] | null; profile: SourceProfile | null };
export type SheetInfo = { name: string; rows: number; cols: number; hidden: boolean; regions: Region[] };   // data_sources.sheets
export type Region = { id: string;                // 'r1', 'r2'… stable pour une source
  headerRows: [number, number];                   // première et dernière ligne d'en-tête (1 = première ligne de la feuille)
  dataRows: [number, number]; cols: [number, number];
  totalRows: number[];                            // lignes de total détectées (au plus 500 listées)
  fillDownCols: number[];                         // colonnes à propager vers le bas
  headers: string[] };                            // un libellé par colonne, niveaux d'en-tête joints par ' / '
export type SourceProfile = { cells: number; sheets: { name: string; regions: { id: string; rowCount: number; columns: ColumnProfile[] }[] }[];
  inclusions: { from: ColumnAddr; to: ColumnAddr; rate: number }[] };       // clés étrangères implicites, rate de 0 à 1 ; data_sources.profile
export type ColumnAddr = { sheet: string; region: string; col: number };
export type ColumnProfile = { col: number; header: string; nulls: number; distinct: number; minLen: number; maxLen: number;
  formats: Partial<Record<FormatClass, number>>;  // nombre de cellules par classe
  arabicShare: number; hasArabicDigits: boolean; isCandidateKey: boolean;
  dateOrder: 'dmy' | 'mdy' | 'ymd' | 'unknown';   // 'unknown' : aucune valeur ne prouve l'ordre → question ouverte
  topValues: { v: string; n: number }[] };        // 10 au plus, vide au-delà de 50 valeurs distinctes ; contenu : jamais journalisé
export type FormatClass = 'empty' | 'integer' | 'decimal_comma' | 'decimal_point' | 'percent' | 'date_cell' | 'date_text' | 'boolean' | 'text' | 'error';

// ---- R05 : plan ----
export type PlanStatus = 'draft' | 'dry_run_ok' | 'dry_run_failed' | 'approved' | 'applied' | 'superseded';
export type PlanState = { planId: PlanId; version: number; latestVersion: number;
  status: PlanStatus | 'queued' | 'running' | 'failed';   // sans version écrite : état de l'exécution `plan`, version = 0, digest = '', body = null
  digest: Digest | ''; body: MigrationPlan | null; questions: PlanQuestion[]; openQuestions: number;
  sourceIds: SourceId[]; createdBy: ActorRef; createdAt: string; runId?: RunId; errorCode?: ErrorCode; migrationId?: MigrationId };
export type PlanQuestion = { id: string;          // stable d'une version à l'autre : 'q-<8 hexa>'
  kind: 'date_order' | 'century_pivot' | 'amount_format' | 'entity_merge' | 'fk_unresolved' | 'header_choice' | 'csv_encoding';
  sheet?: string; column?: string; table?: string;
  textKey: string; params: Record<string, string | number>;          // clé i18n `data.question.<kind>` et ses paramètres
  options: { id: string; labelKey: string; params?: Record<string, string | number> }[];   // la première est celle que le serveur propose
  evidence?: { sheet: string; rowNo: number; display: string }[];    // 20 au plus ; pour entity_merge : les membres de la grappe
  answer?: { optionId: string; answeredBy: UserId; answeredAt: string } };

// ---- R08 : rapport de l'exécution à blanc ----
export type LineageStatus = 'written' | 'merged' | 'rejected' | 'ignored';
export type DryRunReport = { version: number; digest: Digest; status: 'dry_run_ok' | 'dry_run_failed';
  rowsRead: number; countsByStatus: Record<LineageStatus, number>;          // somme = rowsRead : un statut par ligne source
  bySheet: { sheet: string; rowsRead: number; countsByStatus: Record<LineageStatus, number> }[];
  tables: { name: string; rows: number }[];
  controlTotals: { name: string; sheet: string; column: string; expected: string; actual: string; ok: boolean }[];   // montants en chaîne
  rejectReasons: { code: string; count: number; sample: { sheet: string; rowNo: number }[] }[];   // code : LineageReason ; 5 exemples au plus, sans valeur
  rejectsFile?: ResourceRef; compileError?: { reason: string; path?: string }; durationMs: number; finishedAt: string };

// ---- R10 à R13 : migrations ----
export type MigrationStatus = 'applying' | 'applied' | 'failed' | 'retired';
export type MigrationState = { migrationId: MigrationId; status: MigrationStatus;
  planRef: MigrationPlanRef; tableNames: string[]; approvalId: ApprovalId; runId: RunId | null;
  appliedBy: UserId | null; appliedAt: string | null; retireUntil: string | null; retiredBy: UserId | null; retiredAt: string | null };
export type RetirePreview = {
  writesSince: { table: string; inserted: number; updated: number; deleted: number; lastAt: string | null; actors: ActorOut[] }[];  // 20 acteurs au plus
  dependents: { table: string; dependsOn: string; constraint: string }[];   // tables d'une autre migration avec une clé étrangère vers une table à retirer
  confirmDigest: Digest;                                                    // SHA-256 du JSON canonique { migrationId, writesSince (totaux), dependents }
  retireUntil: string };
export type LineageEntry = { migrationId: MigrationId; tableNames: string[]; sourceId: SourceId; versionId: string; appliedAt: string };

// ---- R14, R16, R22 : tables et historique ----
export type TableSummary = { name: string; labelFr: string | null; labelAr: string | null; access: 'members' | 'admins';
  rowCount: number; displayColumn: string | null };          // rowCount : count(*) exact
export type TableDetail = TableSummary & {
  columns: { name: string; type: 'text' | 'integer' | 'numeric' | 'boolean' | 'date' | 'timestamptz' | 'uuid';
             nullable: boolean; isGenerated: boolean; labelFr?: string; labelAr?: string }[];
  primaryKey: string[]; uniques: string[][];
  foreignKeys: { columns: string[]; references: string; referencedColumns: string[]; displayColumn: string | null }[];   // references = nom de table
  migrationId: MigrationId | null; sourceFile: ResourceRef | null };
export type HistoryEntry = { historyId: string; op: 'insert' | 'update' | 'delete'; at: string; actor: ActorOut;
  runId: RunId | null; changeSetId: ChangeSetId | null;
  oldRow: Record<string, string | number | boolean | null> | null;     // état avant le changement ; nul pour une insertion
  changedColumns: string[] };                                           // colonnes qui diffèrent entre oldRow et l'état suivant

// ---- R26, R27 : lots de changements ----
export type ChangeSetStatus = 'pending_approval' | 'applied' | 'rejected' | 'reverted' | 'failed';
export type ChangeSetSummary = { changeSetId: ChangeSetId; tableName: string; opCount: number; status: ChangeSetStatus;
  counts: { insert: number; update: number; delete: number }; errorCount: number;
  requestedBy: ActorOut; runId: RunId | null; approvalId: ApprovalId | null;
  createdAt: string; appliedAt: string | null; revertedAt: string | null };
export type ChangeSetDetail = ChangeSetSummary & { ops: RowOp[]; rowErrors: RowError[]; selectedItems: string[] | null; diff: ChangeDiff[] };
export type ChangeDiff = { index: number; op: 'insert' | 'update' | 'delete'; pk: Record<string, string | number> | null;
  before: Record<string, string | number | boolean | null> | null;     // nul pour une insertion
  after: Record<string, string | number | boolean | null> | null;      // nul pour une suppression
  changedColumns: string[]; display?: Record<string, string> };

// ---- Chapitre A, 5.2 : types de ligne des sept tables ----
export type DataSourceRow = { tenantId: TenantId; id: SourceId; fileId: FileId; versionId: string; etag: string; sha256: Digest; name: string;
  status: SourceStatus; sheets: StoredSheetInfo[] | null; profile: SourceProfile | null; runId: RunId | null;
  pinnedUntil: string; rawPurgeAt: string; createdBy: UserId; createdAt: string };
export type StoredSheetInfo = SheetInfo & { encoding?: 'utf-8' | 'windows-1256'; encodingGuessed?: boolean };   // CSV seulement
export type MigrationPlanRow = { tenantId: TenantId; id: PlanId; version: number; status: PlanStatus; digest: Digest; body: MigrationPlan;
  sourceIds: SourceId[]; openQuestions: number; report: DryRunReport | null;
  createdByKind: 'user' | 'agent' | 'system'; createdById: string; createdAt: string };
export type MigrationRow = { tenantId: TenantId; id: MigrationId; planId: PlanId; planVersion: number; planDigest: Digest; status: MigrationStatus;
  approvalId: ApprovalId; runId: RunId | null; tableNames: string[]; appliedBy: UserId | null; appliedAt: string | null;
  retireUntil: string | null; retiredBy: UserId | null; retiredAt: string | null };
export type MigrationLineageRow = { tenantId: TenantId; migrationId: MigrationId; sourceId: SourceId; sheet: string; rowNo: number;
  status: LineageStatus; targetTable: string | null; targetPk: string | null; reasonCode: LineageReason | null };
export type DataTableRow = { tenantId: TenantId; name: string; labelFr: string | null; labelAr: string | null; access: 'members' | 'admins';
  displayColumn: string | null; migrationId: MigrationId | null; sourceFile: SourceRef | null; createdAt: string };
export type ChangeSet = { tenantId: TenantId; id: ChangeSetId; tableName: string; ops: RowOp[]; opCount: number; status: ChangeSetStatus;
  requestedByKind: 'user' | 'agent' | 'system'; requestedById: string; runId: RunId | null; approvalId: ApprovalId | null;
  idempotencyKey: string; rowErrors: RowError[] | null; appliedAt: string | null; revertedAt: string | null; createdAt: string };
export type RowHistoryRow = { tenantId: TenantId; id: string; tableName: string; pk: Record<string, string | number>;
  op: 'insert' | 'update' | 'delete'; oldRow: Record<string, string | number | boolean | null> | null;
  actorKind: 'user' | 'agent' | 'operator' | 'system'; actorId: string; runId: RunId | null; changeSetId: ChangeSetId | null; at: string };

// ---- B.3 : charges utiles des quatre files ----
export type DataImportPayload = QueuePayload & { runId: RunId; sourceId?: SourceId; encoding?: 'utf-8' | 'windows-1256' };
export type DataPlanPayload   = QueuePayload & { runId: RunId; planId?: PlanId; sourceIds?: SourceId[]; attempt?: number };
export type DataDryRunPayload = QueuePayload & { runId: RunId; planId?: PlanId; version?: number; rejectsParentId?: FileId };
export type DataApplyPayload  = QueuePayload & { runId: RunId; op?: 'apply' | 'retire'; migrationId?: MigrationId };
