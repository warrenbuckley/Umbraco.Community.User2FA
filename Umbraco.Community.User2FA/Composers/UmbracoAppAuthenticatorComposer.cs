using Microsoft.Extensions.DependencyInjection;
using Umbraco.Cms.Api.Management.Security;
using Umbraco.Cms.Core.Composing;
using Umbraco.Cms.Core.DependencyInjection;
using Umbraco.Cms.Core.Security;
using Umbraco.Community.User2FA.Auth;
using Umbraco.Extensions;

namespace Umbraco.Community.User2FA.Composers
{
	public class UmbracoAppAuthenticatorComposer : IComposer
	{
		public void Compose(IUmbracoBuilder builder)
		{
			builder.Services.Configure<TwoFactorAuthOptions>(builder.Config.GetSection(TwoFactorAuthOptions.ConfigName));

			var identityBuilder = new BackOfficeIdentityBuilder(builder.Services);
			identityBuilder.AddTwoFactorProvider<UmbracoUserAppAuthenticator>(UmbracoUserAppAuthenticator.Name);

			// Use the package's digit-box code view on the login screen
			builder.Services.AddUnique<IBackOfficeTwoFactorOptions, User2FABackOfficeTwoFactorOptions>();
		}
	}
}
