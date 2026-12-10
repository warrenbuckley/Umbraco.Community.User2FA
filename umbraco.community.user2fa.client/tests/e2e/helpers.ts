import { expect, type Browser, type Page } from '@playwright/test';
import { ApiHelpers, test as umbracoTest, UiHelpers } from '@umbraco-cms/acceptance-test-helpers';
import { createHmac } from 'node:crypto';
import { join } from 'node:path';

/** Must match UmbracoUserAppAuthenticator.Name. */
export const USER2FA_PROVIDER = 'Umbraco.Community.User2FA.Authenticator';
/** Test-only provider in Website/E2E/FixedCodeTwoFactorProvider.cs. */
export const FIXED_PROVIDER = 'User2FA.E2E.FixedCode';
export const FIXED_CODE = '000000';

export const USER_PASSWORD = 'E2E-User-Password-1234!';

/**
 * Umbraco's test fixtures plus `userPage`: a page in a fresh, signed-out browser context.
 * (`page` carries the admin session that `umbracoApi` needs, so it can't be used to test signing in.)
 */
export const test = umbracoTest.extend<{ userPage: Page }>({
	userPage: async ({ browser }, use) => {
		const context = await newSignedOutContext(browser);
		await use(await context.newPage());
		await context.close();
	},
});

/**
 * The current 6-digit code for a User2FA secret, as an authenticator app would show it.
 * The package's GoogleAuthenticator setup uses the UTF-8 bytes of the secret as the TOTP key.
 */
export function totp(secret: string, at = Date.now()): string {
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
	const hmac = createHmac('sha1', Buffer.from(secret, 'utf8')).update(counter).digest();
	const offset = hmac[hmac.length - 1] & 0x0f;
	const value = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
	return value.toString().padStart(6, '0');
}

/**
 * A browser context with no session. Playwright Test applies the project's `use.storageState` (the admin) to
 * `browser.newContext()` too, so it has to be cleared explicitly.
 */
export function newSignedOutContext(browser: Browser) {
	return browser.newContext({ ignoreHTTPSErrors: true, storageState: { cookies: [], origins: [] } });
}

export interface TestUser {
	name: string;
	email: string;
	/** Present when User2FA was enabled for the user. */
	user2faSecret?: string;
}

/**
 * Creates an admin-group backoffice user with a known password. Names get a unique suffix because Umbraco won't
 * delete a user who has signed in, so users can't be cleaned up; the E2E database is recreated on every run anyway.
 */
export async function createUser(umbracoApi: ApiHelpers, baseName: string): Promise<TestUser> {
	const name = `${baseName} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
	const email = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@user2fa.test`;
	const adminGroup = await umbracoApi.userGroup.getByName('Administrators');
	const id = await umbracoApi.user.createDefaultUser(name, email, [adminGroup.id]);
	expect(id, `user ${name} created`).toBeTruthy();
	const response = await umbracoApi.user.updatePassword(id!, USER_PASSWORD);
	expect(response.ok(), `password set for ${name}`).toBeTruthy();
	return { name, email };
}

/** Fills in the Umbraco login form. Does not wait for what comes next (backoffice or 2FA). */
export async function submitPassword(page: Page, user: TestUser) {
	await page.goto('/umbraco');
	const login = new UiHelpers(page).login;
	await login.enterEmail(user.email);
	await login.enterPassword(USER_PASSWORD);
	await login.clickLoginButton();
}

/**
 * Saves a screenshot for documentation (e.g. PR descriptions) when E2E_SCREENSHOTS is set to a folder.
 * Does nothing in normal runs.
 */
export async function screenshot(page: Page, name: string) {
	const dir = process.env.E2E_SCREENSHOTS;
	if (!dir) return;
	// Let focus rings, error text and transitions settle.
	await page.waitForTimeout(300);
	await page.screenshot({ path: join(dir, `${name}.png`) });
}

export async function expectBackOffice(page: Page) {
	await page.waitForURL(/\/umbraco\/section\//, { timeout: 30_000 });
}

/**
 * Signs in as the user (before 2FA is on) and enables the given providers through the same management API
 * endpoints the "Configure two-factor" modal uses, as that user.
 */
export async function enableTwoFactor(browser: Browser, user: TestUser, providers: string[]): Promise<TestUser> {
	const context = await newSignedOutContext(browser);
	try {
		const page = await context.newPage();
		await submitPassword(page, user);
		await expectBackOffice(page);

		for (const provider of providers) {
			// Umbraco 17 keeps tokens in HttpOnly cookies; "[redacted]" tells the server to read the cookie.
			const headers = { Authorization: 'Bearer [redacted]' };
			const url = `/umbraco/management/api/v1/user/current/2fa/${encodeURIComponent(provider)}`;

			const setup = await context.request.get(url, { headers });
			expect(setup.ok(), `GET setup for ${provider}: ${setup.status()}`).toBeTruthy();
			const { secret } = (await setup.json()) as { secret: string };

			const code = provider === USER2FA_PROVIDER ? totp(secret) : FIXED_CODE;
			const enable = await context.request.post(url, { headers, data: { code, secret } });
			expect(enable.ok(), `enable ${provider}: ${enable.status()} ${await enable.text()}`).toBeTruthy();

			if (provider === USER2FA_PROVIDER) user = { ...user, user2faSecret: secret };
		}
		return user;
	} finally {
		await context.close();
	}
}

/** Translation sections the package's views use. A raw key such as `login_validate` means it wasn't found. */
const RAW_KEY = /\b(auth|login|user|member|general|buttons)_[A-Za-z0-9]+\b/;
const TEXT_ATTRIBUTES = ['label', 'aria-label', 'placeholder', 'title', 'alt', 'headline', 'required-message', 'incomplete-message'];

/**
 * Fails if any translation inside `hostSelector` is missing. Umbraco renders a missing key in one of two ways:
 * - `<umb-localize>` falls back to the English text in our template (so it *looks* right) and sets `data-localize-missing`.
 * - `localize.term()` returns the key itself, e.g. `login_validate`, in a label or message.
 * Walks open shadow roots, as the views and Umbraco's UI components use them.
 */
export async function expectTranslated(page: Page, hostSelector: string) {
	const problems = await page.locator(hostSelector).first().evaluate(
		(host, { pattern, attributes }) => {
			const raw = new RegExp(pattern);
			const found: string[] = [];
			const visit = (node: Node) => {
				if (node instanceof Element) {
					const missing = node.getAttribute('data-localize-missing');
					if (missing) found.push(`missing key: ${missing}`);
					for (const name of attributes) {
						const value = node.getAttribute(name);
						if (value && raw.test(value)) found.push(`${node.localName}[${name}]="${value}"`);
					}
					if (node.shadowRoot) visit(node.shadowRoot);
				} else if (node.nodeType === Node.TEXT_NODE && raw.test(node.textContent ?? '')) {
					found.push(`text "${node.textContent!.trim()}"`);
				}
				node.childNodes.forEach(visit);
			};
			visit(host);
			return found;
		},
		{ pattern: RAW_KEY.source, attributes: TEXT_ATTRIBUTES },
	);
	expect(problems, `untranslated text in ${hostSelector}`).toEqual([]);
}
