export type Product = {
  id: string;
  name: string;
  priceEur: number;
  unit?: string;
  available: boolean;
};

export type CartItem = {
  product: Product;
  quantity: number;
};

export class HumanActionRequired extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HumanActionRequired';
  }
}

export class NotImplementedYet extends Error {
  constructor(what: string) {
    super(`${what} pas encore implémenté (Phase 2). À mapper sur la vraie UI Leclerc Drive après reconnaissance.`);
    this.name = 'NotImplementedYet';
  }
}
