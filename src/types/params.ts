export interface NumberParamSpec {
  name: string;
  label: string;
  type: 'number';
  defaultValue: number;
  min: number;
  max: number;
  step: number;
}

export interface BooleanParamSpec {
  name: string;
  label: string;
  type: 'boolean';
  defaultValue: boolean;
}

export interface SelectParamSpec {
  name: string;
  label: string;
  type: 'select';
  defaultValue: string;
  options: string[];
}

export type ParamSpec = NumberParamSpec | BooleanParamSpec | SelectParamSpec;

export type ParamValue = number | boolean | string;
export type ParamValues = Record<string, ParamValue>;
