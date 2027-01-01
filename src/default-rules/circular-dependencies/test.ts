import { validateRegistries, createNodeName, getCommonPrefix, circularDependenciesRule } from './index';
import type { FileToData, FileToDependency } from '../../types';

describe('circular-dependencies', () => {
    describe('createNodeName', () => {
        it('should use commonPrefix as name when node is root', () => {
            expect(createNodeName('prefix/', 'prefix/')).toBe('prefix/');
        });
        it('should use node without commonPrefix if present', () => {
            expect(createNodeName('prefix/node', 'prefix/')).toBe('node');
        });
        it('should use node as name when commonPrefix is not set', () => {
            expect(createNodeName('prefix/node', '')).toBe('prefix/node');
        });
    });
    describe('validateRegistries', () => {
        it('should return array when string is set', () => {
            expect(validateRegistries('registry')).toEqual(['registry']);
        });
        it('should return array when array is used', () => {
            expect(validateRegistries(['registry', 'registry'])).toEqual(['registry', 'registry']);
        });
        it('should return empty array when registries are not set', () => {
            expect(validateRegistries(undefined)).toEqual([]);
        });
        it('should return error when registries are invalid', () => {
            expect(() => {
                // eslint-disable-next-line @typescript-eslint/ban-ts-comment
                // @ts-ignore - testing invalid configuration
                validateRegistries(1);
            }).toThrow(new Error('Invalid config: registries should be an array or a string'));
        });
    });

    describe('getCommonPrefix', () => {
        it('should return empty string for an empty array', () => {
            expect(getCommonPrefix([])).toBe('');
        });

        it('should return the shared directory prefix for multiple files', () => {
            // Two files in the same directory – existing multi-file cycle behaviour
            expect(getCommonPrefix(['/project/src/A.js', '/project/src/B.js'])).toBe('/project/src/');
        });

        it('should trim to the parent directory for a single file (self-reference)', () => {
            // A single-node cycle (self-reference) – the fix ensures node labels
            // show just the filename rather than the full path
            expect(getCommonPrefix(['/project/src/A.js'])).toBe('/project/src/');
        });

        it('should return the shared directory when files share a filename prefix', () => {
            // Files whose names share a common prefix (e.g. commonA.js / commonB.js)
            // should use the directory, not the partial filename prefix
            expect(getCommonPrefix(['/a/b/commonA.js', '/a/b/commonB.js'])).toBe('/a/b/');
        });
    });

    describe('circularDependenciesRule self-reference', () => {
        it('should report a self-referencing file in the DOT output with its filename', () => {
            // Regression test for https://github.com/atlassian/stricter/issues/48
            // Before the fix: node name in the DOT output was the full path,
            // making the output redundant / unreadable for single-node cycles.
            const filePath = '/project/src/A.js';
            const files: FileToData = { [filePath]: { source: "import './A';" } };
            const dependencies: FileToDependency = { [filePath]: [filePath] };

            const result = circularDependenciesRule.onProject({
                files,
                dependencies,
                rootPath: '/project/src',
            });

            expect(result.length).toBeGreaterThan(0);
            const message = (result[0] as { message: string }).message;

            // The DOT output should mention the file name, not be empty
            expect(message).toContain('A.js');
            // The node label should NOT be empty string
            expect(message).not.toMatch(/""\s*->/);
        });
    });

});
