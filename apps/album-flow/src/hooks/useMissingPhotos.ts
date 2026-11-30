import { useCallback, useEffect, useMemo, useState } from "react";
import type { AlbumAssetV2 } from "@photo-tools/shared-types";
import { getDesktop } from "../desktop/api";
import { findMissing } from "../desktop/presence";

/**
 * Foto dell'album il cui file non si trova più sul disco (computer diverso, cartella spostata o rinominata).
 * Solo nell'app desktop e solo per le foto con un percorso; nel browser non c'è nulla da controllare.
 * `checking` resta vero finché il primo controllo non è finito: chi ricollega da solo aspetta l'esito.
 */
export function useMissingPhotos(assets: readonly AlbumAssetV2[]): { missingIds: ReadonlySet<string>; checking: boolean; recheck: () => void } {
  const [missingIds, setMissingIds] = useState<ReadonlySet<string>>(new Set());
  const [checking, setChecking] = useState(true);
  const [tick, setTick] = useState(0);
  const signature = useMemo(() => assets.map((asset) => asset.absolutePath ?? "").join("|"), [assets]);

  useEffect(() => {
    const api = getDesktop();
    const withPath = assets.filter((asset) => asset.absolutePath);
    if (!api?.statFiles || withPath.length === 0) { setMissingIds(new Set()); setChecking(false); return; }
    let alive = true;
    setChecking(true);
    void findMissing(withPath.map((asset) => ({ id: asset.id, path: asset.absolutePath! })), (paths) => api.statFiles!(paths), { alive: () => alive })
      .then((missing) => { if (alive && missing) setMissingIds(missing); })
      .catch(() => { if (alive) setMissingIds(new Set()); })
      .finally(() => { if (alive) setChecking(false); });
    return () => { alive = false; };
    // La firma dei percorsi (non l'array) decide quando ricontrollare.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, tick]);

  // Unità di rete ricollegata o disco acceso dopo: tornando nella finestra si ricontrolla, ma solo se manca qualcosa.
  const hasMissing = missingIds.size > 0;
  useEffect(() => {
    if (!hasMissing) return undefined;
    const again = () => { if (document.visibilityState !== "hidden") setTick((value) => value + 1); };
    window.addEventListener("focus", again);
    return () => window.removeEventListener("focus", again);
  }, [hasMissing]);

  const recheck = useCallback(() => setTick((value) => value + 1), []);
  return { missingIds, checking, recheck };
}
