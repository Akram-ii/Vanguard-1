export function withId<T>(id: string, data: unknown): T & { id: string } {
  return Object.assign({}, data, { id }) as T & { id: string };
}
