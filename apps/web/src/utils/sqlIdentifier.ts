export function quoteSqlId(identifier: string, engine?: string): string {
  if (engine === 'mysql' || engine === 'mariadb') {
    return `\`${identifier.replaceAll('`', '``')}\``
  }
  return `"${identifier.replaceAll('"', '""')}"`
}
