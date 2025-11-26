export interface IInstrument {
  bind(): void;
  unbind(): void;
  reset(doNotUpdate?: boolean): void;
  getLabels(): Iterable<number>;
}
