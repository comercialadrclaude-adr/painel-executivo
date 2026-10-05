// Onde estão as faturáveis Social. O card "Venda Faturável" conta o Social das 60
// faturáveis, estejam elas implantadas no período ou não; a aba de Implantações só
// conta o Social das implantações do período. Os dois números medem universos
// diferentes e não precisam ser iguais, então o card abre o Social em três partes
// que somam o Social do card (nenhum número do card muda, só ganha esta divisão):
//
//   implantedAndSocial  implantada no período e Social nas Implantações
//   implantedNotSocial   implantada no período, mas NÃO Social nas Implantações (a
//                    evidência de Social das duas regras não é idêntica)
//   outside          fora das implantações do período (implantada em outro mês ou
//                    ainda não implantada)
export type SocialPlace = "implantedAndSocial" | "implantedNotSocial" | "outside";

export type SocialSplit = Record<SocialPlace, number> & { total: number };

// `socialInImplantation` tem uma entrada por matrícula implantada no período:
// verdadeira quando a Implantação a conta como Social.
export function socialPlace(
  connection: string,
  socialInImplantation: ReadonlyMap<string, boolean>,
): SocialPlace {
  if (!connection || !socialInImplantation.has(connection)) return "outside";
  return socialInImplantation.get(connection) ? "implantedAndSocial" : "implantedNotSocial";
}

export function splitSocialFaturables(
  connections: Iterable<string>,
  socialInImplantation: ReadonlyMap<string, boolean>,
): SocialSplit {
  const split: SocialSplit = {
    implantedAndSocial: 0,
    implantedNotSocial: 0,
    outside: 0,
    total: 0,
  };
  for (const connection of connections) {
    split[socialPlace(connection, socialInImplantation)] += 1;
    split.total += 1;
  }
  return split;
}

export const SOCIAL_PLACE_LABEL: Record<SocialPlace, string> = {
  implantedAndSocial: "Implantada no período e Social nas Implantações",
  implantedNotSocial: "Implantada no período, mas não Social nas Implantações",
  outside: "Fora das implantações do período",
};
