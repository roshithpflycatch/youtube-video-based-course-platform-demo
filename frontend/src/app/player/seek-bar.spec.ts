import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { SeekBar } from './seek-bar';

describe('SeekBar', () => {
  beforeEach(() => TestBed.configureTestingModule({}));

  async function render(inputs: { current?: number; duration?: number; buffered?: number; disabled?: boolean } = {}) {
    const fixture = TestBed.createComponent(SeekBar);
    fixture.componentRef.setInput('current', inputs.current ?? 10);
    fixture.componentRef.setInput('duration', inputs.duration ?? 100);
    fixture.componentRef.setInput('buffered', inputs.buffered ?? 0.5);
    fixture.componentRef.setInput('disabled', inputs.disabled ?? false);
    await fixture.whenStable();
    const el = fixture.nativeElement.querySelector('.seek') as HTMLElement;
    // jsdom has no layout: pretend the bar is 200px wide starting at x=0.
    el.getBoundingClientRect = () => ({ left: 0, width: 200, top: 0, height: 22, right: 200, bottom: 22, x: 0, y: 0, toJSON: () => ({}) });
    const seeks: number[] = [];
    const scrubs: (number | null)[] = [];
    fixture.componentInstance.seek.subscribe((t) => seeks.push(t));
    fixture.componentInstance.scrub.subscribe((t) => scrubs.push(t));
    const fire = (type: string, clientX: number) =>
      el.dispatchEvent(new MouseEvent(type, { clientX, button: 0, bubbles: true }));
    return { fixture, el, seeks, scrubs, fire };
  }

  it('exposes slider semantics with a readable value', async () => {
    const { el } = await render({ current: 75, duration: 125 });
    expect(el.getAttribute('role')).toBe('slider');
    expect(el.getAttribute('aria-valuemax')).toBe('125');
    expect(el.getAttribute('aria-valuenow')).toBe('75');
    expect(el.getAttribute('aria-valuetext')).toBe('1:15 of 2:05');
  });

  it('renders played and buffered widths', async () => {
    const { fixture } = await render({ current: 25, duration: 100, buffered: 0.6 });
    const played = fixture.nativeElement.querySelector('.played') as HTMLElement;
    const buffered = fixture.nativeElement.querySelector('.buffered') as HTMLElement;
    expect(played.style.width).toBe('25%');
    expect(buffered.style.width).toBe('60%');
  });

  it('seeks to the time under the pointer on click', async () => {
    const { seeks, fire } = await render();
    fire('pointerdown', 100); // halfway across a 200 px bar
    fire('pointerup', 100);
    expect(seeks).toEqual([50]);
  });

  it('previews while dragging and only commits on release', async () => {
    const { seeks, scrubs, fire } = await render();
    fire('pointerdown', 20);
    fire('pointermove', 100);
    fire('pointermove', 400); // beyond the end clamps to 100 %
    expect(seeks).toEqual([]);
    fire('pointerup', 400);
    expect(scrubs.filter((s) => s !== null)).toEqual([10, 50, 100, 100]);
    expect(scrubs.at(-1)).toBeNull();
    expect(seeks).toEqual([100]);
  });

  it('ignores the pointer while disabled or before the duration is known', async () => {
    const disabled = await render({ disabled: true });
    disabled.fire('pointerdown', 100);
    disabled.fire('pointerup', 100);
    expect(disabled.seeks).toEqual([]);

    const noDuration = await render({ duration: 0 });
    noDuration.fire('pointerdown', 100);
    noDuration.fire('pointerup', 100);
    expect(noDuration.seeks).toEqual([]);
  });
});
