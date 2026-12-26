import { ImageSquare, Trash, UploadSimple } from '@phosphor-icons/react';
import { useEffect, useId, useState } from 'react';
import { api } from '@ahvanam/shared';
import { messageOf, photoUrl, post } from '../../lib/api';
import { useOutlet } from '../../lib/auth';
import { Btn, I, Input } from '../../ui/kit';

/**
 * A photo can be uploaded, linked, or both. An upload is kept in our photo store and always wins.
 * A link is used exactly as it is, never copied. The preview shows what guests will see.
 */
export function PhotoPicker({
  upload,
  link,
  name,
  linkError,
  onUpload,
  onLink,
  onBusy,
}: {
  upload: string | null;
  link: string;
  name: string;
  linkError?: string;
  onUpload: (url: string | null) => void;
  onLink: (url: string) => void;
  onBusy?: (busy: boolean) => void;
}) {
  const { path } = useOutlet();
  const about = useId();
  /** The chosen file itself, on screen while it is still being sent. */
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => () => void (sending && URL.revokeObjectURL(sending)), [sending]);

  const send = async (file: File) => {
    setError('');
    if (file.size > 5 * 1024 * 1024) return setError('Choose a photo smaller than 5 MB');
    setSending(URL.createObjectURL(file));
    onBusy?.(true);
    try {
      const body = new FormData();
      body.append('photo', file);
      onUpload((await post(api.image, `${path}/menu/images`, body)).url);
    } catch (e) {
      setError(`The photo was not uploaded. ${messageOf(e)}`);
    } finally {
      setSending(null);
      onBusy?.(false);
    }
  };
  const good = /^https:\/\/[^\s/]+\.[^\s/]+/.test(link.trim());
  const url = sending ?? (upload ? photoUrl(upload) : good ? link.trim() : null);
  const failed = !!url && broken === url;
  const status = sending
    ? 'Sending the photo…'
    : failed
      ? upload
        ? 'The saved photo cannot be loaded right now. Guests see a drawing instead.'
        : 'No picture opens at this link. Guests would see a drawing instead. Use the address of the picture itself, or upload the photo.'
      : upload
        ? link.trim()
          ? 'Guests see the uploaded photo. The link is used if you remove the upload.'
          : 'Guests see the uploaded photo.'
        : good
          ? 'Guests see the photo from this link.'
          : 'No photo yet. Guests see a drawing instead.';
  return (
    <fieldset className="plain">
      <legend>Photo</legend>
      <div className="upload">
        <div className="thumb">
          {url && !failed ? (
            <img
              src={url}
              alt={`Preview of ${name}`}
              referrerPolicy="no-referrer"
              onError={() => setBroken(url)}
            />
          ) : (
            <span className="ph">
              <I of={ImageSquare} />
            </span>
          )}
        </div>
        <div style={{ display: 'grid', gap: 8, minWidth: 0 }}>
          <div className="acts" style={{ justifyContent: 'start' }}>
            <span className={`btn small ghost file${sending ? ' busy' : ''}`}>
              {sending ? <span className="spin" aria-hidden /> : <I of={UploadSimple} />}
              {upload ? 'Replace the upload' : 'Upload a photo'}
              <input
                type="file"
                aria-label="Upload a photo"
                accept="image/jpeg,image/png,image/webp"
                disabled={!!sending}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void send(file);
                }}
              />
            </span>
            {upload && (
              <Btn small look="quiet" icon={Trash} disabled={!!sending} onClick={() => onUpload(null)}>
                Remove the upload
              </Btn>
            )}
          </div>
          <p className={failed ? 'err' : 'muted'} role="status" id={about}>
            {status}
          </p>
        </div>
      </div>
      <Input
        label="Or use a photo from another site (its https:// link)"
        type="url"
        inputMode="url"
        placeholder="https://"
        maxLength={5000}
        value={link}
        error={linkError}
        onChange={(e) => onLink(e.target.value)}
      />
      {error && (
        <em className="err" role="alert">
          {error}
        </em>
      )}
    </fieldset>
  );
}
