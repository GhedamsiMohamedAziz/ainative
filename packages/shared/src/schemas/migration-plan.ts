// MigrationPlan version 2 et types associés (P3, chapitre A, section 5.7) ; schémas JSON MIGRATION_PLAN_SCHEMA et
// PLAN_SUGGESTION_SCHEMA (additionalProperties: false partout), employés par R06, R15, validatePlan et la sortie de chat().
// Schémas autonomes (aucune référence externe) : la sortie de chat() les reçoit tels quels.
import type { PlanQuestion, SourceRef } from './data.js';

export type PgType = 'text' | 'integer' | 'numeric' | 'boolean' | 'date' | 'timestamptz' | 'uuid';
export type TransformName = 'text' | 'integer' | 'decimal' | 'percent' | 'date' | 'timestamp' | 'boolean' | 'uuid'
  | 'phone_tn' | 'tax_id_tn' | 'map_values' | 'arabic_digits';
export type NormalizerName = 'norm_key' | 'norm_name' | 'phone_tn' | 'tax_id_tn';
export type AmountStyle = 'comma_decimal' | 'point_decimal' | 'point_thousands';
export type TransformCall =
  | { name: 'text'; params?: { case?: 'upper' | 'lower' } }
  | { name: 'integer' } | { name: 'uuid' } | { name: 'phone_tn' } | { name: 'tax_id_tn' } | { name: 'arabic_digits' }
  | { name: 'decimal' | 'percent'; params: { style?: AmountStyle } }                          // style absent : question amount_format ouverte
  | { name: 'date' | 'timestamp'; params: { order?: 'dmy' | 'mdy' | 'ymd'; pivot?: 1950 | 1970 | 2000 } }   // absents : questions date_order, century_pivot
  | { name: 'boolean'; params?: { trueValues?: string[]; falseValues?: string[] } }
  | { name: 'map_values'; params: { map: Record<string, string[]>; otherwise: 'reject' | 'keep' | 'null' } };
export type Label = { fr?: string; ar?: string };                      // 80 caractères au plus chacun

export type MigrationPlan = {
  version: 2;                                                          // version du format, pas du plan
  description?: string;                                                // 2 000 caractères au plus ; donnée de la demande, jamais consigne
  sources: SourceRef[];                                                // 0 à 10 ; vide = table sans source ; non modifiable par R06
  tables: PlanTable[];                                                 // 1 à 50
  entities: PlanEntity[];
  splits: PlanSplit[];
  controlTotals: PlanControlTotal[];
  questions: PlanQuestion[];                                           // écrites par le serveur seulement ; non modifiables par R06
};
export type PlanTable = {
  name: string;                                                        // motif TableName ; unique dans le plan ; absent de data_tables
  label: Label;
  from?: PlanTableSource;                                              // absent : table sans source (aucune ligne chargée)
  columns: PlanColumn[];                                               // 1 à 200
  primaryKey: { kind: 'generated' } | { kind: 'columns'; columns: string[] };
  uniques: string[][];
  checks: PlanCheck[];
  foreignKeys: PlanForeignKey[];
  displayColumn?: string;
};
export type PlanTableSource = {
  source: number;                                                      // indice dans sources
  sheet: string; region: string;                                       // identifiant de Region ('r1'…)
  rowFilters: RowFilterRule[];
  distinctOn?: string[];                                               // découpage : une ligne par combinaison distincte de ces colonnes du plan
};
export type RowFilterRule =
  | { kind: 'skip_total_rows' }                                        // lignes de Region.totalRows
  | { kind: 'skip_rows'; rows: number[] }                              // numéros de ligne de la feuille ; 500 au plus
  | { kind: 'skip_if_empty'; cols: number[] }                          // ligne ignorée si toutes ces colonnes sont vides
  | { kind: 'keep_if_in' | 'skip_if_in'; col: number; values: string[] };   // comparaison après aziz_tf_norm_key ; 100 valeurs au plus
export type PlanColumn = {
  name: string;                                                        // motif ColumnName ; unique dans la table
  label: Label;
  type: PgType;
  nullable: boolean;
  source?: { col: number; fillDown?: boolean };                        // col : colonne de la feuille (1 = première) ; absent : colonne sans source
  transform?: TransformCall;                                           // obligatoire si source est présent ; compatible avec type
  nullValues?: string[];                                               // valeurs traitées comme vides ('-', 'N/A', 'néant') ; 20 au plus
};
export type PlanCheck =
  | { column: string; op: 'gt' | 'gte' | 'lt' | 'lte'; value: number }
  | { column: string; op: 'in'; values: string[] }                     // 100 valeurs au plus
  | { column: string; op: 'not_empty' };
