import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
    plugins: [
        swc.vite({
            module: { type: 'nodenext' },
        }),
        {
            // The Vitest VS Code extension forces `importDurations.limit: Infinity`,
            // which grows its end-of-run message past the 100 MiB WebSocket limit.
            name: 'no-import-durations',
            configureVitest({ project }) {
                project.config.experimental.importDurations.limit = 0;
            },
        },
    ],
    resolve: {
        tsconfigPaths: true,
    },
    test: {
        globals: true,
        environment: 'node',
        fsModuleCache: true,
        coverage: {
            enabled: false,
            provider: 'v8',
            reportsDirectory: './coverage',
            reporter: ['text', 'html', 'lcov', 'json-summary'],
            include: ['src/**/*.ts'],
            exclude: [
                'src/**/*.module.ts',
                'src/**/*.enum.ts',
                'src/**/*.interface.ts',
                'src/**/*.constant.ts',
                'src/**/*.contract.ts',
                'src/**/*.controller.ts',
                'src/**/*.processor.ts',
                'src/**/*.repository.ts',
                'src/generated/**',
                'src/migration/**',
                'src/router/**',
                'src/configs/**',
                'src/languages/**',
                'src/*.ts',
            ],
            thresholds: {
                branches: 100,
                functions: 100,
                lines: 100,
                statements: 100,
            },
        },
        projects: [
            {
                extends: true,
                test: {
                    name: 'unit',
                    include: ['test/unit/**/*.spec.ts'],
                    setupFiles: ['test/helpers/test.logger.helper.ts'],
                    isolate: true,
                    maxWorkers: 4,
                    restoreMocks: true,
                    mockReset: true,
                    testTimeout: 5000,
                    sequence: { groupOrder: 0 },
                },
            },
            {
                extends: true,
                test: {
                    name: 'integration',
                    include: ['test/integration/**/*.spec.ts'],
                    setupFiles: ['test/helpers/test.logger.helper.ts'],
                    sequence: { groupOrder: 1 },
                },
            },
        ],
    },
});
