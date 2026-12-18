// Règles N-03 (portes d'accès à la base) et N-07 (aucune minuterie, aucun console.log) : A.1, P1-T002.
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['scripts/*.mjs', '**/node_modules/**', '**/.next/**', '**/dist/**'] },
  { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser: tseslint.parser } },
  {
    files: ['services/api/src/**/*.ts'],
    ignores: ['services/api/src/platform/db/**', 'services/api/src/platform/auth/**'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{ name: 'pg', message: 'N-03 : passer par withTenant, withTenantData, withFreeSql ou withSystem.' }],
        patterns: [{ regex: '(^|/)db/tx(\\.[jt]s)?$', message: 'N-03 : tx.ts est interne à platform/db.' }],
      }],
    },
  },
  {
    files: ['services/api/src/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', { name: 'setInterval', message: 'N-07 : aucune minuterie en mémoire.' }],
      'no-restricted-properties': ['error',
        { object: 'globalThis', property: 'setInterval', message: 'N-07 : aucune minuterie en mémoire.' },
        { object: 'console', property: 'log', message: 'Journal structuré seulement.' },
      ],
    },
  },
];
