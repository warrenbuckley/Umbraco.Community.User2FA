using Umbraco.Cms.Api.Management.Security;
using IHostingEnvironment = Umbraco.Cms.Core.Hosting.IHostingEnvironment;
using Umbraco.Cms.Core.Models.Membership;
using Umbraco.Cms.Core.Services;

namespace Umbraco.Community.User2FA.Auth
{
	/// <summary>
	/// Tells the Umbraco login screen to use the package's digit-box 2FA view.
	/// </summary>
	/// <remarks>
	/// Only does so when User2FA is the user's sole enabled 2FA provider. For everyone else it defers
	/// to the <see cref="IBackOfficeTwoFactorOptions"/> that was registered before this package
	/// (Umbraco's default, or another package's), so we never take over a login view we don't own.
	/// </remarks>
	public class User2FABackOfficeTwoFactorOptions : IBackOfficeTwoFactorOptions
	{
		public const string LoginViewPath = "~/App_Plugins/Umbraco.Community.User2FA/user2fa-login.js";

		private readonly IBackOfficeTwoFactorOptions _inner;
		private readonly IUserService _userService;
		private readonly ITwoFactorLoginService _twoFactorLoginService;
		private readonly IHostingEnvironment _hostingEnvironment;

		public User2FABackOfficeTwoFactorOptions(
			IBackOfficeTwoFactorOptions inner,
			IUserService userService,
			ITwoFactorLoginService twoFactorLoginService,
			IHostingEnvironment hostingEnvironment)
		{
			_inner = inner;
			_userService = userService;
			_twoFactorLoginService = twoFactorLoginService;
			_hostingEnvironment = hostingEnvironment;
		}

		public string? GetTwoFactorView(string username) =>
			IsUser2FASoleProvider(username)
				? _hostingEnvironment.ToAbsolute(LoginViewPath)
				: _inner.GetTwoFactorView(username);

		private bool IsUser2FASoleProvider(string username)
		{
			IUser? user = _userService.GetByUsername(username);
			if (user is null)
			{
				return false;
			}

			// The interface is synchronous, so we have to block on the async service here.
			var enabledProviders = _twoFactorLoginService
				.GetEnabledTwoFactorProviderNamesAsync(user.Key)
				.GetAwaiter()
				.GetResult()
				.ToList();

			return enabledProviders.Count == 1
				&& string.Equals(enabledProviders[0], UmbracoUserAppAuthenticator.Name, StringComparison.OrdinalIgnoreCase);
		}
	}
}
