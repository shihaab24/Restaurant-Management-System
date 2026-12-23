import { CircleHalf, Moon, Sun } from '@phosphor-icons/react';
import { setLook, useLook } from '../../lib/look';
import { I, Seg, Switch } from '../../ui/kit';

export function Appearance() {
  const look = useLook();
  return (
    <div className="card sheet">
      <h2>Appearance</h2>
      <div className="opt">
        <div>
          <b>Theme</b>
          <p>Day for bright rooms, Evening for low light, or follow this device.</p>
        </div>
        <Seg
          label="Theme"
          value={look.theme}
          onChange={(theme) => setLook({ theme })}
          options={[
            {
              value: 'day',
              label: (
                <>
                  <I of={Sun} />
                  Day
                </>
              ),
            },
            {
              value: 'evening',
              label: (
                <>
                  <I of={Moon} />
                  Evening
                </>
              ),
            },
            {
              value: 'auto',
              label: (
                <>
                  <I of={CircleHalf} />
                  Auto
                </>
              ),
            },
          ]}
        />
      </div>
      <div className="opt">
        <div>
          <b>Motion</b>
          <p>Smooth movement between screens and cards.</p>
        </div>
        <Switch
          name="Motion"
          on={look.motion}
          label={look.motion ? 'On' : 'Off'}
          onChange={(motion) => setLook({ motion })}
        />
      </div>
    </div>
  );
}
