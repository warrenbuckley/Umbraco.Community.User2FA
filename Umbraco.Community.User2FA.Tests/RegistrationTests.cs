using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using NSubstitute;
using Umbraco.Cms.Api.Management.Security;
using Umbraco.Cms.Core.Services;
using Umbraco.Community.User2FA.Auth;
using Umbraco.Community.User2FA.Composers;
using IHostingEnvironment = Umbraco.Cms.Core.Hosting.IHostingEnvironment;

namespace Umbraco.Community.User2FA.Tests;

/// <summary>
/// The package must not break another package (or a site) that has its own <see cref="IBackOfficeTwoFactorOptions"/>.
/// </summary>
public class RegistrationTests
{
	private const string OtherPackageView = "/App_Plugins/OtherPackage/login.js";

	private readonly TestUsers _users = new();
	private readonly string _soloUser;
	private readonly string _multiUser;

	public RegistrationTests()
	{
		_soloUser = _users.Add("solo", UmbracoUserAppAuthenticator.Name);
		_multiUser = _users.Add("multi", UmbracoUserAppAuthenticator.Name, TestUsers.OtherProvider);
	}

	/// <summary>Stand-in for a login view registered by another package.</summary>
	public sealed class OtherPackageTwoFactorOptions : IBackOfficeTwoFactorOptions
	{
		public string? GetTwoFactorView(string username) => OtherPackageView;
	}

	private ServiceCollection CreateServices()
	{
		var services = new ServiceCollection();
		services.AddSingleton(_users.UserService);
		services.AddSingleton(_users.TwoFactorLoginService);
		services.AddSingleton(_users.HostingEnvironment);
		return services;
	}

	private static IBackOfficeTwoFactorOptions Resolve(IServiceCollection services) =>
		services.BuildServiceProvider(validateScopes: true).CreateScope().ServiceProvider
			.GetRequiredService<IBackOfficeTwoFactorOptions>();

	[Fact]
	public void Wraps_Umbracos_default_registration()
	{
		var services = CreateServices();
		services.TryAddSingleton<IBackOfficeTwoFactorOptions, DefaultBackOfficeTwoFactorOptions>(); // as Umbraco's AddBackOffice does

		services.AddUser2FABackOfficeTwoFactorOptions();
		var options = Resolve(services);

		Assert.IsType<User2FABackOfficeTwoFactorOptions>(options);
		Assert.Equal(TestUsers.ResolvedLoginView, options.GetTwoFactorView(_soloUser));
		Assert.Null(options.GetTwoFactorView(_multiUser));
	}

	[Fact]
	public void Works_with_no_previous_registration_and_Umbracos_later_TryAdd_does_not_replace_it()
	{
		var services = CreateServices();

		services.AddUser2FABackOfficeTwoFactorOptions();
		services.TryAddSingleton<IBackOfficeTwoFactorOptions, DefaultBackOfficeTwoFactorOptions>();
		var options = Resolve(services);

		Assert.Equal(TestUsers.ResolvedLoginView, options.GetTwoFactorView(_soloUser));
		Assert.Null(options.GetTwoFactorView(_multiUser));
	}

	[Fact]
	public void Keeps_another_packages_type_registration_for_users_we_dont_handle()
	{
		var services = CreateServices();
		services.AddSingleton<IBackOfficeTwoFactorOptions, OtherPackageTwoFactorOptions>();

		services.AddUser2FABackOfficeTwoFactorOptions();
		var options = Resolve(services);

		Assert.Equal(TestUsers.ResolvedLoginView, options.GetTwoFactorView(_soloUser));
		Assert.Equal(OtherPackageView, options.GetTwoFactorView(_multiUser));
	}

	[Fact]
	public void Keeps_another_packages_factory_registration()
	{
		var services = CreateServices();
		services.AddSingleton<IBackOfficeTwoFactorOptions>(_ => new OtherPackageTwoFactorOptions());

		services.AddUser2FABackOfficeTwoFactorOptions();

		Assert.Equal(OtherPackageView, Resolve(services).GetTwoFactorView(_multiUser));
	}

	[Fact]
	public void Keeps_another_packages_instance_registration()
	{
		var services = CreateServices();
		services.AddSingleton<IBackOfficeTwoFactorOptions>(new OtherPackageTwoFactorOptions());

		services.AddUser2FABackOfficeTwoFactorOptions();

		Assert.Equal(OtherPackageView, Resolve(services).GetTwoFactorView(_multiUser));
	}

	[Fact]
	public void Leaves_a_single_registration_with_the_previous_lifetime()
	{
		var services = CreateServices();
		services.AddScoped<IBackOfficeTwoFactorOptions, OtherPackageTwoFactorOptions>();

		services.AddUser2FABackOfficeTwoFactorOptions();

		var descriptor = Assert.Single(services, d => d.ServiceType == typeof(IBackOfficeTwoFactorOptions));
		Assert.Equal(ServiceLifetime.Scoped, descriptor.Lifetime);
	}

	[Fact]
	public void Registering_twice_does_not_wrap_twice()
	{
		var services = CreateServices();
		services.AddSingleton<IBackOfficeTwoFactorOptions, OtherPackageTwoFactorOptions>();

		services.AddUser2FABackOfficeTwoFactorOptions();
		services.AddUser2FABackOfficeTwoFactorOptions();
		var options = Resolve(services);

		Assert.Equal(OtherPackageView, options.GetTwoFactorView(_multiUser));
		// Wrapped twice would look the providers up twice per login.
		_users.TwoFactorLoginService.ReceivedWithAnyArgs(1).GetEnabledTwoFactorProviderNamesAsync(default);
	}
}
