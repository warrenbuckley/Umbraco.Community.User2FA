using NSubstitute;
using Umbraco.Cms.Core.Models.Membership;
using Umbraco.Cms.Core.Services;
using Umbraco.Community.User2FA.Auth;
using IHostingEnvironment = Umbraco.Cms.Core.Hosting.IHostingEnvironment;

namespace Umbraco.Community.User2FA.Tests;

/// <summary>Fakes for the Umbraco services the login view options depend on.</summary>
internal sealed class TestUsers
{
	public const string OtherProvider = "Some.Other.Provider";
	public const string ResolvedLoginView = "/App_Plugins/Umbraco.Community.User2FA/user2fa-login.js";

	public IUserService UserService { get; } = Substitute.For<IUserService>();
	public ITwoFactorLoginService TwoFactorLoginService { get; } = Substitute.For<ITwoFactorLoginService>();
	public IHostingEnvironment HostingEnvironment { get; } = Substitute.For<IHostingEnvironment>();

	public TestUsers()
	{
		HostingEnvironment.ToAbsolute(User2FABackOfficeTwoFactorOptions.LoginViewPath).Returns(ResolvedLoginView);

		// NSubstitute would otherwise auto-create an IUser for any username.
		UserService.GetByUsername(Arg.Any<string>()).Returns((IUser?)null);
	}

	/// <summary>Adds a user with the given enabled 2FA providers and returns their username.</summary>
	public string Add(string username, params string[] enabledProviders)
	{
		var key = Guid.NewGuid();
		IUser user = Substitute.For<IUser>();
		user.Key.Returns(key);
		user.Username.Returns(username);

		UserService.GetByUsername(username).Returns(user);
		TwoFactorLoginService.GetEnabledTwoFactorProviderNamesAsync(key)
			.Returns(Task.FromResult<IEnumerable<string>>(enabledProviders));

		return username;
	}
}