export type PlanForeignKey = {
  column: string;                                                      // une seule colonne en version 1
  references: { table: string; column: string };                       // table du plan, ou table déjà présente dans t_<hex>
  resolve?: {                                                          // absent : la colonne source porte déjà la clé
    fromCol: number;                                                   // colonne de la feuille qui porte la valeur lisible
    by: { lookupColumn: string; normalizer: NormalizerName } | { mapping: true };   // mapping : table de correspondance de l'entité référencée
    ifMissing?: 'reject_row' | 'null_value' | 'create_parent';         // absent : question fk_unresolved ouverte
  };
  onDelete: 'restrict' | 'set_null';
};
export type PlanEntity = {
  table: string;
  matchKeys: { column: string; normalizer: NormalizerName; kind: 'exact' | 'similar' }[];   // dans l'ordre d'essai ; 'similar' : pg_trgm ≥ 0,85
  survivorship: 'first_row' | 'most_complete';                         // ligne survivante d'une grappe fusionnée
  mappingTable: string;                                                // nom de la table de correspondance créée
  clusters: EntityCluster[];                                           // 5 000 au plus
};
export type EntityCluster = { questionId: string; members: { sheet: string; rowNo: number }[]; score: number;
  reason: 'exact_key' | 'similar_name'; decision: 'pending' | 'merge' | 'keep_separate' };
export type PlanSplit = {
  table: string;                                                       // table de liaison créée
  from: { table: string; col: number; separators: ('+' | ',' | ';' | '/' | '|' | '\n')[]; inheritPrefix: boolean };
  references: { table: string; lookupColumn: string; normalizer: NormalizerName };
  ifMissing: 'reject_row' | 'skip_value';
};
export type PlanControlTotal = {
  name: string;                                                        // libellé lu dans la ligne de total ('TOTAL 2019')
  table: string; column: string;                                       // colonne numérique sommée
  sheet: string; rowNo: number; col: number;                           // cellule qui porte le total attendu
  scope: { fromRow: number; toRow: number };                           // lignes sources couvertes par ce total
};

// Sortie du modèle de structuration : opérations fermées, appliquées par applySuggestion puis validées.
export type PlanSuggestion = { operations: SuggestionOp[] };           // 100 au plus
export type SuggestionOp =
  | { op: 'add_table'; name: string; label?: Label; primaryKey?: string[];                  // plan sans source seulement
      columns: { name: string; type: PgType; nullable: boolean; unique?: boolean; label?: Label }[] }
  | { op: 'rename_table'; table: string; name: string; label?: Label }
  | { op: 'rename_column'; table: string; column: string; name: string; label?: Label }
  | { op: 'set_type'; table: string; column: string; type: PgType; transform: TransformCall }
  | { op: 'ignore_column'; table: string; column: string }
  | { op: 'add_foreign_key'; table: string; column: string; references: { table: string; column: string }; lookupColumn?: string; normalizer?: NormalizerName }
  | { op: 'split_table'; table: string; newTable: string; columns: string[]; distinctOn: string[] }
  | { op: 'add_split'; table: string; column: string; separators: PlanSplit['from']['separators']; references: PlanSplit['references'] }
  | { op: 'mark_entity'; table: string; matchKeys: PlanEntity['matchKeys'] }
  | { op: 'set_display_column'; table: string; column: string };

export type LineageReason =
  | 'required_empty' | 'integer_invalid' | 'decimal_invalid' | 'date_invalid' | 'boolean_invalid' | 'uuid_invalid'      // rejected
  | 'phone_invalid' | 'tax_id_invalid' | 'value_unmapped' | 'key_duplicate' | 'unique_duplicate' | 'fk_unresolved'
  | 'check_failed' | 'split_unresolved'
  | 'total_row' | 'filtered' | 'header_row' | 'outside_region' | 'sheet_unused'                                           // ignored
  | 'entity_merged' | 'distinct_duplicate';                                                                               // merged

