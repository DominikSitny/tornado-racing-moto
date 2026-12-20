'use client';

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Button, Switch } from '@nextui-org/react';
import { Box } from 'lucide-react';
import type { ModelSpec } from '@/lib/part-models/types';

const Part3DModal = dynamic(() => import('@/components/Part3DModal'), { ssr: false });

type Kind = 'photo' | '3d';

/**
 * Anzeige-Einstellungen aller Teile (Foto / 3D-Modell sichtbar?) laden und ändern.
 * Wird einmal im Admin-Katalog benutzt; die Schalter selbst sitzen in jeder Teile-Karte.
 */
export function useDisplaySettings(password: string) {
  const [hidden3d, setHidden3d] = useState<Set<string>>(new Set());
  const [hiddenPhotos, setHiddenPhotos] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const call = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch('/api/model3d', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setHidden3d(new Set(data.hidden ?? []));
      setHiddenPhotos(new Set(data.hiddenPhotos ?? []));
    },
    [password]
  );

  useEffect(() => {
    if (!password) return;
    queueMicrotask(() =>
      call({ action: 'list' })
        .then(() => setReady(true))
        .catch((e) => setError(`Foto-/3D-Einstellungen konnten nicht geladen werden: ${e instanceof Error ? e.message : e}`))
    );
  }, [call, password]);

  const set = useCallback(
    async (kind: Kind, id: string, show: boolean) => {
      const update = (prev: Set<string>) => {
        const next = new Set(prev);
        if (show) next.delete(id);
        else next.add(id);
        return next;
      };
      // sofort anzeigen, bei Fehler neu laden
      if (kind === 'photo') setHiddenPhotos(update);
      else setHidden3d(update);
      setError(null);
      try {
        await call({ action: 'set', kind, ids: [id], show });
      } catch (e) {
        setError(`Speichern fehlgeschlagen: ${e instanceof Error ? e.message : e}`);
        call({ action: 'list' }).catch(() => {});
      }
    },
    [call]
  );

  return { hidden3d, hiddenPhotos, ready, error, set };
}

/** Zwei Schalter in der Teile-Karte: Foto zeigen? 3D-Modell zeigen? (+ 3D-Vorschau) */
export default function PartDisplaySwitches({
  id,
  name,
  hasImage,
  spec,
  settings,
}: {
  id: string;
  name: string;
  hasImage: boolean;
  spec: ModelSpec | null;
  settings: ReturnType<typeof useDisplaySettings>;
}) {
  const [preview, setPreview] = useState(false);
  const closePreview = useCallback(() => setPreview(false), []);
  const { hidden3d, hiddenPhotos, ready, set } = settings;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-default-100 pt-2">
      <Switch
        size="sm"
        color="primary"
        isSelected={hasImage && !hiddenPhotos.has(id)}
        isDisabled={!ready || !hasImage}
        onValueChange={(v) => set('photo', id, v)}
        aria-label={`Foto anzeigen: ${name}`}
      >
        <span className="text-sm">Foto</span>
      </Switch>
      {spec ? (
        <>
          <Switch
            size="sm"
            color="success"
            isSelected={!hidden3d.has(id)}
            isDisabled={!ready}
            onValueChange={(v) => set('3d', id, v)}
            aria-label={`3D-Modell anzeigen: ${name}`}
          >
            <span className="text-sm">3D-Modell</span>
          </Switch>
          <Button size="sm" variant="light" className="ml-auto" startContent={<Box size={15} />} onClick={() => setPreview(true)}>
            3D ansehen
          </Button>
        </>
      ) : (
        <span className="text-xs text-default-400">kein 3D-Modell</span>
      )}
      {preview && spec && (
        <Part3DModal
          spec={spec}
          name={name}
          onClose={closePreview}
          texts={{ title: '3D-Modell', hint: 'Ziehen zum Drehen', loading: '3D-Modell wird geladen …', failed: '3D-Modell konnte nicht geladen werden.', close: 'Schließen' }}
        />
      )}
    </div>
  );
}
