import { css, customElement, html, LitElement, nothing, property, query, state } from '@umbraco-cms/backoffice/external/lit';

/**
 * A one-time-code (2FA / OTP) input that shows each digit in its own box, styled with UUI design tokens.
 *
 * It is a single real `<input autocomplete="one-time-code">` laid over the boxes, so pasting a whole code,
 * password managers, SMS autofill and screen readers all work as they would with a normal text field.
 * The boxes are purely visual (`aria-hidden`).
 *
 * The element is form-associated: its value is submitted with the surrounding `<form>` under `name`.
 *
 * @element user2fa-code-input
 * @fires input - When the value changes (the native, composed input event from the inner field).
 * @fires change - When the value changes and has reached the full length.
 * @fires complete - When every box is filled. `detail.value` holds the code.
 * @csspart code - The wrapper around the boxes.
 * @csspart box - Each digit box.
 * @csspart error - The error message.
 * @cssprop --user2fa-code-input-box-width - Width of each box. Defaults to `var(--uui-size-12)`.
 * @cssprop --user2fa-code-input-box-height - Height of each box. Defaults to `var(--uui-size-14)`.
 * @cssprop --user2fa-code-input-gap - Space between boxes. Defaults to `var(--uui-size-space-3)`.
 */
@customElement('user2fa-code-input')
export class User2FACodeInputElement extends LitElement {
	static readonly formAssociated = true;

	static override shadowRootOptions: ShadowRootInit = { ...LitElement.shadowRootOptions, delegatesFocus: true };

	/** Number of digits in the code. */
	@property({ type: Number })
	length = 6;

	/** The current code (digits only). */
	@property()
	get value() {
		return this.#value;
	}
	set value(newValue: string) {
		const oldValue = this.#value;
		this.#value = this.#sanitize(newValue ?? '');
		this.#syncForm();
		this.requestUpdate('value', oldValue);
	}
	#value = '';

	/** Name used when the value is submitted with a form. */
	@property({ reflect: true })
	name = '';

	/** Accessible name of the field, read by screen readers. */
	@property()
	label = 'Verification code';

	/** Makes the field required for form validation. */
	@property({ type: Boolean, reflect: true })
	required = false;

	/** Disables the field. */
	@property({ type: Boolean, reflect: true })
	disabled = false;

	/**
	 * Submits the parent form as soon as every box is filled (typed, pasted or autofilled).
	 * The `auto-submit-hint` is then shown and announced so users know beforehand (WCAG 3.2.2 On Input).
	 */
	@property({ type: Boolean, attribute: 'auto-submit' })
	autoSubmit = false;

	/** Hint shown under the boxes when `auto-submit` is on. Set to an empty string to hide it. */
	@property({ attribute: 'auto-submit-hint' })
	autoSubmitHint = 'The code is checked automatically once all digits are entered.';

	/** Message used when the field is required and empty. */
	@property({ attribute: 'required-message' })
	requiredMessage = 'Please enter the verification code';

	/** Message used when only part of the code has been entered. */
	@property({ attribute: 'incomplete-message' })
	incompleteMessage = 'Please enter all digits of the code';

	@state()
	private _focused = false;

	@state()
	private _showError = false;

	@query('#input')
	private _input!: HTMLInputElement;

	#internals: ElementInternals;
	#customError = '';
	#lastCompletedValue = '';

	constructor() {
		super();
		this.#internals = this.attachInternals();
		this.addEventListener('invalid', () => {
			this._showError = true;
		});
	}

	// Standard form-control surface, wired through ElementInternals.
	get form() {
		return this.#internals.form;
	}
	get type() {
		return this.localName;
	}
	get validity() {
		return this.#internals.validity;
	}
	get validationMessage() {
		return this.#internals.validationMessage;
	}
	get willValidate() {
		return this.#internals.willValidate;
	}
	checkValidity() {
		return this.#internals.checkValidity();
	}
	reportValidity() {
		return this.#internals.reportValidity();
	}

	/**
	 * Sets a custom error (e.g. "Invalid code" from the server) and shows it. Pass an empty string to clear it.
	 * The custom error also clears itself as soon as the user changes the code.
	 * @param message The error message.
	 */
	setCustomValidity(message: string) {
		this.#customError = message ?? '';
		this._showError = !!this.#customError;
		this.#syncForm();
	}

	/** Empties the field and focuses it, keeping any custom error visible. */
	clear() {
		this.value = '';
		this.#lastCompletedValue = '';
		if (this._input) this._input.value = '';
		this.focus();
	}

	override focus(options?: FocusOptions) {
		this._input?.focus(options);
	}

	override connectedCallback() {
		super.connectedCallback();
		this.#syncForm();
	}

	protected override firstUpdated() {
		// Wait a frame: hosts such as the login screen swap views around the same time and would steal focus.
		if (this.hasAttribute('autofocus')) requestAnimationFrame(() => this.focus());
	}

