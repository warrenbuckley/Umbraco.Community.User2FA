using Microsoft.Extensions.DependencyInjection;
using Umbraco.Cms.Api.Management.Security;
using Umbraco.Cms.Core.Services;
using Umbraco.Community.User2FA.Auth;
using IHostingEnvironment = Umbraco.Cms.Core.Hosting.IHostingEnvironment;

namespace Umbraco.Community.User2FA.Composers
{
	internal static class User2FAServiceCollectionExtensions
	{
		/// <summary>
		/// Registers <see cref="User2FABackOfficeTwoFactorOptions"/> as a decorator around whatever
		/// <see cref="IBackOfficeTwoFactorOptions"/> is already registered, rather than replacing it.
		/// </summary>
		/// <remarks>
		/// Umbraco registers its default with TryAdd before composers run, and other packages may have
		/// registered their own. Wrapping keeps their login view working for users we don't handle.
		/// A package that registers after us (e.g. with AddUnique) still wins, which is its explicit choice.
		/// </remarks>
		public static IServiceCollection AddUser2FABackOfficeTwoFactorOptions(this IServiceCollection services)
		{
			ServiceDescriptor? existing = services.LastOrDefault(d =>
				d.ServiceType == typeof(IBackOfficeTwoFactorOptions) && !d.IsKeyedService);

			// Don't wrap ourselves if this is somehow called twice.
			if (existing?.ImplementationFactory?.Target is User2FADecoratorMarker)
			{
				return services;
			}

			Func<IServiceProvider, IBackOfficeTwoFactorOptions> createInner = existing switch
			{
				null => _ => new DefaultBackOfficeTwoFactorOptions(),
				{ ImplementationInstance: IBackOfficeTwoFactorOptions instance } => _ => instance,
				{ ImplementationFactory: { } factory } => sp => (IBackOfficeTwoFactorOptions)factory(sp),
				{ ImplementationType: { } type } => sp => (IBackOfficeTwoFactorOptions)ActivatorUtilities.CreateInstance(sp, type),
				_ => _ => new DefaultBackOfficeTwoFactorOptions(),
			};

			services.RemoveAll(d => d.ServiceType == typeof(IBackOfficeTwoFactorOptions) && !d.IsKeyedService);

			var marker = new User2FADecoratorMarker(createInner);
			services.Add(new ServiceDescriptor(
				typeof(IBackOfficeTwoFactorOptions),
				marker.Create,
				existing?.Lifetime ?? ServiceLifetime.Singleton));

			return services;
		}

		private static void RemoveAll(this IServiceCollection services, Func<ServiceDescriptor, bool> predicate)
		{
			foreach (ServiceDescriptor descriptor in services.Where(predicate).ToList())
			{
				services.Remove(descriptor);
			}
		}

		/// <summary>Owns the factory so a second registration can recognise the decorator is already in place.</summary>
		private sealed class User2FADecoratorMarker(Func<IServiceProvider, IBackOfficeTwoFactorOptions> createInner)
		{
			public object Create(IServiceProvider sp) => new User2FABackOfficeTwoFactorOptions(
				createInner(sp),
				sp.GetRequiredService<IUserService>(),
				sp.GetRequiredService<ITwoFactorLoginService>(),
				sp.GetRequiredService<IHostingEnvironment>());
		}
	}
}
