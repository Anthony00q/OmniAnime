export type RemoteProviderId = 'animeav1' | 'jkanime';

export type ProviderFailureKind =
  | 'rate-limit'
  | 'verification'
  | 'denied'
  | 'timeout'
  | 'connection'
  | 'secure-connection'
  | 'unavailable'
  | 'not-found'
  | 'unreadable'
  | 'request-rejected'
  | 'unknown';

export interface ProviderFailure {
  provider: RemoteProviderId;
  kind: ProviderFailureKind;
  retryAt?: number;
}

export function readProviderFailure(error: unknown): ProviderFailure | undefined {
  return (error as { providerFailure?: ProviderFailure } | null)?.providerFailure;
}

export function providerFailureCopy({ provider, kind }: ProviderFailure) {
  const name = provider === 'animeav1' ? 'AnimeAV1' : 'JkAnime';
  const messages: Record<ProviderFailureKind, [string, string]> = {
    'rate-limit': [`${name} limitó temporalmente las consultas`, 'Podrás reintentar cuando termine la espera.'],
    verification: [
      `${name} pide verificar el acceso`,
      'Abre el sitio en el navegador para comprobar si está disponible.',
    ],
    denied: [`${name} rechazó el acceso`, 'Vuelve a intentarlo más tarde.'],
    timeout: [`${name} tardó demasiado en responder`, 'Puedes volver a intentar la consulta.'],
    connection: [`No se pudo conectar con ${name}`, 'Comprueba si el sitio está disponible e inténtalo de nuevo.'],
    'secure-connection': [`No se pudo conectar de forma segura con ${name}`, 'Inténtalo más tarde.'],
    unavailable: [`${name} no pudo responder`, 'Inténtalo de nuevo más tarde.'],
    'not-found': [
      `${name} no encontró este contenido`,
      'Puede que el contenido haya cambiado o ya no esté disponible.',
    ],
    unreadable: [
      `OmniAnime no pudo leer la respuesta de ${name}`,
      'La página puede haber cambiado. Inténtalo más tarde.',
    ],
    'request-rejected': [`${name} rechazó la consulta`, 'Revisa la búsqueda o vuelve a intentarlo más tarde.'],
    unknown: [`No se pudo consultar ${name}`, 'Inténtalo de nuevo más tarde.'],
  };
  const [title, description] = messages[kind];
  return { title, description };
}
