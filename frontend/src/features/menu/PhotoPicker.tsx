import { ImageSquare, Trash, UploadSimple } from '@phosphor-icons/react';
import { useState } from 'react';
import { api } from '@ahvanam/shared';
import { messageOf, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { Btn, I, Input, Photo } from '../../ui/kit';

/** Upload a photo or paste its address. Either way we keep our own copy (§13), then show it before saving. */
export function PhotoPicker({
  value,
  name,
  onChange,
}: {
  value: string | null;
  name: string;
  onChange: (url: string | null) => void;
}) {
  const { path } = useOutlet();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState<'file' | 'url' | null>(null);
  const [error, setError] = useState('');
  const run = async (kind: 'file' | 'url', body: unknown, to: string) => {
    setBusy(kind);
    setError('');
    try {
      onChange((await post(api.image, `${path}/menu/images${to}`, body)).url);
      setUrl('');
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  };
  return (
    <fieldset className="plain">
      <legend>Photo</legend>
      <div className="upload">
        <div className="thumb">
          {busy ? (
            <span className="ph">
              <span className="spin" />
            </span>
          ) : (
            <Photo url={value} name={name} icon={ImageSquare} />
          )}
        </div>
        <div className="acts">
          <span className="btn small ghost file">
            <I of={UploadSimple} />
            Choose photo
            <input
              type="file"
              aria-label="Choose a photo"
              accept="image/jpeg,image/png,image/webp"
              disabled={!!busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) return setError('Choose a photo smaller than 5 MB');
                const body = new FormData();
                body.append('photo', file);
                void run('file', body, '');
              }}
            />
          </span>
          {value && (
            <Btn small look="quiet" icon={Trash} disabled={!!busy} onClick={() => onChange(null)}>
              Remove
            </Btn>
          )}
        </div>
      </div>
      <div className="inline" style={{ alignItems: 'end' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Input
            label="Or paste a photo address"
            type="url"
            placeholder="https://"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (url) void run('url', { url: url.trim() }, '/from-url');
              }
            }}
          />
        </div>
        <Btn
          disabled={!url.trim() || !!busy}
          busy={busy === 'url'}
          onClick={() => void run('url', { url: url.trim() }, '/from-url')}
        >
          Preview
        </Btn>
      </div>
      {error && (
        <em className="err" role="alert">
          {error}
        </em>
      )}
    </fieldset>
  );
}
