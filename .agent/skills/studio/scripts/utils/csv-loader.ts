/**
 * CSV Loader Utility - Studio Scripts
 * ====================================
 * Zero-dependency RFC-4180 CSV parser with UTF-8 BOM and CRLF/LF support.
 */

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StudioError, type CSVRow } from '../types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Data directory path (relative to scripts/)
export const DATA_DIR = join(__dirname, '..', '..', 'data');

export type { CSVRow } from '../types.ts';

export interface ParseCsvOptions {
    trim?: boolean;
    skipEmptyLines?: boolean;
    relaxColumnCount?: boolean;
}

/**
 * Parse RFC-4180 CSV text into string[][] rows without external dependencies.
 * Handles UTF-8 BOM, CRLF/LF/CR newlines, quoted fields with embedded commas
 * and newlines, escaped double quotes (""), trimming, and empty-line skipping.
 */
export function parseCsvRows(input: string, options: ParseCsvOptions = {}): string[][] {
    const trim = options.trim ?? true;
    const skipEmptyLines = options.skipEmptyLines ?? true;
    const content = input.charCodeAt(0) === 0xFEFF ? input.slice(1) : input;

    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let leadingWhitespace = '';
    let inField = false;
    let fieldStarted = false;
    let inQuotes = false;
    let afterClosingQuote = false;
    let rowHadQuotes = false;
    let line = 1;
    let quoteStartLine = 1;

    const pushField = (): void => {
        const value = inQuotes || afterClosingQuote
            ? (trim ? field.trim() : field)
            : (trim ? (leadingWhitespace + field).trim() : leadingWhitespace + field);
        row.push(value);
        field = '';
        leadingWhitespace = '';
        fieldStarted = false;
        afterClosingQuote = false;
    };

    const pushRow = (): void => {
        const isBlank = row.length === 1 && row[0] === '' && !rowHadQuotes;
        if (!skipEmptyLines || !isBlank) {
            rows.push(row);
        }
        row = [];
        inField = false;
        rowHadQuotes = false;
    };

    for (let i = 0; i < content.length; i += 1) {
        const ch = content[i];

        if (inQuotes) {
            if (ch === '"') {
                if (content[i + 1] === '"') {
                    field += '"';
                    i += 1;
                } else {
                    inQuotes = false;
                    afterClosingQuote = true;
                }
            } else {
                if (ch === '\n' || (ch === '\r' && content[i + 1] !== '\n')) {
                    line += 1;
                }
                field += ch;
            }
            continue;
        }

        if (afterClosingQuote) {
            if (ch === ',') {
                pushField();
                inField = true;
                continue;
            }
            if (ch === '\r' || ch === '\n') {
                if (ch === '\r' && content[i + 1] === '\n') i += 1;
                pushField();
                pushRow();
                line += 1;
                continue;
            }
            if (trim && (ch === ' ' || ch === '\t')) {
                continue;
            }
            throw new Error(`Invalid closing quote at line ${line}`);
        }

        if (ch === ',') {
            pushField();
            inField = true;
            continue;
        }

        if (ch === '\r' || ch === '\n') {
            if (ch === '\r' && content[i + 1] === '\n') i += 1;
            if (inField || row.length > 0 || field.length > 0 || leadingWhitespace.length > 0) {
                pushField();
                pushRow();
            } else if (!skipEmptyLines) {
                rows.push(['']);
            }
            line += 1;
            continue;
        }

        if (!fieldStarted && (ch === ' ' || ch === '\t')) {
            leadingWhitespace += ch;
            inField = true;
            continue;
        }

        if (ch === '"') {
            if (!fieldStarted && (trim || leadingWhitespace.length === 0)) {
                inQuotes = true;
                inField = true;
                fieldStarted = true;
                rowHadQuotes = true;
                leadingWhitespace = '';
                quoteStartLine = line;
                continue;
            }
            throw new Error(`Invalid opening quote at line ${line}`);
        }

        inField = true;
        fieldStarted = true;
        field += ch;
    }

    if (inQuotes) {
        throw new Error(`Unterminated quoted field starting at line ${quoteStartLine}`);
    }

    if (inField || row.length > 0 || afterClosingQuote) {
        pushField();
        pushRow();
    }

    return rows;
}

/**
 * Parse RFC-4180 CSV text into header-mapped CSVRow records.
 */
export function parseCsvRecords(input: string, options: ParseCsvOptions = {}): CSVRow[] {
    const relaxColumnCount = options.relaxColumnCount ?? true;
    const rows = parseCsvRows(input, options);
    if (rows.length === 0) return [];

    const headers = rows[0];
    const records: CSVRow[] = [];
    for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
        const values = rows[rowIndex];
        if (!relaxColumnCount && values.length !== headers.length) {
            throw new Error(
                `Row ${rowIndex + 1} has ${values.length} columns; expected ${headers.length}`,
            );
        }
        const record: CSVRow = {};
        for (let col = 0; col < headers.length; col += 1) {
            record[headers[col]] = values[col] ?? '';
        }
        records.push(record);
    }

    return records;
}

/**
 * Load CSV file and return array of objects
 */
export async function loadCSV(filepath: string): Promise<CSVRow[]> {
    try {
        const fullPath = join(DATA_DIR, filepath);
        const content = await readFile(fullPath, 'utf-8');
        return parseCsvRecords(content, {
            trim: true,
            skipEmptyLines: true,
            relaxColumnCount: true,
        });
    } catch (error: unknown) {
        const cause = error instanceof Error ? error.message : String(error);
        throw new StudioError(
            'ERR_DATABASE_LOAD',
            `Unable to load Studio database: ${filepath}`,
            true,
            { source: filepath, operation: 'load_csv', cause }
        );
    }
}

/**
 * Load CSV and check if file exists
 */
export type SafeCSVResult =
    | { ok: true; data: CSVRow[] }
    | { ok: false; error: StudioError };

export async function loadCSVSafe(filepath: string): Promise<SafeCSVResult> {
    try {
        const data = await loadCSV(filepath);
        return { ok: true, data };
    } catch (error: unknown) {
        const studioError = error instanceof StudioError
            ? error
            : new StudioError('ERR_DATABASE_LOAD', `Unable to load Studio database: ${filepath}`, true);
        return { ok: false, error: studioError };
    }
}
