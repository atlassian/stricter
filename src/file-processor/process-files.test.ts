/**
 * Tests for the directory-skip guard in processFiles.
 * Regression test for https://github.com/atlassian/stricter/issues/89
 *
 * Before the fix, passing a directory path to processFiles (and by extension
 * the public parseDependencies API) caused Node.js to throw:
 *   "EISDIR: illegal operation on a directory, read"
 * because fs.readFileSync does not accept directory paths.
 */

import * as os from 'os';
import * as path from 'path';
import * as fs from 'fs';
import { processFiles } from '.';
import type { CacheManager, CacheContents, Logger } from '../types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeLogger(): Logger & { errors: string[] } {
    const errors: string[] = [];
    return {
        debug: jest.fn(),
        log: jest.fn(),
        error: (msg: any) => errors.push(String(msg)),
        errors,
    };
}

function makeCacheManager(): CacheManager {
    let store: CacheContents = { filesData: {} };
    return {
        clear: () => {
            store = { filesData: {} };
        },
        get: () => store,
        set: (contents) => {
            store = contents;
        },
    };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('processFiles', () => {
    let tmpDir: string;

    beforeEach(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stricter-test-'));
    });

    afterEach(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('does not throw when a directory path is included in the file list', () => {
        // The directory itself is in the list -- this was the crash scenario.
        expect(() => {
            processFiles(
                [tmpDir],
                makeCacheManager(),
                makeLogger(),
                {},
            );
        }).not.toThrow();
    });

    it('skips directory entries and returns only file data', () => {
        const filePath = path.join(tmpDir, 'index.js');
        fs.writeFileSync(filePath, 'const x = 1;');

        const result = processFiles(
            [filePath, tmpDir],
            makeCacheManager(),
            makeLogger(),
            {},
        );

        // Only the real file should be present in the result.
        expect(Object.keys(result)).toEqual([filePath]);
        expect(result[tmpDir]).toBeUndefined();
    });

    it('does not emit an error log entry when a directory is silently skipped', () => {
        const logger = makeLogger();

        processFiles(
            [tmpDir],
            makeCacheManager(),
            logger,
            {},
        );

        // Directories are skipped silently -- no error should be logged.
        expect(logger.errors).toHaveLength(0);
    });

    it('logs an error and skips a path that does not exist', () => {
        const nonExistent = path.join(tmpDir, 'does-not-exist.js');
        const logger = makeLogger();

        expect(() => {
            processFiles(
                [nonExistent],
                makeCacheManager(),
                logger,
                {},
            );
        }).not.toThrow();

        expect(logger.errors.length).toBeGreaterThan(0);
        expect(logger.errors[0]).toContain('does-not-exist.js');
    });
});
