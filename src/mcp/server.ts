#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { searchProducts } from '../browser/search.js';
import { getCart, addToCart, setCartQuantity } from '../browser/cart.js';
import { validateOrder } from '../browser/checkout.js';

const server = new McpServer({
  name: 'auto-shop',
  version: '0.1.0',
});

server.tool(
  'search_products',
  'Recherche des produits sur Leclerc Drive et retourne les N premiers résultats (nom, prix, dispo).',
  {
    query: z.string().min(1).describe('Terme de recherche (ex: "lait demi-écrémé")'),
    limit: z.number().int().min(1).max(50).default(10).describe('Nombre max de résultats'),
  },
  async ({ query, limit }) => {
    const products = await searchProducts(query, limit);
    return { content: [{ type: 'text', text: JSON.stringify(products, null, 2) }] };
  }
);

server.tool(
  'get_cart',
  'Retourne le contenu actuel du panier Leclerc Drive.',
  {},
  async () => {
    const items = await getCart();
    return { content: [{ type: 'text', text: JSON.stringify(items, null, 2) }] };
  }
);

server.tool(
  'add_to_cart',
  'Ajoute un produit (identifié par son id Leclerc) au panier en quantité donnée.',
  {
    productId: z.string().min(1),
    quantity: z.number().int().min(1).max(50),
  },
  async ({ productId, quantity }) => {
    await addToCart(productId, quantity);
    return { content: [{ type: 'text', text: `OK: ${quantity}× ${productId} ajouté au panier.` }] };
  }
);

server.tool(
  'set_cart_quantity',
  'Fixe la quantité exacte d\'un produit dans le panier. quantity=0 supprime le produit. Utile pour réduire une qté trop élevée ou retirer un item.',
  {
    productId: z.string().min(1),
    quantity: z.number().int().min(0).max(50),
  },
  async ({ productId, quantity }) => {
    await setCartQuantity(productId, quantity);
    return { content: [{ type: 'text', text: `OK: produit ${productId} fixé à qty=${quantity}.` }] };
  }
);

server.tool(
  'validate_order',
  'DANGER — soumet la commande au drive. Exige confirm=true explicite et une intention humaine claire.',
  {
    confirm: z.boolean().describe('Doit être true pour autoriser la validation effective.'),
  },
  async ({ confirm }) => {
    const result = await validateOrder({ confirm });
    return { content: [{ type: 'text', text: `Commande validée: ${result.orderId}` }] };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[auto-shop] MCP server prêt sur stdio.');
