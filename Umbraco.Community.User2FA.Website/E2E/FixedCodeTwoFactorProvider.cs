using Umbraco.Cms.Core.Composing;
using Umbraco.Cms.Core.DependencyInjection;
using Umbraco.Cms.Core.Security;
using Umbraco.Cms.Api.Management.Security;
using Umbraco.Cms.Core.Manifest;
using Umbraco.Cms.Infrastructure.Manifest;

namespace Umbraco.Community.User2FA.Website.E2E;

/// <summary>
/// A second 2FA provider used only by the Playwright E2E tests, so they can create users with more than one
/// provider enabled. Accepts the code <see cref="Code"/>. Not registered unless
/// <c>User2FAE2E:RegisterFixedCodeProvider</c> is true (the E2E runner sets it).
/// </summary>
public class FixedCodeTwoFactorProvider : ITwoFactorProvider
{
	public const string Name = "User2FA.E2E.FixedCode";
	public const string Code = "000000";

	public string ProviderName => Name;

	public Task<ISetupTwoFactorModel> GetSetupDataAsync(Guid userOrMemberKey, string secret) =>
		Task.FromResult<ISetupTwoFactorModel>(new SetupModel(secret));

	public bool ValidateTwoFactorPIN(string secret, string code) => code == Code;

	public bool ValidateTwoFactorSetup(string secret, string token) => token == Code;

	public record SetupModel(string Secret) : ISetupTwoFactorModel;
}

public class FixedCodeTwoFactorProviderComposer : IComposer
{
	public void Compose(IUmbracoBuilder builder)
	{
		if (!builder.Config.GetValue<bool>("User2FAE2E:RegisterFixedCodeProvider"))
		{
			return;
		}

		new BackOfficeIdentityBuilder(builder.Services)
			.AddTwoFactorProvider<FixedCodeTwoFactorProvider>(FixedCodeTwoFactorProvider.Name);

		// Lets the provider be enabled by hand from Profile > Configure Two-Factor (uses Umbraco's default setup view).
		builder.Services.AddSingleton<IPackageManifestReader, FixedCodeManifestReader>();
	}
}

public class FixedCodeManifestReader : IPackageManifestReader
{
	public Task<IEnumerable<PackageManifest>> ReadPackageManifestsAsync() =>
		Task.FromResult<IEnumerable<PackageManifest>>(
		[
			new PackageManifest
			{
				Name = "User2FA E2E test provider",
				AllowTelemetry = false,
				Extensions =
				[
					new
					{
						type = "mfaLoginProvider",
						alias = "user2fa.e2e.fixedcode",
						name = "User2FA E2E fixed-code provider",
						forProviderName = FixedCodeTwoFactorProvider.Name,
						meta = new { label = $"Test provider (code {FixedCodeTwoFactorProvider.Code})" },
					},
				],
			},
		]);
}
