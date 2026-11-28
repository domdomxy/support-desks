import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { API_URL } from '../../core/config';
import { CategoryManager } from './category-manager';

function type(el: HTMLInputElement, value: string): void {
  el.value = value;
  el.dispatchEvent(new Event('input'));
}

function buttonWithText(root: HTMLElement, text: string): HTMLButtonElement {
  return Array.from(root.querySelectorAll('button')).find((b) => b.textContent?.trim() === text) as HTMLButtonElement;
}

async function setup() {
  await TestBed.configureTestingModule({
    imports: [CategoryManager],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  }).compileComponents();
  const fixture = TestBed.createComponent(CategoryManager);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(`${API_URL}/categories`).flush([
    { id: 1, name: 'Billing' },
    { id: 2, name: 'Technical' },
  ]);
  fixture.detectChanges();
  return { fixture, http, root: fixture.nativeElement as HTMLElement };
}

describe('CategoryManager', () => {
  it('lists the categories', async () => {
    const { root } = await setup();
    expect(root.querySelectorAll('.category-list li').length).toBe(2);
  });

  it('adds a category', async () => {
    const { fixture, http, root } = await setup();
    type(root.querySelector('#new-category') as HTMLInputElement, 'Hardware');
    fixture.detectChanges();
    (root.querySelector('form.category-add') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const req = http.expectOne({ method: 'POST', url: `${API_URL}/categories` });
    expect(req.request.body).toEqual({ name: 'Hardware' });
    req.flush({ id: 3, name: 'Hardware' });
    fixture.detectChanges();

    expect(Array.from(root.querySelectorAll('.category-name')).map((e) => e.textContent?.trim())).toEqual([
      'Billing',
      'Hardware',
      'Technical',
    ]);
  });

  it('renames a category', async () => {
    const { fixture, http, root } = await setup();
    buttonWithText(root, 'Rename').click();
    fixture.detectChanges();

    type(root.querySelector('#rename-1') as HTMLInputElement, 'Payments');
    fixture.detectChanges();
    (root.querySelector('form.category-edit') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const req = http.expectOne({ method: 'PATCH', url: `${API_URL}/categories/1` });
    expect(req.request.body).toEqual({ name: 'Payments' });
    req.flush({ id: 1, name: 'Payments' });
    fixture.detectChanges();

    expect(root.textContent).toContain('Payments');
    expect(root.textContent).not.toContain('Billing');
  });

  it('asks before deleting a category', async () => {
    const { fixture, http, root } = await setup();
    buttonWithText(root, 'Delete').click();
    fixture.detectChanges();
    http.expectNone({ method: 'DELETE', url: `${API_URL}/categories/1` });
    expect(root.textContent).toContain('become uncategorized');

    buttonWithText(root, 'Yes, delete').click();
    http.expectOne({ method: 'DELETE', url: `${API_URL}/categories/1` }).flush(null);
    fixture.detectChanges();

    expect(root.querySelectorAll('.category-list li').length).toBe(1);
  });

  it('shows the reason when a name is already taken', async () => {
    const { fixture, http, root } = await setup();
    type(root.querySelector('#new-category') as HTMLInputElement, 'Billing');
    fixture.detectChanges();
    (root.querySelector('form.category-add') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http
      .expectOne({ method: 'POST', url: `${API_URL}/categories` })
      .flush({ message: 'The category "Billing" already exists' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();

    expect(root.querySelector('.alert')?.textContent).toContain('already exists');
  });

  it('searches the categories', async () => {
    const { fixture, root } = await setup();
    const input = root.querySelector('#category-search') as HTMLInputElement;

    input.value = 'tech';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelectorAll('.category-list li').length).toBe(1);
    expect(root.querySelector('.category-list mark')?.textContent).toBe('Tech');

    input.value = 'zzz';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelector('.category-list')).toBeNull();
    expect(root.textContent).toContain('No category matches');
  });
});
