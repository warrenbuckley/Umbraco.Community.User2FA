import { expect, type Page } from '@playwright/test';
import { UiHelpers } from '@umbraco-cms/acceptance-test-helpers';
import {
	test,
	createUser,
	enableTwoFactor,
	expectBackOffice,
	expectTranslated,
	FIXED_CODE,
	FIXED_PROVIDER,
	screenshot,
	submitPassword,
	totp,
	USER2FA_PROVIDER,
	USER_PASSWORD,
	type TestUser,
} from './helpers';

/** The package's digit-box view (user2fa-login.js). */
const packageView = (page: Page) => page.locator('user2fa-login');
const digitBoxInput = (page: Page) => page.locator('user2fa-login user2fa-code-input input');
/** Umbraco's own MFA page; when it renders its default view it has no custom element inside. */
const umbracoMfaPage = (page: Page) => page.locator('umb-mfa-page');
const umbracoProviderSelect = (page: Page) => page.locator('umb-mfa-page uui-select#provider select');
const umbracoCodeInput = (page: Page) => page.locator('umb-mfa-page uui-input#mfacode input');
const umbracoValidateButton = (page: Page) => page.locator('umb-mfa-page uui-button[type="submit"]');

const users = {
	solo: 'E2E User2FA Only',
	multi: 'E2E User2FA And Other',
	other: 'E2E Other Only',
};

test.describe('User2FA is the only provider', () => {
	let user: TestUser;

	test.beforeEach(async ({ umbracoApi, browser }) => {
		user = await enableTwoFactor(browser, await createUser(umbracoApi, users.solo), [USER2FA_PROVIDER]);
	});

	test('shows the digit-box view and signs in with a valid code', async ({ userPage: page }) => {
		await submitPassword(page, user);

		await expect(packageView(page)).toBeVisible();
		await expect(page.locator('user2fa-login #provider')).toHaveCount(0);
		await expectTranslated(page, 'user2fa-login');
		await screenshot(page, '01-login-user2fa-only');

		// Typing all 6 digits auto-submits.
		await digitBoxInput(page).pressSequentially(totp(user.user2faSecret!));
		await expectBackOffice(page);
	});

	test('a wrong code shows an error and empties the boxes', async ({ userPage: page }) => {
		await submitPassword(page, user);
		const wrong = totp(user.user2faSecret!) === '111111' ? '222222' : '111111';

		await digitBoxInput(page).pressSequentially(wrong);

		// login_mfaInvalidCode; a missing key would show the key itself.
		await expect(page.locator('user2fa-login user2fa-code-input #error')).toHaveText('Invalid code entered');
		await expectTranslated(page, 'user2fa-login');
		await expect(digitBoxInput(page)).toHaveValue('');
		await screenshot(page, '02-login-wrong-code');
		await expect(page).toHaveURL(/\/umbraco\/login/);
	});
});

test.describe('User2FA plus another provider', () => {
	test("gets Umbraco's default provider picker, and User2FA codes still work there", async ({ umbracoApi, browser, userPage: page }) => {
		const user = await enableTwoFactor(browser, await createUser(umbracoApi, users.multi), [USER2FA_PROVIDER, FIXED_PROVIDER]);

		await submitPassword(page, user);

		await expect(umbracoProviderSelect(page)).toBeVisible();
		await expect(packageView(page)).toHaveCount(0);

		await umbracoProviderSelect(page).selectOption(USER2FA_PROVIDER);
		await screenshot(page, '03-login-multiple-providers-umbraco-default');
		await umbracoCodeInput(page).fill(totp(user.user2faSecret!));
		await umbracoValidateButton(page).click();
		await expectBackOffice(page);
	});
});

test.describe('Only another provider', () => {
	test('the package stays out of the way', async ({ umbracoApi, browser, userPage: page }) => {
		const user = await enableTwoFactor(browser, await createUser(umbracoApi, users.other), [FIXED_PROVIDER]);

		await submitPassword(page, user);

		await expect(umbracoCodeInput(page)).toBeVisible();
		await expect(packageView(page)).toHaveCount(0);

		await umbracoCodeInput(page).fill(FIXED_CODE);
		await umbracoValidateButton(page).click();
		await expectBackOffice(page);
	});
});

test.describe('Return to login, then a different user (Umbraco keeps the previous custom view)', () => {
	test('the package view falls back to a provider picker', async ({ umbracoApi, browser, userPage: page }) => {
		const solo = await enableTwoFactor(browser, await createUser(umbracoApi, users.solo), [USER2FA_PROVIDER]);
		const multi = await enableTwoFactor(browser, await createUser(umbracoApi, users.multi), [USER2FA_PROVIDER, FIXED_PROVIDER]);

		// First user reaches the package's 2FA view, then goes back without reloading the page.
		await submitPassword(page, solo);
		await expect(packageView(page)).toBeVisible();
		// Umbraco 17.0's back button has no accessible name (its text is inside umb-localize's shadow DOM).
		await page.locator('user2fa-login umb-back-to-login-button button').click();

		// Second user signs in on the same page.
		const login = new UiHelpers(page).login;
		await login.enterEmail(multi.email);
		await login.enterPassword(USER_PASSWORD);
		await login.clickLoginButton();

		// Umbraco still renders the package view (its twoFactorView is never cleared), so the view must offer a choice.
		await expect(umbracoMfaPage(page)).toBeVisible();
		const picker = page.locator('user2fa-login uui-select#provider select');
		await expect(picker).toBeVisible();

		// Our provider gets the digit boxes...
		await picker.selectOption(USER2FA_PROVIDER);
		await expect(digitBoxInput(page)).toBeVisible();
		await expectTranslated(page, 'user2fa-login');
		await screenshot(page, '04-login-fallback-picker-user2fa');

		// ...any other provider gets a plain field, and signing in with it works.
		await picker.selectOption(FIXED_PROVIDER);
		const plainInput = page.locator('user2fa-login uui-input#mfacode input');
		await expect(plainInput).toBeVisible();
		await expectTranslated(page, 'user2fa-login');
		await screenshot(page, '05-login-fallback-picker-other-provider');
		await plainInput.fill(FIXED_CODE);
		await page.locator('user2fa-login uui-button[type="submit"]').click();
		await expectBackOffice(page);
	});
});
