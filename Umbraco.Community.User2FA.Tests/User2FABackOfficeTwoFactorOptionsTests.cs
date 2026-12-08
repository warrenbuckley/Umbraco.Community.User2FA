using NSubstitute;
using Umbraco.Cms.Api.Management.Security;
using Umbraco.Community.User2FA.Auth;

namespace Umbraco.Community.User2FA.Tests;

/// <summary>Which login view a user gets, depending on their enabled 2FA providers.</summary>
public class User2FABackOfficeTwoFactorOptionsTests
{
	private const string InnerView = "/App_Plugins/OtherPackage/login.js";

	private readonly TestUsers _users = new();
	private readonly IBackOfficeTwoFactorOptions _inner = Substitute.For<IBackOfficeTwoFactorOptions>();
	private readonly User2FABackOfficeTwoFactorOptions _sut;

	public User2FABackOfficeTwoFactorOptionsTests()
	{
		_inner.GetTwoFactorView(Arg.Any<string>()).Returns(InnerView);
		_sut = new User2FABackOfficeTwoFactorOptions(_inner, _users.UserService, _users.TwoFactorLoginService, _users.HostingEnvironment);
	}

	[Fact]
	public void User2FA_as_the_only_provider_gets_the_digit_box_view()
	{
		var username = _users.Add("solo", UmbracoUserAppAuthenticator.Name);

		Assert.Equal(TestUsers.ResolvedLoginView, _sut.GetTwoFactorView(username));
		_inner.DidNotReceive().GetTwoFactorView(Arg.Any<string>());
	}

	[Fact]
	public void Provider_name_match_is_case_insensitive()
	{
		var username = _users.Add("solo", UmbracoUserAppAuthenticator.Name.ToUpperInvariant());

		Assert.Equal(TestUsers.ResolvedLoginView, _sut.GetTwoFactorView(username));
	}

	[Fact]
	public void User2FA_plus_another_provider_defers_to_the_previous_registration()
	{
		var username = _users.Add("multi", UmbracoUserAppAuthenticator.Name, TestUsers.OtherProvider);

		Assert.Equal(InnerView, _sut.GetTwoFactorView(username));
		_inner.Received(1).GetTwoFactorView(username);
	}

	[Fact]
	public void Only_another_provider_defers_to_the_previous_registration()
	{
		var username = _users.Add("other", TestUsers.OtherProvider);

		Assert.Equal(InnerView, _sut.GetTwoFactorView(username));
	}

	[Fact]
	public void No_enabled_providers_defers_to_the_previous_registration()
	{
		var username = _users.Add("none");

		Assert.Equal(InnerView, _sut.GetTwoFactorView(username));
	}

	[Fact]
	public void Unknown_user_defers_to_the_previous_registration_without_looking_up_providers()
	{
		Assert.Equal(InnerView, _sut.GetTwoFactorView("nobody"));
		_users.TwoFactorLoginService.DidNotReceiveWithAnyArgs().GetEnabledTwoFactorProviderNamesAsync(default);
	}

	[Fact]
	public void Multiple_providers_with_Umbraco_default_inner_gives_null_so_the_provider_picker_shows()
	{
		var sut = new User2FABackOfficeTwoFactorOptions(
			new DefaultBackOfficeTwoFactorOptions(), _users.UserService, _users.TwoFactorLoginService, _users.HostingEnvironment);
		var username = _users.Add("multi", UmbracoUserAppAuthenticator.Name, TestUsers.OtherProvider);

		Assert.Null(sut.GetTwoFactorView(username));
	}
}
