/**
 * «Master» locale delle anteprime: alla prima lettura completa di una foto pesante (per esempio un JPG da 20 MB su un
 * disco di rete) se ne tiene in cache una copia a 2400 px, e le taglie minori (miniature, anteprime da 1400) si ricavano
 * da lì invece di rileggere ogni volta l'originale. La master usa la stessa chiave della cache delle anteprime a 2400 px,
 * quindi anche una richiesta di anteprima a quella taglia la trova già pronta.
 */

export const PREVIEW_MASTER_DIMENSION = 2400;

/** Sotto questa dimensione l'originale si rilegge senza problemi: non vale lo spazio in cache. */
export const PREVIEW_MASTER_MIN_SOURCE_BYTES = 4 * 1024 * 1024;

/**
 * Una taglia si può ricavare dalla master solo se è più piccola e se la richiesta porta l'impronta del file
 * (percorso, dimensione e data di modifica): senza, una foto modificata sul disco continuerebbe a uscire vecchia.
 */
export function canDeriveFromPreviewMaster(maxDimension: number, sourceFileKey: string | undefined): boolean {
  return Boolean(sourceFileKey) && maxDimension > 0 && maxDimension < PREVIEW_MASTER_DIMENSION;
}

export function shouldBuildPreviewMaster(sourceBytes: number, maxDimension: number, sourceFileKey: string | undefined): boolean {
  return canDeriveFromPreviewMaster(maxDimension, sourceFileKey) && sourceBytes >= PREVIEW_MASTER_MIN_SOURCE_BYTES;
}
