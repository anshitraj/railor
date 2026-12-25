export const trmSource = {
  label: "Fuente: Portal de Datos Abiertos www.datos.gov.co",
  url: "https://www.datos.gov.co/Econom-a-y-Finanzas/Tasa-de-Cambio-Representativa-del-Mercado-TRM/32sa-8pi3/about_data",
  publisher: "Superintendencia Financiera de Colombia",
  definition: "https://www.superfinanciera.gov.co/publicaciones/60819/informes-y-cifrascifrasestablecimientos-de-creditoinformacion-periodicadiariatasa-de-cambio-representativa-del-mercado-trm-60819/",
  terms: "https://herramientas.datos.gov.co/terminos",
  license: "CC BY-SA 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
} as const;

export type TrmInterval = { from: string; through: string; rate: string };
export type TrmReport = {
  updated: string;
  intervals: TrmInterval[];
  expiresAt: number;
};
