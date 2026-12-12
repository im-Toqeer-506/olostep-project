export function generateQueries(city: string, area: string, categories: string[]): string[] {
  return [...new Set(categories.map((category) => `${category.trim()} in ${area.trim()} ${city.trim()} Pakistan`))];
}
