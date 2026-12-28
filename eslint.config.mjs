import js from '@eslint/js';
import globals from 'globals';

export default [
    {ignores: ['node_modules/**', '.wrangler/**', '.firebase/**']},
    js.configs.recommended,
    {
        files: ['*.js'],
        ignores: ['sw.js'],
        languageOptions: {sourceType: 'script', globals: globals.browser}
    },
    {
        files: ['cloud.js'],
        languageOptions: {
            globals: {
                accountWorkspace: 'readonly',
                clearStorageIssue: 'readonly',
                input: 'readonly',
                isStoredFocusRecord: 'readonly',
                isTimerLocked: 'readonly',
                openWorkspace: 'readonly',
                renderTasks: 'readonly',
                reportDateInput: 'readonly',
                setStorageIssue: 'readonly',
                setWorkspaceRecords: 'readonly',
                setWorkspaceTasks: 'readonly'
            }
        }
    },
    {
        files: ['sw.js'],
        languageOptions: {sourceType: 'script', globals: globals.serviceworker}
    },
    {
        files: ['scripts/**/*.mjs'],
        languageOptions: {globals: globals.node}
    }
];
