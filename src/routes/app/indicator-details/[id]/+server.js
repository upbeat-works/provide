import { json } from '@sveltejs/kit';
import { CatalogApiError, loadIndicatorTechnicalDetails } from '$lib/server/catalog-api.js';
import { loadIndicatorDescription } from '$lib/server/catalog-content.js';

export async function GET({ fetch, params, request, url }) {
  const id = params.id;
  const instance = url.searchParams.get('instance');
  if (!instance) {
    return json({ error: 'Missing required query parameter: instance' }, { status: 400 });
  }

  const signal = request?.signal;

  try {
    const { legacyUid, ...details } = await loadIndicatorTechnicalDetails(fetch, { id, instance, signal });
    const { description: editorialDescription, failed } = await loadIndicatorDescription(fetch, { id: legacyUid ?? id, signal });
    signal?.throwIfAborted();
    let description = details.ixmp4Description;

    if (editorialDescription) {
      description = editorialDescription;
    }

    if (description !== undefined) details.description = description;
    const headers = failed ? { 'Cache-Control': 'no-store', 'X-Content-Incomplete': 'true' } : undefined;
    return json(details, { headers });
  } catch (error) {
    if (error instanceof CatalogApiError) {
      return json({ error: error.message }, { status: error.status });
    }
    throw error;
  }
}
