import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { course } from '../testing/fixtures';
import { CourseSidebar } from './course-sidebar';

describe('CourseSidebar', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  async function render(currentLessonId: number | null) {
    const fixture = TestBed.createComponent(CourseSidebar);
    fixture.componentRef.setInput('course', course());
    fixture.componentRef.setInput('currentLessonId', currentLessonId);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows overall progress', async () => {
    const { el } = await render(2);
    expect(el.textContent).toContain('33% complete');
    expect(el.textContent).toContain('1 / 3 lessons');
  });

  it('marks lessons only as completed or not, and highlights the current one', async () => {
    const { fixture, el } = await render(2);
    // The current lesson's section is open; open the other one too.
    el.querySelectorAll<HTMLButtonElement>('button.toggle')[1].click();
    await fixture.whenStable();

    const states = Array.from(el.querySelectorAll('.status')).map((s) => s.getAttribute('data-state'));
    expect(states).toEqual(['completed', 'current', 'pending']);

    const current = el.querySelector('a.current');
    expect(current?.getAttribute('aria-current')).toBe('true');
    expect(current?.textContent).toContain('Lesson 2');
    // no progress rings, percentages or lock icons anywhere
    expect(el.querySelector('.ring, .locked')).toBeNull();
    expect(el.textContent).not.toMatch(/watched|%\s*watched/);
  });

  it('lets every lesson be opened: all rows are links', async () => {
    const { fixture, el } = await render(1);
    el.querySelectorAll<HTMLButtonElement>('button.toggle')[1].click();
    await fixture.whenStable();

    const rows = Array.from(el.querySelectorAll('.row'));
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.tagName === 'A' && r.hasAttribute('href'))).toBe(true);
  });

  it('describes status for screen readers', async () => {
    const { el } = await render(2);
    const text = el.textContent ?? '';
    expect(text).toContain('Completed');
    expect(text).toContain('Not completed, current lesson');
  });

  it('remembers which sections were open', async () => {
    const { fixture, el } = await render(1);
    el.querySelectorAll<HTMLButtonElement>('button.toggle')[1].click();
    await fixture.whenStable();
    expect(JSON.parse(localStorage.getItem('ascend.sidebar.v1.1') ?? '[]')).toContain(20);
  });
});
