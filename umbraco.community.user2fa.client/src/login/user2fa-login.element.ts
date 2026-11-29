import { css, customElement, html, property, query, state } from '@umbraco-cms/backoffice/external/lit';
import { UmbLitElement } from '@umbraco-cms/backoffice/lit-element';
import type { UUIButtonState } from '@umbraco-cms/backoffice/external/uui';
import type { User2FACodeInputElement } from '../components/code-input.element.js';
import '../components/code-input.element.js';

/** Must match UmbracoUserAppAuthenticator.Name in C#. */
const PROVIDER_NAME = 'Umbraco.Community.User2FA.Authenticator';

/**
 * Custom 2FA view for the Umbraco login screen.
 * Loaded by the login app when IBackOfficeTwoFactorOptions.GetTwoFactorView returns this module,
 * which the package only does for users whose sole enabled 2FA provider is User2FA.
 * The login app creates it with `new` and sets `providers` and `returnPath`.
 * @element user2fa-login
 */
@customElement('user2fa-login')
export default class User2FALoginElement extends UmbLitElement {
	/** Enabled 2FA providers for the user, set by the login app. */
	@property({ attribute: false })
	providers: string[] = [];

	/** Where to send the user after a successful verification, set by the login app. */
	@property({ attribute: false })
	returnPath = '';

	@state()
	private _buttonState?: UUIButtonState;

	@query('#mfacode')
	private _codeInput?: User2FACodeInputElement;

	async #handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (this._buttonState === 'waiting') return;

		const form = e.target as HTMLFormElement;
		const codeInput = this._codeInput;
		codeInput?.setCustomValidity('');

		if (!form.checkValidity()) {
			codeInput?.focus();
			return;
		}

		const code = new FormData(form).get('token') as string;
		const provider = this.providers.find((p) => p === PROVIDER_NAME) ?? this.providers[0] ?? PROVIDER_NAME;

		this._buttonState = 'waiting';
		const error = await this.#verify(code, provider);

		if (error) {
			this._buttonState = 'failed';
			codeInput?.setCustomValidity(error);
			codeInput?.clear();
			return;
		}

		this._buttonState = 'success';
		if (this.returnPath) {
			location.href = this.returnPath;
		}
	}

	/** Same request the built-in login MFA page makes. Returns an error message, or undefined on success. */
	async #verify(code: string, provider: string): Promise<string | undefined> {
		try {
			const response = await fetch('/umbraco/management/api/v1/security/back-office/verify-2fa', {
				method: 'POST',
				body: JSON.stringify({ code, provider }),
				headers: { 'Content-Type': 'application/json' },
			});

			if (response.ok) return undefined;
			if (response.status === 400) return this.localize.term('auth_mfaInvalidCode');

			try {
				const problem = await response.json();
				return problem?.detail ?? problem?.title ?? this.localize.term('auth_receivedErrorFromServer');
			} catch {
				return this.localize.term('auth_receivedErrorFromServer');
			}
		} catch (error) {
			return error instanceof Error ? error.message : this.localize.term('auth_receivedErrorFromServer');
		}
	}

	override render() {
		return html`
			<uui-form>
				<form id="LoginForm" @submit=${this.#handleSubmit} novalidate>
					<header id="header">
						<h1>
							<umb-localize key="auth_mfaTitle">One last step</umb-localize>
						</h1>
						<p id="mfaText">
							<umb-localize key="auth_mfaText">
								You have enabled 2-factor authentication and must verify your identity.
							</umb-localize>
						</p>
					</header>

					<uui-form-layout-item>
						<uui-label id="mfacodeLabel" for="mfacode" slot="label" required>
							<umb-localize key="auth_mfaCodeInput">Verification code</umb-localize>
						</uui-label>
						<user2fa-code-input
							id="mfacode"
							name="token"
							autofocus
							required
							auto-submit
							label=${this.localize.term('auth_mfaCodeInput')}
							required-message=${this.localize.term('auth_mfaCodeInputHelp')}
							incomplete-message=${this.localize.term('auth_mfaCodeInputHelp')}></user2fa-code-input>
					</uui-form-layout-item>

					<uui-button
						.state=${this._buttonState}
						button-style="success"
						look="primary"
						color="default"
						label=${this.localize.term('auth_validate')}
						type="submit"></uui-button>
				</form>
			</uui-form>

			<umb-back-to-login-button style="margin-top: var(--uui-size-space-6)"></umb-back-to-login-button>
		`;
	}

	static override styles = [
		css`
			#header {
				text-align: center;
			}

			#header h1 {
				font-weight: 400;
				font-size: var(--header-secondary-font-size);
				color: var(--uui-color-interactive);
				line-height: 1.2;
			}

			form {
				display: flex;
				flex-direction: column;
				gap: var(--uui-size-layout-2);
			}

			uui-form-layout-item {
				margin: 0;
				text-align: center;
			}

			uui-button {
				width: 100%;
				--uui-button-padding-top-factor: 1.5;
				--uui-button-padding-bottom-factor: 1.5;
			}
		`,
	];
}

export { User2FALoginElement };

declare global {
	interface HTMLElementTagNameMap {
		'user2fa-login': User2FALoginElement;
	}
}
