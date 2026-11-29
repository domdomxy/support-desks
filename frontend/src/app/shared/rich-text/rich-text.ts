import { Component, computed, input } from '@angular/core';
import { richText } from '../../core/linkify';

/**
 * Shows a ticket description or a message: links become clickable, search matches are highlighted.
 * It builds elements, never HTML, so the text cannot inject anything. Links open in a new tab, and
 * the external-link guard asks before anyone leaves the app through one.
 */
@Component({
  selector: 'app-rich-text',
  templateUrl: './rich-text.html',
})
export class RichText {
  readonly text = input.required<string>();
  readonly query = input('');

  protected readonly segments = computed(() => richText(this.text(), this.query()));
}
