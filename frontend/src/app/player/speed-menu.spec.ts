import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SpeedMenu } from './speed-menu';

describe('SpeedMenu', () => {
  async function render(rate = 1) {
    const fixture = TestBed.createComponent(SpeedMenu);
    fixture.componentRef.setInput('rate', rate);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const chosen: number[] = [];
    fixture.componentInstance.rateChange.subscribe((r) => chosen.push(r));
    return { fixture, el, chosen };
  }

  const items = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'));

  it('shows the current speed on the trigger and keeps the menu closed', async () => {
    const { el } = await render(1.5);
    expect(el.querySelector('.trigger')?.textContent?.trim()).toBe('1.5x');
    expect(el.querySelector('[role="menu"]')).toBeNull();
  });

  it('lists 0.5x – 2x with the current one checked', async () => {
    const { fixture, el } = await render(1.25);
    el.querySelector<HTMLButtonElement>('.trigger')!.click();
    await fixture.whenStable();

    expect(items(el).map((i) => i.textContent?.replace(/\s+/g, ''))).toEqual(['0.5x', '0.75x', 'Normal', '1.25x', '1.5x', '1.75x', '2x']);
    expect(items(el).filter((i) => i.getAttribute('aria-checked') === 'true').map((i) => i.textContent?.trim())).toEqual(['1.25x']);
  });

  it('emits the chosen speed and closes', async () => {
    const { fixture, el, chosen } = await render();
    el.querySelector<HTMLButtonElement>('.trigger')!.click();
    await fixture.whenStable();
    items(el).find((i) => i.textContent?.trim() === '1.75x')!.click();
    await fixture.whenStable();

    expect(chosen).toEqual([1.75]);
    expect(el.querySelector('[role="menu"]')).toBeNull();
  });

  it('closes on Escape and on an outside click', async () => {
    const { fixture, el } = await render();
    const open = async () => {
      el.querySelector<HTMLButtonElement>('.trigger')!.click();
      await fixture.whenStable();
      expect(el.querySelector('[role="menu"]')).not.toBeNull();
    };

    await open();
    el.querySelector('[role="menu"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(el.querySelector('[role="menu"]')).toBeNull();

    await open();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await fixture.whenStable();
    expect(el.querySelector('[role="menu"]')).toBeNull();
  });
});
