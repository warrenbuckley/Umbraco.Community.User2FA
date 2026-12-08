import { defineConfig, devices } from '@playwright/test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { E2E } from './tests/e2e/e2e-env.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const STORAGE_STATE = join(here, 'tests/e2e/.auth/admin.json');

// The Umbraco acceptance test helpers save the admin session back to this file after each test.
process.env.STORAGE_STATE_PATH = STORAGE_STATE;

export default defineConfig({
	testDir: './tests/e2e',
	timeout: 60_000,
	expect: { timeout: 15_000 },
	fullyParallel: false,
	workers: 1,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'line' : [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: E2E.url,
		ignoreHTTPSErrors: true,
		testIdAttribute: 'data-mark',
		trace: 'retain-on-failure',
		...devices['Desktop Chrome'],
	},
	projects: [
		{ name: 'setup', testMatch: '**/*.setup.ts' },
		// The testhelpers' umbracoApi reads the admin token from the `page` fixture's context, so that page is the admin.
		// Tests sign users in through the separate, signed-out `userPage` fixture (tests/e2e/helpers.ts).
		{ name: 'e2e', testMatch: '**/*.spec.ts', dependencies: ['setup'], use: { storageState: STORAGE_STATE } },
	],
	webServer: {
		command: 'node tests/e2e/start-site.mjs',
		url: `${E2E.url}/umbraco`,
		ignoreHTTPSErrors: true,
		// Fresh database + unattended install + client build.
		timeout: 300_000,
		reuseExistingServer: !process.env.CI && !!process.env.E2E_REUSE_SITE,
		stdout: 'ignore',
		stderr: 'pipe',
	},
});