// ---- Schémas JSON -----------------------------------------------------------
// piggy: bornes sans chiffre au chapitre A (uniques, checks, clés étrangères, questions, membres de grappe) fixées large ici ;
// à resserrer dans limits.ts si une mesure le demande.
const ref = (name: string) => ({ $ref: `#/$defs/${name}` }) as const;
const ident = ref('Ident');
const str = (maxLength: number) => ({ type: 'string', minLength: 1, maxLength }) as const;
const strings = (maxItems: number, maxLength = 200) => ({ type: 'array', maxItems, items: { type: 'string', maxLength } }) as const;
const idents = (maxItems: number) => ({ type: 'array', maxItems, items: ident }) as const;
const pos = { type: 'integer', minimum: 1 } as const;
const sheet = str(255);
const obj = <const P extends Record<string, unknown>, const R extends readonly string[]>(properties: P, required: R) =>
  ({ type: 'object', additionalProperties: false, required, properties }) as const;

const planDefs = {
  Ident: { type: 'string', pattern: '^[a-z][a-z0-9_]{0,62}$' },
  Label: obj({ fr: { type: 'string', maxLength: 80 }, ar: { type: 'string', maxLength: 80 } }, []),
  PgType: { enum: ['text', 'integer', 'numeric', 'boolean', 'date', 'timestamptz', 'uuid'] },
  TransformName: { enum: ['text', 'integer', 'decimal', 'percent', 'date', 'timestamp', 'boolean', 'uuid',
    'phone_tn', 'tax_id_tn', 'map_values', 'arabic_digits'] },
  NormalizerName: { enum: ['norm_key', 'norm_name', 'phone_tn', 'tax_id_tn'] },
  LineageReason: { enum: ['required_empty', 'integer_invalid', 'decimal_invalid', 'date_invalid', 'boolean_invalid', 'uuid_invalid',
    'phone_invalid', 'tax_id_invalid', 'value_unmapped', 'key_duplicate', 'unique_duplicate', 'fk_unresolved', 'check_failed',
    'split_unresolved', 'total_row', 'filtered', 'header_row', 'outside_region', 'sheet_unused', 'entity_merged', 'distinct_duplicate'] },
  TransformCall: { oneOf: [
    obj({ name: { const: 'text' }, params: obj({ case: { enum: ['upper', 'lower'] } }, []) }, ['name']),
    obj({ name: { enum: ['integer', 'uuid', 'phone_tn', 'tax_id_tn', 'arabic_digits'] } }, ['name']),
    obj({ name: { enum: ['decimal', 'percent'] },
      params: obj({ style: { enum: ['comma_decimal', 'point_decimal', 'point_thousands'] } }, []) }, ['name', 'params']),
    obj({ name: { enum: ['date', 'timestamp'] },
      params: obj({ order: { enum: ['dmy', 'mdy', 'ymd'] }, pivot: { enum: [1950, 1970, 2000] } }, []) }, ['name', 'params']),
    obj({ name: { const: 'boolean' }, params: obj({ trueValues: strings(20, 50), falseValues: strings(20, 50) }, []) }, ['name']),
    obj({ name: { const: 'map_values' }, params: obj({
      map: { type: 'object', additionalProperties: false, maxProperties: 100, patternProperties: { '^.{1,200}$': strings(100) } },
      otherwise: { enum: ['reject', 'keep', 'null'] } }, ['map', 'otherwise']) }, ['name', 'params']),
  ] },
  SourceRef: obj({ tenantId: { type: 'string', pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' },
    type: { const: 'file' }, id: str(512), version: str(128), sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' },
    sheets: strings(100, 255) }, ['tenantId', 'type', 'id', 'version', 'sha256']),
  RowFilterRule: { oneOf: [
    obj({ kind: { const: 'skip_total_rows' } }, ['kind']),
    obj({ kind: { const: 'skip_rows' }, rows: { type: 'array', maxItems: 500, items: pos } }, ['kind', 'rows']),
    obj({ kind: { const: 'skip_if_empty' }, cols: { type: 'array', minItems: 1, maxItems: 200, items: pos } }, ['kind', 'cols']),
    obj({ kind: { enum: ['keep_if_in', 'skip_if_in'] }, col: pos, values: strings(100) }, ['kind', 'col', 'values']),
  ] },
  PlanColumn: obj({ name: ident, label: ref('Label'), type: ref('PgType'), nullable: { type: 'boolean' },
    source: obj({ col: pos, fillDown: { type: 'boolean' } }, ['col']), transform: ref('TransformCall'),
    nullValues: strings(20, 50) }, ['name', 'label', 'type', 'nullable']),
  PlanCheck: { oneOf: [
    obj({ column: ident, op: { enum: ['gt', 'gte', 'lt', 'lte'] }, value: { type: 'number' } }, ['column', 'op', 'value']),
    obj({ column: ident, op: { const: 'in' }, values: strings(100) }, ['column', 'op', 'values']),
    obj({ column: ident, op: { const: 'not_empty' } }, ['column', 'op']),
  ] },
  ColumnRef: obj({ table: ident, column: ident }, ['table', 'column']),
  PlanForeignKey: obj({ column: ident, references: ref('ColumnRef'),
    resolve: obj({ fromCol: pos,
      by: { oneOf: [obj({ lookupColumn: ident, normalizer: ref('NormalizerName') }, ['lookupColumn', 'normalizer']),
        obj({ mapping: { const: true } }, ['mapping'])] },
      ifMissing: { enum: ['reject_row', 'null_value', 'create_parent'] } }, ['fromCol', 'by']),
    onDelete: { enum: ['restrict', 'set_null'] } }, ['column', 'references', 'onDelete']),
  PlanTable: obj({ name: ident, label: ref('Label'),
    from: obj({ source: { type: 'integer', minimum: 0, maximum: 9 }, sheet, region: { type: 'string', pattern: '^r[0-9]{1,4}$' },
      rowFilters: { type: 'array', maxItems: 50, items: ref('RowFilterRule') }, distinctOn: { ...idents(200), minItems: 1 } },
    ['source', 'sheet', 'region', 'rowFilters']),
    columns: { type: 'array', minItems: 1, maxItems: 200, items: ref('PlanColumn') },
    primaryKey: { oneOf: [obj({ kind: { const: 'generated' } }, ['kind']),
      obj({ kind: { const: 'columns' }, columns: { ...idents(4), minItems: 1 } }, ['kind', 'columns'])] },
    uniques: { type: 'array', maxItems: 50, items: { ...idents(4), minItems: 1 } },
    checks: { type: 'array', maxItems: 200, items: ref('PlanCheck') },
    foreignKeys: { type: 'array', maxItems: 200, items: ref('PlanForeignKey') },
    displayColumn: ident }, ['name', 'label', 'columns', 'primaryKey', 'uniques', 'checks', 'foreignKeys']),
  MatchKeys: { type: 'array', minItems: 1, maxItems: 10, items: obj({ column: ident, normalizer: ref('NormalizerName'),
    kind: { enum: ['exact', 'similar'] } }, ['column', 'normalizer', 'kind']) },
  SheetRow: obj({ sheet, rowNo: pos }, ['sheet', 'rowNo']),
  PlanEntity: obj({ table: ident, matchKeys: ref('MatchKeys'), survivorship: { enum: ['first_row', 'most_complete'] }, mappingTable: ident,
    clusters: { type: 'array', maxItems: 5000, items: obj({ questionId: { type: 'string', pattern: '^q-[0-9a-f]{8}$' },
      members: { type: 'array', minItems: 2, maxItems: 1000, items: ref('SheetRow') }, score: { type: 'number', minimum: 0, maximum: 1 },
      reason: { enum: ['exact_key', 'similar_name'] }, decision: { enum: ['pending', 'merge', 'keep_separate'] } },
    ['questionId', 'members', 'score', 'reason', 'decision']) } },
  ['table', 'matchKeys', 'survivorship', 'mappingTable', 'clusters']),
  Separators: { type: 'array', minItems: 1, maxItems: 6, uniqueItems: true, items: { enum: ['+', ',', ';', '/', '|', '\n'] } },
  SplitReferences: obj({ table: ident, lookupColumn: ident, normalizer: ref('NormalizerName') }, ['table', 'lookupColumn', 'normalizer']),
  PlanSplit: obj({ table: ident,
    from: obj({ table: ident, col: pos, separators: ref('Separators'), inheritPrefix: { type: 'boolean' } },
      ['table', 'col', 'separators', 'inheritPrefix']),
    references: ref('SplitReferences'), ifMissing: { enum: ['reject_row', 'skip_value'] } }, ['table', 'from', 'references', 'ifMissing']),
  PlanControlTotal: obj({ name: str(200), table: ident, column: ident, sheet, rowNo: pos, col: pos,
    scope: obj({ fromRow: pos, toRow: pos }, ['fromRow', 'toRow']) }, ['name', 'table', 'column', 'sheet', 'rowNo', 'col', 'scope']),
  Params: { type: 'object', additionalProperties: false, maxProperties: 20,
    patternProperties: { '^[A-Za-z0-9_]{1,64}$': { type: ['string', 'number'], maxLength: 200 } } },
  // PlanQuestion est déclaré au chapitre B (R05) ; son type vit dans data.ts.
  PlanQuestion: obj({ id: { type: 'string', pattern: '^q-[0-9a-f]{8}$' },
    kind: { enum: ['date_order', 'century_pivot', 'amount_format', 'entity_merge', 'fk_unresolved', 'header_choice', 'csv_encoding'] },
    sheet, column: str(200), table: ident, textKey: str(200), params: ref('Params'),
    options: { type: 'array', minItems: 1, maxItems: 20, items: obj({ id: str(64), labelKey: str(200), params: ref('Params') }, ['id', 'labelKey']) },
    evidence: { type: 'array', maxItems: 20, items: obj({ sheet, rowNo: pos, display: { type: 'string', maxLength: 200 } }, ['sheet', 'rowNo', 'display']) },
    answer: obj({ optionId: str(64), answeredBy: str(64), answeredAt: str(40) }, ['optionId', 'answeredBy', 'answeredAt']) },
  ['id', 'kind', 'textKey', 'params', 'options']),
} as const;

export const MIGRATION_PLAN_SCHEMA = {
  $defs: planDefs,
  ...obj({
    version: { const: 2 },
    description: { type: 'string', maxLength: 2000 },
    sources: { type: 'array', maxItems: 10, items: ref('SourceRef') },
    tables: { type: 'array', minItems: 1, maxItems: 50, items: ref('PlanTable') },
    entities: { type: 'array', maxItems: 50, items: ref('PlanEntity') },
    splits: { type: 'array', maxItems: 50, items: ref('PlanSplit') },
    controlTotals: { type: 'array', maxItems: 500, items: ref('PlanControlTotal') },
    questions: { type: 'array', maxItems: 10000, items: ref('PlanQuestion') },
  }, ['version', 'sources', 'tables', 'entities', 'splits', 'controlTotals', 'questions']),
} as const;

const suggestedColumn = obj({ name: ident, type: ref('PgType'), nullable: { type: 'boolean' }, unique: { type: 'boolean' }, label: ref('Label') },
  ['name', 'type', 'nullable']);

export const PLAN_SUGGESTION_SCHEMA = {
  $defs: planDefs,
  ...obj({ operations: { type: 'array', maxItems: 100, items: { oneOf: [
    obj({ op: { const: 'add_table' }, name: ident, label: ref('Label'), primaryKey: { ...idents(4), minItems: 1 },
      columns: { type: 'array', minItems: 1, maxItems: 200, items: suggestedColumn } }, ['op', 'name', 'columns']),
    obj({ op: { const: 'rename_table' }, table: ident, name: ident, label: ref('Label') }, ['op', 'table', 'name']),
    obj({ op: { const: 'rename_column' }, table: ident, column: ident, name: ident, label: ref('Label') }, ['op', 'table', 'column', 'name']),
    obj({ op: { const: 'set_type' }, table: ident, column: ident, type: ref('PgType'), transform: ref('TransformCall') },
      ['op', 'table', 'column', 'type', 'transform']),
    obj({ op: { const: 'ignore_column' }, table: ident, column: ident }, ['op', 'table', 'column']),
    obj({ op: { const: 'add_foreign_key' }, table: ident, column: ident, references: ref('ColumnRef'), lookupColumn: ident,
      normalizer: ref('NormalizerName') }, ['op', 'table', 'column', 'references']),
    obj({ op: { const: 'split_table' }, table: ident, newTable: ident, columns: { ...idents(200), minItems: 1 },
      distinctOn: { ...idents(200), minItems: 1 } }, ['op', 'table', 'newTable', 'columns', 'distinctOn']),
    obj({ op: { const: 'add_split' }, table: ident, column: ident, separators: ref('Separators'), references: ref('SplitReferences') },
      ['op', 'table', 'column', 'separators', 'references']),
    obj({ op: { const: 'mark_entity' }, table: ident, matchKeys: ref('MatchKeys') }, ['op', 'table', 'matchKeys']),
    obj({ op: { const: 'set_display_column' }, table: ident, column: ident }, ['op', 'table', 'column']),
  ] } } }, ['operations']),
} as const;
