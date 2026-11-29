import { css, customElement, html } from '@umbraco-cms/backoffice/external/lit';
import { UmbMfaProviderDefaultElement } from '@umbraco-cms/backoffice/current-user';
import type { User2FACodeInputElement } from '../components/code-input.element.js';
import '../components/code-input.element.js';

/**
 * The "Configure Two Factor" setup view for this provider.
 * Reuses Umbraco's default QR code setup flow and swaps the code text field for the digit-box code input.
 * @element user2fa-setup
 */
@customElement('user2fa-setup')
export class User2FASetupElement extends UmbMfaProviderDefaultElement {
	override render() {
		if (this._loading) {
			return html`<uui-loader-bar></uui-loader-bar>`;
		}

		return html`
			<uui-form>
				<form id="authForm" name="authForm" @submit=${this.submit} novalidate>
					<umb-body-layout headline=${this.displayName}>
						<div id="main">
							<uui-box .headline=${this.localize.term('member_2fa')}>
								<div class="text-center">
									<p id="qrDescription">
										<umb-localize key="user_2faQrCodeDescription">
											Scan this QR code with your authenticator app to enable two-factor authentication
										</umb-localize>
									</p>
									<img
										id="qrCode"
										.src=${this._qrCodeSetupImageUrl}
										alt=${this.localize.term('user_2faQrCodeAlt', this.displayName)}
										title=${this.localize.term('user_2faQrCodeTitle', this.displayName)}
										loading="eager" />
								</div>
								<uui-form-layout-item class="text-center">
									<uui-label for="code" slot="label" required>
										<umb-localize key="user_2faCodeInput"></umb-localize>
									</uui-label>
									<user2fa-code-input
										id="code"
										name="code"
										required
										auto-submit
										label=${this.localize.term('user_2faCodeInput')}
										required-message=${this.localize.term('user_2faCodeInputHelp')}
										incomplete-message=${this.localize.term('user_2faCodeInputHelp')}></user2fa-code-input>
								</uui-form-layout-item>
							</uui-box>
						</div>
						<div slot="actions">
							<uui-button
								type="button"
								look="secondary"
								.label=${this.localize.term('general_close')}
								@click=${this.close}>
								${this.localize.term('general_close')}
							</uui-button>
							<uui-button
								.state=${this._buttonState}
								type="submit"
								look="primary"
								.label=${this.localize.term('buttons_save')}>
								${this.localize.term('general_submit')}
							</uui-button>
						</div>
					</umb-body-layout>
				</form>
			</uui-form>
		`;
	}

	protected override async submit(e: SubmitEvent) {
		// Ignore a second submit (e.g. Enter pressed straight after auto-submit) while one is in flight.
		if (this._buttonState === 'waiting') {
			e.preventDefault();
			return;
		}

		await super.submit(e);

		// On an invalid code the base class sets a custom error; empty the boxes so the next code can be typed.
		const codeInput = this.codeField as unknown as User2FACodeInputElement | undefined;
		if (codeInput?.validity.customError) {
			codeInput.clear();
		}
	}

	static override styles = [
		...UmbMfaProviderDefaultElement.styles,
		css`
			#code {
				width: auto;
				max-width: none;
			}
		`,
	];
}

export default User2FASetupElement;

declare global {
	interface HTMLElementTagNameMap {
		'user2fa-setup': User2FASetupElement;
	}
}
