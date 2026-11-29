import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: {
        'umbraco.community.user2fa': 'src/index.ts', // Entrypoint file (registers other manifests)
        'user2fa-setup': 'src/setup/user2fa-setup.element.ts', // Backoffice "Configure Two Factor" view (mfaLoginProvider element)
        'user2fa-login': 'src/login/user2fa-login.element.ts', // Login screen 2FA view (returned by User2FABackOfficeTwoFactorOptions)
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    outDir: '../Umbraco.Community.User2FA/wwwroot', // your web component will be saved to the RCL project location and the RCL sets the path as App_Plugins/Umbraco.Community.User2FA
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      external: [/^@umbraco/],
    },
  },
});
