import { TestBed } from '@angular/core/testing';
import { RichText } from './rich-text';

function render(text: string, query = '') {
  const fixture = TestBed.createComponent(RichText);
  fixture.componentRef.setInput('text', text);
  fixture.componentRef.setInput('query', query);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('RichText', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [RichText] }));

  it('renders a link that opens in a new tab without handing over the opener', () => {
    const root = render('Docs: https://example.com/a');
    const link = root.querySelector('a') as HTMLAnchorElement;
    expect(link.href).toBe('https://example.com/a');
    expect(link.textContent).toBe('https://example.com/a');
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(link.rel).toContain('noreferrer');
    expect(root.textContent).toBe('Docs: https://example.com/a');
  });

  it('shows markup in the text as text', () => {
    const root = render('<img src=x onerror=alert(1)> [x](https://example.com)');
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(root.querySelectorAll('a')).toHaveLength(1);
  });

  it('highlights search matches, inside links as well', () => {
    const root = render('see https://example.com/billing', 'billing');
    expect(root.querySelector('a mark')?.textContent).toBe('billing');
  });
});
