'use client';
import { useEffect } from 'react';
import { EditorContent, useEditor, type JSONContent } from '@tiptap/react';
import type { TaskDoc } from '@repo/schemas';
import { richTextExtensions } from './richText.extensions';

interface RichTextViewProps {
  value: TaskDoc | null | undefined;
}

// Read-only render through ProseMirror, so the stored JSON never goes through innerHTML.
export function RichTextView({ value }: RichTextViewProps) {
  const editor = useEditor({
    extensions: richTextExtensions(),
    content: (value as JSONContent | null | undefined) ?? undefined,
    editable: false,
    immediatelyRender: false,
  });

  useEffect(() => {
    if (!editor) return;
    const next = JSON.stringify(value ?? null);
    if (JSON.stringify(editor.getJSON()) !== next) {
      editor.commands.setContent((value as JSONContent | null) ?? '', { emitUpdate: false });
    }
  }, [editor, value]);

  if (!editor) return null;
  return (
    <div className="rich-text">
      <EditorContent editor={editor} />
    </div>
  );
}
