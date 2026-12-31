/**
 * Type definitions for `// @param` metadata declarations and reactive parameter values.
 *
 * @module
 */

/** Numeric range-slider parameter parsed from `// @param name: number = default [min..max, step=s] "Label"`. */
export interface NumberParamSpec {
  /** Identifier used as the property key on `params`. */
  name: string;
  /** Human-readable control label shown in `ParamControls`. */
  label: string;
  /** Discriminator for numeric range sliders. */
  type: 'number';
  /** Default numeric value clamped to `[min, max]`. */
  defaultValue: number;
  /** Lower slider bound (inclusive). */
  min: number;
  /** Upper slider bound (inclusive). */
  max: number;
  /** Positive slider increment step. */
  step: number;
}

/** Boolean toggle parameter parsed from `// @param name: boolean = true "Label"`. */
export interface BooleanParamSpec {
  /** Identifier used as the property key on `params`. */
  name: string;
  /** Human-readable control label shown in `ParamControls`. */
  label: string;
  /** Discriminator for boolean toggle switches. */
  type: 'boolean';
  /** Default checked state. */
  defaultValue: boolean;
}

/** Dropdown select parameter parsed from `// @param name: select = "a" ["a", "b"] "Label"`. */
export interface SelectParamSpec {
  /** Identifier used as the property key on `params`. */
  name: string;
  /** Human-readable control label shown in `ParamControls`. */
  label: string;
  /** Discriminator for select dropdowns. */
  type: 'select';
  /** Default selected option (guaranteed present in `options`). */
  defaultValue: string;
  /** Ordered selectable string values. */
  options: string[];
}

/** Discriminated union of all supported reactive parameter specifications. */
export type ParamSpec = NumberParamSpec | BooleanParamSpec | SelectParamSpec;

/** Runtime primitive value bound to an interactive parameter control. */
export type ParamValue = number | boolean | string;

/** Reactive key-value map passed to `render(params, datasets)` inside QuickJS. */
export type ParamValues = Record<string, ParamValue>;