	protected override updated(changed: Map<PropertyKey, unknown>) {
		if (changed.has('length') || changed.has('required')) {
			this.#value = this.#sanitize(this.#value);
			this.#syncForm();
		}
	}

	formResetCallback() {
		this.#customError = '';
		this._showError = false;
		this.clear();
	}

	formDisabledCallback(disabled: boolean) {
		this.disabled = disabled;
	}

	formStateRestoreCallback(state: string) {
		this.value = state;
	}

	#sanitize(raw: string) {
		return raw.replace(/\D/g, '').slice(0, this.length);
	}

	#syncForm() {
		const value = this.#value;
		this.#internals.setFormValue(value, value);

		const anchor = this._input ?? undefined;
		if (this.#customError) {
			this.#internals.setValidity({ customError: true }, this.#customError, anchor);
		} else if (this.required && value.length === 0) {
			this.#internals.setValidity({ valueMissing: true }, this.requiredMessage, anchor);
		} else if (value.length > 0 && value.length < this.length) {
			this.#internals.setValidity({ tooShort: true }, this.incompleteMessage, anchor);
		} else {
			this.#internals.setValidity({});
		}
	}

	#onInput(e: InputEvent) {
		const input = e.target as HTMLInputElement;
		const sanitized = this.#sanitize(input.value);

		// Keep the real input in sync with the cleaned value (strips spaces, dashes, letters, extra digits).
		if (input.value !== sanitized) input.value = sanitized;
		this.#keepCaretAtEnd();

		if (sanitized === this.#value) return;

		// Any edit clears a server-side error such as "Invalid code", and hides validation errors
		// until the next submit so the alert doesn't keep announcing while the user is typing.
		this.#customError = '';
		this._showError = false;

		this.value = sanitized;

		if (sanitized.length === this.length) {
			if (sanitized !== this.#lastCompletedValue) {
				this.#lastCompletedValue = sanitized;
				this.dispatchEvent(new Event('change', { bubbles: true }));
				this.dispatchEvent(
					new CustomEvent('complete', { bubbles: true, composed: true, detail: { value: sanitized } }),
				);
				if (this.autoSubmit) this.#internals.form?.requestSubmit();
			}
		} else {
			this.#lastCompletedValue = '';
		}
	}

	#keepCaretAtEnd = () => {
		const input = this._input;
		if (!input) return;
		const end = input.value.length;
		if (input.selectionStart !== end || input.selectionEnd !== end) {
			input.setSelectionRange(end, end);
		}
	};

	#onFocus() {
		this._focused = true;
		// Wait for the click that focused us to place the caret, then move it to the end.
		requestAnimationFrame(this.#keepCaretAtEnd);
	}

	#onBlur() {
		this._focused = false;
	}

	#renderBoxes() {
		const activeIndex = Math.min(this.#value.length, this.length - 1);
		// Split even-length codes into two halves (e.g. 123 456) to make reading across from an app easier.
		const groupEnd = this.length >= 6 && this.length % 2 === 0 ? this.length / 2 - 1 : -1;
		const boxes = [];
		for (let i = 0; i < this.length; i++) {
			const digit = this.#value[i] ?? '';
			const active = this._focused && i === activeIndex;
			const showCaret = active && !digit;
			boxes.push(
				html`<div
					part="box"
					class="box ${digit ? 'filled' : ''} ${active ? 'active' : ''} ${i === groupEnd ? 'group-end' : ''}">
					${digit}${showCaret ? html`<span class="caret"></span>` : nothing}
				</div>`,
			);
		}
		return boxes;
	}

	override render() {
		const hasError = this._showError && !this.validity.valid;
		const hint = this.autoSubmit ? this.autoSubmitHint : '';
		const describedBy = [hint ? 'hint' : '', hasError ? 'error' : ''].filter(Boolean).join(' ');
		return html`
			<div id="code" part="code" class=${hasError ? 'invalid' : ''}>
				<input
					id="input"
					type="text"
					inputmode="numeric"
					autocomplete="one-time-code"
					enterkeyhint="done"
					spellcheck="false"
					pattern=${`\\d{${this.length}}`}
					.value=${this.#value}
					?disabled=${this.disabled}
					?required=${this.required}
					aria-label=${this.label}
					aria-invalid=${hasError ? 'true' : 'false'}
					aria-describedby=${describedBy || nothing}
					@input=${this.#onInput}
					@focus=${this.#onFocus}
					@blur=${this.#onBlur}
					@select=${this.#keepCaretAtEnd}
					@click=${this.#keepCaretAtEnd}
					@keyup=${this.#keepCaretAtEnd} />
				<div class="boxes" aria-hidden="true">${this.#renderBoxes()}</div>
			</div>
			${hint ? html`<div id="hint" part="hint">${hint}</div>` : nothing}
			<div id="error" part="error" role="alert">${hasError ? this.validationMessage : nothing}</div>
		`;
	}

	static override styles = css`
		:host {
			display: inline-block;
			vertical-align: middle;
			--_box-width: var(--user2fa-code-input-box-width, var(--uui-size-12, 36px));
			--_box-height: var(--user2fa-code-input-box-height, var(--uui-size-14, 42px));
			--_gap: var(--user2fa-code-input-gap, var(--uui-size-space-3, 9px));
		}

		#code {
			position: relative;
			display: inline-block;
			/* Stops the input's password-manager strip from causing horizontal scroll; the margin keeps focus outlines. */
			overflow: clip;
			overflow-clip-margin: 4px;
		}

		.boxes {
			display: flex;
			gap: var(--_gap);
		}

		.box {
			box-sizing: border-box;
			width: var(--_box-width);
			height: var(--_box-height);
			display: flex;
			align-items: center;
			justify-content: center;
			border: 1px solid var(--uui-color-border, #d8d7d9);
			border-radius: var(--uui-border-radius, 3px);
			background-color: var(--uui-color-surface, #fff);
			color: var(--uui-color-text, #060606);
			font-family: inherit;
			font-size: var(--uui-type-h4-size, 1.5rem);
			font-weight: 700;
			font-variant-numeric: tabular-nums;
			transition: border-color 120ms ease;
		}

		.box.group-end {
			margin-right: var(--_gap);
		}

		:host(:hover) .box {
			border-color: var(--uui-color-border-standalone, #c2c2c2);
		}

		.box.filled {
			border-color: var(--uui-color-border-emphasis, #a1a1a1);
		}

		.box.active {
			border-color: var(--uui-color-border-emphasis, #a1a1a1);
			outline: calc(2px * var(--uui-show-focus-outline, 1)) solid var(--uui-color-focus, #3879ff);
		}

		.invalid .box,
		:host(:hover) .invalid .box {
			border-color: var(--uui-color-invalid, #d42054);
		}

		:host([disabled]) .box {
			background-color: var(--uui-color-disabled, #f3f3f5);
			border-color: var(--uui-color-disabled, #f3f3f5);
			color: var(--uui-color-disabled-contrast, #c4c4c4);
		}

		.caret {
			width: 1px;
			height: 50%;
			background-color: var(--uui-color-text, #060606);
			animation: blink 1s step-end infinite;
		}

		@keyframes blink {
			50% {
				opacity: 0;
			}
		}

		@media (prefers-reduced-motion: reduce) {
			.caret {
				animation: none;
			}
		}

		/*
		 * The real input covers the boxes so clicks, taps, long-press paste and autofill all hit it.
		 * It is 40px wider than the boxes, with that strip clipped away, so password manager icons
		 * (drawn just inside an input's right edge) land beside the last box, not on top of it.
		 * Same approach and size as the input-otp library.
		 */
		#input {
			position: absolute;
			top: 0;
			left: 0;
			width: calc(100% + 40px);
			clip-path: inset(0 40px 0 0);
			height: 100%;
			box-sizing: border-box;
			margin: 0;
			padding: 0;
			border: 0;
			outline: none;
			background: transparent;
			color: transparent;
			caret-color: transparent;
			-webkit-text-fill-color: transparent;
			/* 16px stops iOS Safari zooming the page on focus. */
			font-size: 16px;
			letter-spacing: var(--_box-width);
			cursor: text;
		}

		#input::selection {
			background: transparent;
		}

		#input:-webkit-autofill,
		#input:autofill {
			-webkit-text-fill-color: transparent;
			-webkit-box-shadow: 0 0 0 1000px transparent inset;
			transition: background-color 9999s ease-out;
		}

		#input:disabled {
			cursor: not-allowed;
		}

		#hint {
			margin-top: var(--uui-size-space-2, 6px);
			color: var(--uui-color-text-alt, #515054);
			font-size: var(--uui-type-small-size, 12px);
		}

		/* Windows High Contrast / forced colours: keep the input's own text hidden and use system colours. */
		@media (forced-colors: active) {
			#input {
				forced-color-adjust: none;
				color: transparent;
				-webkit-text-fill-color: transparent;
				background: transparent;
			}

			.box {
				border-color: CanvasText;
			}

			.box.active {
				outline-color: Highlight;
			}

			.caret {
				forced-color-adjust: none;
				background-color: CanvasText;
			}

			.invalid .box {
				border-color: Mark;
			}
		}

		#error {
			margin-top: var(--uui-size-space-2, 6px);
			color: var(--uui-color-invalid-standalone, #c4123e);
			font-size: var(--uui-type-small-size, 12px);
		}

		/* Kept in the accessibility tree when empty so the live region announces new errors. */
		#error:empty {
			margin: 0;
		}
	`;
}

declare global {
	interface HTMLElementTagNameMap {
		'user2fa-code-input': User2FACodeInputElement;
	}
}
