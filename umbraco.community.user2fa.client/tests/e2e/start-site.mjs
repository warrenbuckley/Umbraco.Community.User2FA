// Starts the Website project for the Playwright E2E run (used as Playwright's webServer command).
// Uses a throwaway SQLite database in tests/e2e/.e2e-data, recreated on every run, so your dev database is
// never touched. The site is installed unattended with the E2E admin user, and the test-only second 2FA
// provider (Website/E2E/FixedCodeTwoFactorProvider.cs) is switched on.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { E2E } from './e2e-env.mjs';

// realpath: the .NET static web assets build compares paths case-sensitively, so use the on-disk casing.
const here = realpathSync.native(dirname(fileURLToPath(import.meta.url)));
const clientDir = resolve(here, '../..');
const repoRoot = resolve(clientDir, '..');
const dataDir = join(here, '.e2e-data');

rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });

// Test the current client code, not whatever was last built into wwwroot.
const build = spawnSync('npm', ['run', 'build'], { cwd: clientDir, stdio: 'inherit', shell: process.platform === 'win32' });
if (build.status !== 0) process.exit(build.status ?? 1);

const env = {
	...process.env,
	// MSBuild trusts PWD; if a terminal was opened with different casing (e.g. ~/code vs ~/Code on macOS)
	// the static web assets step fails to match the RCL project reference.
	PWD: repoRoot,
	ASPNETCORE_ENVIRONMENT: 'Development',
	ASPNETCORE_URLS: E2E.url,
	ConnectionStrings__umbracoDbDSN: `Data Source=${join(dataDir, 'Umbraco.sqlite.db')};Cache=Shared;Foreign Keys=True;Pooling=True`,
	ConnectionStrings__umbracoDbDSN_ProviderName: 'Microsoft.Data.Sqlite',
	Umbraco__CMS__Unattended__InstallUnattended: 'true',
	Umbraco__CMS__Unattended__UnattendedUserName: 'E2E Admin',
	Umbraco__CMS__Unattended__UnattendedUserEmail: E2E.adminEmail,
	Umbraco__CMS__Unattended__UnattendedUserPassword: E2E.adminPassword,
	// Keep indexes/caches out of the dev site's umbraco/Data/TEMP, and don't write models into the project.
	Umbraco__CMS__Hosting__LocalTempStorageLocation: 'EnvironmentTemp',
	Umbraco__CMS__ModelsBuilder__ModelsMode: 'Nothing',
	// Umbraco 18+ generates an imaging HMAC key on first boot and writes it into appsettings.json.
	// Supplying a throwaway one keeps that file untouched.
	Umbraco__CMS__Imaging__HMACSecretKey: randomBytes(64).toString('base64'),
	User2FAE2E__RegisterFixedCodeProvider: 'true',
};

const site = spawn(
	'dotnet',
	['run', '--project', join(repoRoot, 'Umbraco.Community.User2FA.Website'), '--no-launch-profile'],
	{ cwd: repoRoot, env, stdio: 'inherit' },
);

for (const signal of ['SIGINT', 'SIGTERM']) {
	process.on(signal, () => site.kill(signal));
}
site.on('exit', (code) => process.exit(code ?? 0));
