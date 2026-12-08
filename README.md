# Umbraco Community User2FA
This is a simple package designed for Umbraco V17+ (see [version compatibility](#version-compatibility)) that adds Two Factor Auth (2FA) login to Umbraco backoffice users.

This is based on an Umbraco Docs tutorial, howver I saw this tutorial as mostly plumbing of creating C# files in order to add 2FA and thus package is designed to help save you time in creating these files over and over again.

## Version compatibility
The package major version matches the Umbraco major version it supports.

| Package version | Umbraco version |
|-----------------|-----------------|
| 19.x            | 19              |
| 18.x            | 18              |
| 17.x            | 17              |

> **Upgrading a site to Umbraco 19?** If your build fails with `ApplyCompressionNegotiation ... Endpoints not found for related asset`, add `<CompressionEnabled>false</CompressionEnabled>` to your site's `.csproj` (the project containing the `/umbraco` folder). Umbraco has recommended this since v15 and the `dotnet new umbraco` template already includes it, but sites missing it fail to build on Umbraco 19. This is a site setting, not something this package needs. See Umbraco's docs on [handling precompressed files](https://docs.umbraco.com/umbraco-cms/19.latest/get-started/upgrading-and-migrating/version-specific#handling-precompressed-files).

## How to use
* Install the Nuget package version matching your Umbraco major version
* Login to Umbraco backoffice
* Click User avatar top right 
* Click button labeled Configure Two Factor
* Enable Two Factor by scanning QR code with a phone such as

## 2FA Mobile Applications
* Microsoft Authenticator [(iOS)](https://apps.apple.com/us/app/microsoft-authenticator/id983156458) | [(Android)](https://play.google.com/store/apps/details?id=com.azure.authenticator&hl=en_GB)
* Google Authenticator [(iOS)](https://apps.apple.com/us/app/google-authenticator/id388497605) | [(Android)](https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2&hl=en_GB&pli=1)
* Twilio Authy [(iOS)](https://apps.apple.com/us/app/twilio-authy/id494168017) | [(Android)](https://play.google.com/store/apps/details?id=com.authy.authy)

### Code entry
When setting up 2FA and when logging in, the code is entered into a box per digit. It is a single accessible field underneath, so you can:
* Paste the whole code (spaces and dashes are ignored)
* Let a password manager or your phone's SMS/one-time-code autofill fill it in
* Use it with a screen reader or keyboard as a normal text field

The code is submitted automatically as soon as all 6 digits are entered.

On the login screen this view is only used when the package's authenticator is the user's only enabled 2FA provider. Users with other providers enabled get Umbraco's default screen, which lets them choose a provider.

The package doesn't replace another package's custom 2FA login view: if your site (or another package) already registers an `IBackOfficeTwoFactorOptions`, it is still used for every user this package doesn't handle.

I have also verified this to work with 1Password Desktop App to save/store the 2FA QR code and generate the correct pin.

## Configuration

| Configuration Key					| Description |
| ---------------------------------	| ----------- |
| `User2FA:AuthenticatorIssuerName` | This is the name that will be displayed in the 2FA app when you scan the QR code, this is useful if you have multiple Umbraco sites and want to differentiate between them. |

```json
{
	...

	"Umbraco": {
		...
	},
	"User2FA": {
		"AuthenticatorIssuerName": "My Awesome Website"
	}
	
	...
}
```


### Contributing
The example website project has a backoffice user account setup ready to have a 2FA account applied to it, you can login in with the following credentials.

| Username              | Password      |
| --------------------- | ------------- |
| warren@hackmakedo.com | password1234  |

#### Tests
* **Unit tests** (which login view a user gets, and that other packages' login views are kept): `dotnet test Umbraco.Community.User2FA.Tests`
* **End-to-end tests** (Playwright, real login screen and setup modal): from `umbraco.community.user2fa.client` run `npx playwright install chromium` once, then `npm run test:e2e`.
  This builds the client, starts the example website on `https://localhost:44399` with a **throwaway SQLite database** (your dev database is not touched) and a test-only second 2FA provider, so it can cover users with one provider, several providers, and switching users on the login screen.
  Set `E2E_SCREENSHOTS=/some/folder` to also save screenshots of each screen.


#### Attribution
[QR Code icons created by small.smiles - Flaticon](https://www.flaticon.com/free-icons/qr-code)

---

_Lovingly crafted for you by [Warren Buckley](https://github.com/sponsors/warrenbuckley)❤️_<br/>
_[Available for hire](https://hackmakedo.com/)_
