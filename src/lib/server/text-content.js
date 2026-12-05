import { kebabCase } from 'lodash-es';
import { parse } from 'marked';
import { loadContentBlock } from './content-block.js';

/** @typedef {{ title: string, slug: string, content: string }} TextSection */

/** @returns {Promise<import('./content-block.js').ContentBlock<TextSection>[]>} */
export function readTextSections(name, sections) {
  return Promise.all(
    sections.map((section) =>
      loadContentBlock(name, () => {
        const title = (section.Title ?? '').trim();
        return { title, slug: kebabCase(title), content: parse(section.Text ?? '') };
      })
    )
  );
}
