// Plafonds et délais de P2 (fichiers). Aucun n'est configurable : une valeur fixe ne reçoit pas de réglage.

// A-7.2 : constantes « fichiers » du chapitre A.
export const MAX_FILE_BYTES = 52_428_800; // A : 50 Mo, source.too_large
export const FILE_NAME_MAX_BYTES = 255; // A : validation.invalid
export const READ_MAX_CHARS = 20_000; // A : truncated et nextCursor
export const LIST_MAX_ITEMS = 200; // A : nextCursor
export const SEARCH_MAX_RESULTS = 20; // A : liste coupée
export const RANGE_MAX_CELLS = 5_000; // A : truncated et nextCursor
export const XLSX_MAX_CELLS = 2_000_000; // A : source.too_large
export const XLSX_MAX_UNZIPPED_BYTES = 524_288_000; // A : 500 Mo, source.corrupt
export const OPENCLOUD_TIMEOUT_MS = 10_000; // A : métadonnées, listes, partages, ouverture
export const OPENCLOUD_TRANSFER_TIMEOUT_MS = 120_000; // A : flux d'octets
export const TIKA_TIMEOUT_MS = 60_000; // A
export const CONVERT_TIMEOUT_MS = 60_000; // A
export const PIN_DAYS = 30; // A
export const INDEX_CHUNK_CHARS = 1_500; // A
export const INDEX_MAX_CHUNKS = 400; // A
export const INDEX_SHEET_ROWS = 2_000; // A
export const SEARCH_CANDIDATES = 30; // A
export const SEARCH_CANDIDATES_FILTERED = 100; // A
export const SNIPPET_CHARS = 240; // A
export const OCR_MAX_PAGES = 10; // A

// B-0.3 : plafonds propres à une route ou à un outil.
export const ROUTE_BODY_MAX_BYTES = 65_536; // B : 64 Ko, validation.invalid
export const SEARCH_QUERY_MAX_CHARS = 200; // B
export const ASSISTANT_QUESTION_MAX_CHARS = 2_000; // B
export const ASSISTANT_TEXT_MAX_CHARS = 20_000; // B
export const SSE_DELTA_MAX_CHARS = 2_000; // B
export const CITATION_HOLD_CHARS = 300; // B
export const WRITE_MAX_CHARS = 1_000_000; // B
export const WRITE_RANGE_MAX_CELLS = 5_000; // B
export const CREATE_MAX_SHEETS = 20; // B
export const CREATE_MAX_CELLS = 50_000; // B
export const OUTLINE_MAX_ITEMS = 200; // B
export const OUTLINE_MAX_SHEETS = 100; // B
export const OUTLINE_MAX_HEADERS = 50; // B
export const OUTLINE_TEXT_CHARS = 200; // B
export const EXTERNAL_SHARE_MAX_DAYS = 90; // B
export const CHAT_DEFAULT_MAX_TOKENS = 2_048; // B
export const AUDIT_IMPORT_CRON = '*/5 * * * *'; // B : toutes les 5 minutes
