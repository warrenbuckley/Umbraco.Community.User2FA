import { UmbEntryPointOnInit } from '@umbraco-cms/backoffice/extension-api';
export const onInit: UmbEntryPointOnInit = (_host, _extensionRegistry) => {
    // Empty stub if we want to register something in the future
    // For now we register the only manifest directly in the umbraco-package.json
    // The code entry UI lives in user2fa-setup.js (backoffice) and user2fa-login.js (login screen)
};