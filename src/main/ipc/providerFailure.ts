import { fail } from '../../types/api';
import { ProviderRequestError } from '../../services/providers/ProviderRequestGuard';

export function providerFailureResponse(error: unknown) {
  if (!(error instanceof ProviderRequestError)) return undefined;
  return { ...fail('PROVIDER_FAILURE', error.message), providerFailure: error.failure };
}
