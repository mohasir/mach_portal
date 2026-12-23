import { Image } from '@tiptap/extension-image';
import { Link } from '@tiptap/extension-link';
import { Placeholder } from '@tiptap/extension-placeholder';
import { TaskItem } from '@tiptap/extension-task-item';
import { TaskList } from '@tiptap/extension-task-list';
import { StarterKit } from '@tiptap/starter-kit';
import { isAllowedLinkUrl } from './richText.helpers';

// Must stay inside the node/mark whitelist of `taskDocSchema` in @repo/schemas: anything else
// the editor can produce would be rejected by the API on save.
export function richTextExtensions(placeholder?: string) {
  return [
    StarterKit.configure({ underline: false, link: false }),
    Link.configure({
      openOnClick: false,
      autolink: true,
      isAllowedUri: isAllowedLinkUrl,
      HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
    }),
    Image,
    TaskList,
    TaskItem.configure({ nested: false }),
    ...(placeholder ? [Placeholder.configure({ placeholder })] : []),
  ];
}
