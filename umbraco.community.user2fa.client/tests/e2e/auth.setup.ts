import { test as setup } from '@playwright/test';
import { ConstantHelper, UiHelpers } from '@umbraco-cms/acceptance-test-helpers';
import { STORAGE_STATE } from '../../playwright.config';
import { E2E } from './e2e-env.mjs';

// Signs in the unattended-install admin once; the testhelpers' umbracoApi uses this state for test setup.
setup('authenticate admin', async ({ page }) => {
	const umbracoUi = new UiHelpers(page);
	await umbracoUi.goToBackOffice();
	await umbracoUi.login.enterEmail(E2E.adminEmail);
	await umbracoUi.login.enterPassword(E2E.adminPassword);
	await umbracoUi.login.clickLoginButton();
	await umbracoUi.login.goToSection(ConstantHelper.sections.settings);
	await page.context().storageState({ path: STORAGE_STATE });
});
