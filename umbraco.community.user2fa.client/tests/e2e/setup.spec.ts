import { expect } from '@playwright/test';
import {
	test,
	createUser,
	expectBackOffice,
	expectTranslated,
	newSignedOutContext,
	screenshot,
	submitPassword,
	totp,
	USER2FA_PROVIDER,
} from './helpers';

// Tall enough for the QR code and the digit boxes to be on screen together.
test.use({ viewport: { width: 1280, height: 1100 } });

test('a user can enable User2FA from their profile with the digit boxes, then must use it to sign in', async ({
	umbracoApi,
	userPage: page,
	browser,
}) => {
	const user = await createUser(umbracoApi, 'E2E Setup Through UI');
	await submitPassword(page, user);
	await expectBackOffice(page);

	// Profile > Configure Two-Factor > Enable on the package's provider.
	// Let the backoffice finish loading before using the header: an early click on the profile button can be lost.
	await page.waitForLoadState('networkidle');
	// 'Profile options' on Umbraco 17, 'User profile for <name>' on 18+.
	await page.getByRole('button', { name: /^(Profile options|User profile for )/ }).click();
	const configureTwoFactor = page.getByRole('button', { name: 'Configure Two-Factor' });
	// Umbraco 18+ slides the panel in; wait until it has settled before clicking.
	await expect(configureTwoFactor).toBeInViewport({ ratio: 1 });
	await configureTwoFactor.click();

	const setupResponse = page.waitForResponse(
		(r) => r.request().method() === 'GET' && r.url().endsWith(`/user/current/2fa/${USER2FA_PROVIDER}`),
	);
	await page.locator('uui-box', { hasText: 'Umbraco User 2FA' }).getByRole('button', { name: 'Enable' }).click();
	const { secret } = (await (await setupResponse).json()) as { secret: string };

	// The package's setup view, with the QR code and digit boxes; typing 6 digits auto-submits.
	const setup = page.locator('user2fa-setup');
	await expect(setup.locator('#qrCode')).toBeVisible();
	await expectTranslated(page, 'user2fa-setup');
	await screenshot(page, '06-setup-digit-boxes');
	await setup.locator('user2fa-code-input input').pressSequentially(totp(secret));

	await expect(page.locator('#message').getByText('Umbraco User 2FA is now enabled')).toBeVisible();
	// The provider now offers Disable instead of Enable.
	await expect(page.getByRole('button', { name: 'Disable', exact: true })).toBeVisible();
	await screenshot(page, '07-setup-enabled');

	// Signing in again now goes through the package's 2FA view.
	const context = await newSignedOutContext(browser);
	try {
		const fresh = await context.newPage();
		await submitPassword(fresh, user);
		await expect(fresh.locator('user2fa-login')).toBeVisible();
		await fresh.locator('user2fa-login user2fa-code-input input').pressSequentially(totp(secret));
		await expectBackOffice(fresh);
	} finally {
		await context.close();
	}
});
