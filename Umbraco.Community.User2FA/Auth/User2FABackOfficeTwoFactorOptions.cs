using Umbraco.Cms.Api.Management.Security;
using IHostingEnvironment = Umbraco.Cms.Core.Hosting.IHostingEnvironment;
using Umbraco.Cms.Core.Models.Membership;
using Umbraco.Cms.Core.Services;

namespace Umbraco.Community.User2FA.Auth
{
	/// <summary>
	/// Tells the Umbraco login screen to use the package's digit-box 2FA view.
	/// Only does so when User2FA is the user's sole enabled 2FA provider, so other providers
	/// keep using Umbraco's default page (which offers a provider picker).
	/// </summary>
	public class User2FABackOfficeTwoFactorOptions : IBackOfficeTwoFactorOptions
	{
		public const string LoginViewPath = "~/App_Plugins/Umbraco.Community.User2FA/user2fa-login.js";

		private readonly IUserService _userService;
		private readonly ITwoFactorLoginService _twoFactorLoginService;
		private readonly IHostingEnvironment _hostingEnvironment;

		public User2FABackOfficeTwoFactorOptions(
			IUserService userService,
			ITwoFactorLoginService twoFactorLoginService,
			IHostingEnvironment hostingEnvironment)
		{
			_userService = userService;
			_twoFactorLoginService = twoFactorLoginService;
			_hostingEnvironment = hostingEnvironment;
		}

		public string? GetTwoFactorView(string username)
		{
			IUser? user = _userService.GetByUsername(username);
			if (user is null)
			{
				return null;
			}

			// The interface is synchronous, so we have to block on the async service here.
			var enabledProviders = _twoFactorLoginService
				.GetEnabledTwoFactorProviderNamesAsync(user.Key)
				.GetAwaiter()
				.GetResult()
				.ToList();

			var onlyUser2FA = enabledProviders.Count == 1
				&& string.Equals(enabledProviders[0], UmbracoUserAppAuthenticator.Name, StringComparison.OrdinalIgnoreCase);

			return onlyUser2FA ? _hostingEnvironment.ToAbsolute(LoginViewPath) : null;
		}
	}
}
