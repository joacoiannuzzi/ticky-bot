interface TokenStore {
  readonly get: (namespace: string) => number | undefined;
  readonly set: (namespace: string, value: number) => void;
  readonly remove: (namespace: string) => void;
}

export const createTokenStore = (): TokenStore => {
  const tokens = new Map<string, number>();

  return {
    get: (namespace: string): number | undefined => tokens.get(namespace),
    set: (namespace: string, value: number): void => {
      tokens.set(namespace, value);
    },
    remove: (namespace: string): void => {
      tokens.delete(namespace);
    },
  };
};
