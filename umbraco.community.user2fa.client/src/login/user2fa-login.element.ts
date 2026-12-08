import { css, customElement, html, nothing, property, query, state } from '@umbraco-cms/backoffice/external/lit';
import { UmbLitElement } from '@umbraco-cms/backoffice/lit-element';
import type { UUIButtonState, UUIInputElement, UUISelectElement } from '@umbraco-cms/backoffice/external/uui';
import type { User2FACodeInputElement } from '../components/code-input.element.js';
import '../components/code-input.element.js';

/** Must match UmbracoUserAppAuthenticator.Name in C#. */
const PROVIDER_NAME = 'Umbraco.Community.User2FA.Authenticator';

/**
 * Custom 2FA view for the Umbraco login screen.
 * Loaded by the login app when IBackOfficeTwoFactorOptions.GetTwoFactorView returns this module,
 * which the package only does for users whose sole enabled 2FA provider is User2FA.
 * The login app creates it with `new` and sets `providers` and `returnPath`.
 *
 * The login app keeps the custom view for the rest of the page session, even if "Return to login" is used
 * and a different user signs in. So if we are handed providers we wouldn't normally handle (more than one,
 * or not ours), we show a provider picker like Umbraco's default page, and only use the digit boxes for ours.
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

	/** Provider chosen in the picker. Only used when the picker is shown. */
	@state()
	private _selectedProvider?: string;

	@query('#mfacode')
	private _codeInput?: User2FACodeInputElement | UUIInputElement;

	/** True when the login app gave us providers we wouldn't normally be used for (see class docs). */
	get #showProviderPicker() {
		return this.providers.length > 1 || (this.providers.length === 1 && this.providers[0] !== PROVIDER_NAME);
	}

	/** The provider the code will be verified against. */
	get #provider() {
		if (this._selectedProvider && this.providers.includes(this._selectedProvider)) return this._selectedProvider;
		return this.providers.find((p) => p === PROVIDER_NAME) ?? this.providers[0] ?? PROVIDER_NAME;
	}

	#onProviderChange(e: Event) {
		this._selectedProvider = (e.target as UUISelectElement).value as string;
		this._buttonState = undefined;
	}

	#setError(message: string) {
		const codeInput = this._codeInput;
		if (!codeInput) return;
		codeInput.setCustomValidity(message);
		if (codeInput.localName === 'user2fa-code-input') {
			// Empty the boxes so the next code can be typed; the validity message is shown by the component.
			(codeInput as User2FACodeInputElement).clear();
		} else {
			const input = codeInput as UUIInputElement;
			input.error = !!message;
			input.errorMessage = message;
		}
	}

	async #handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (this._buttonState === 'waiting') return;

		const form = e.target as HTMLFormElement;
		const codeInput = this._codeInput;
		codeInput?.setCustomValidity('');
		if (codeInput && 'error' in codeInput) codeInput.error = false;

		if (!form.checkValidity()) {
			codeInput?.focus();
			return;
		}

		const code = new FormData(form).get('token') as string;

		this._buttonState = 'waiting';
		const error = await this.#verify(code, this.#provider);

		if (error) {
			this._buttonState = 'failed';
			this.#setError(error);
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
			if (response.status === 400) return this.localize.term('login_mfaInvalidCode');

			try {
				const problem = await response.json();
				return problem?.detail ?? problem?.title ?? this.localize.term('login_receivedErrorFromServer');
			} catch {
				return this.localize.term('login_receivedErrorFromServer');
			}
		} catch (error) {
			return error instanceof Error ? error.message : this.localize.term('login_receivedErrorFromServer');
		}
	}

	override render() {
		return html`
			<uui-form>
				<form id="LoginForm" @submit=${this.#handleSubmit} novalidate>
					<header id="header">
						<h1>
							<umb-localize key="login_mfaTitle">One last step</umb-localize>
						</h1>
						<p id="mfaText">
							<umb-localize key="login_mfaText">
								You have enabled 2-factor authentication and must verify your identity.
							</umb-localize>
						</p>
					</header>

					${this.#showProviderPicker ? this.#renderProviderPicker() : nothing}

					<uui-form-layout-item>
						<uui-label id="mfacodeLabel" for="mfacode" slot="label" required>
							<umb-localize key="login_mfaCodeInput">Verification code</umb-localize>
						</uui-label>
						${this.#provider === PROVIDER_NAME ? this.#renderDigitBoxes() : this.#renderTextInput()}
					</uui-form-layout-item>

					<uui-button
						.state=${this._buttonState}
						button-style="success"
						look="primary"
						color="default"
						label=${this.localize.term('login_validate')}
						type="submit"></uui-button>
				</form>
			</uui-form>

			<umb-back-to-login-button style="margin-top: var(--uui-size-space-6)"></umb-back-to-login-button>
		`;
	}

	#renderProviderPicker() {
		const selected = this.#provider;
		const options = this.providers.map((p) => ({ name: p, value: p, selected: p === selected }));
		return html`
			<uui-form-layout-item>
				<uui-label id="providerLabel" for="provider" slot="label" required>
					<umb-localize key="login_mfaMultipleText">Please choose a 2-factor provider</umb-localize>
				</uui-label>
				<uui-select
					id="provider"
					name="provider"
					label=${this.localize.term('login_mfaMultipleText')}
					.options=${options}
					aria-required="true"
					required
					@change=${this.#onProviderChange}></uui-select>
			</uui-form-layout-item>
		`;
	}

	#renderDigitBoxes() {
		return html`<user2fa-code-input
			id="mfacode"
			name="token"
			autofocus
			required
			auto-submit
			label=${this.localize.term('login_mfaCodeInput')}
			required-message=${this.localize.term('login_mfaCodeInputHelp')}
			incomplete-message=${this.localize.term('login_mfaCodeInputHelp')}></user2fa-code-input>`;
	}

	/** Same field as Umbraco's default page, for providers whose code format we don't know. */
	#renderTextInput() {
		return html`<uui-input
			id="mfacode"
			type="text"
			name="token"
			inputmode="numeric"
			autocomplete="one-time-code"
			placeholder=${this.localize.term('login_mfaCodeInputHelp')}
			aria-required="true"
			required
			required-message=${this.localize.term('login_mfaCodeInputHelp')}
			label=${this.localize.term('login_mfaCodeInput')}
			style="width:100%;"></uui-input>`;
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

			#provider {
				width: 100%;
				text-align: start;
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
