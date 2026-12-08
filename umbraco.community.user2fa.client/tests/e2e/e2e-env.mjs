// Shared settings for the E2E site and tests. These are throwaway values for the local test database only.
export const E2E = {
	url: process.env.URL ?? 'https://localhost:44399',
	adminEmail: process.env.UMBRACO_USER_LOGIN ?? 'e2e-admin@user2fa.test',
	adminPassword: process.env.UMBRACO_USER_PASSWORD ?? 'E2E-Admin-Password-1234!',
};

// The Umbraco testhelpers read these.
process.env.URL = E2E.url;
process.env.UMBRACO_USER_LOGIN = E2E.adminEmail;
process.env.UMBRACO_USER_PASSWORD = E2E.adminPassword;
