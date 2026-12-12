export function calculateRelevance(product: string, category: string | null, description: string | null): { score: number; explanation: string } {
  const context = `${category ?? ''} ${description ?? ''}`.toLowerCase();
  const retail = /(grocery|general store|supermarket|mart|retail)/.test(context);
  const productMentioned = context.includes(product.toLowerCase());
  const score = Math.min(100, 35 + (retail ? 40 : 0) + (productMentioned ? 25 : 0));
  return { score, explanation: `${retail ? 'Retail category match' : 'Category needs review'}${productMentioned ? '; product mentioned in public source' : '; score is based on category compatibility'}.` };
}
