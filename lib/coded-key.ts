// Dados sensíveis que as regras precisam reconhecer (nome de colaborador, número de O.S., matrícula) não ficam escritos
// no código: fica só a chave embaralhada do valor (pedido do usuário, 30/12/2026: "quero que deixe as informações
// sensivel oculta mude para numeros e codigos"). Para incluir um valor novo, grave aqui a chave de codedKey(valor), nunca
// o valor. É um embaralhamento, não uma criptografia: um número curto de O.S. pode ser achado por tentativa.
export function codedKey(value: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(16);
}
