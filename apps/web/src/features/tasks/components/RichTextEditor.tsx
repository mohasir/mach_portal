'use client';
import { useRef } from 'react';
import { EditorContent, useEditor, type Editor, type JSONContent } from '@tiptap/react';
import { Button, Spin } from 'antd';
import { Bold, Code, Italic, Link2, List, ListChecks, ListOrdered } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TaskDoc } from '@repo/schemas';
import { useTaskConfig } from '../hooks/useTaskConfig';
import { useTaskImageUpload } from '../hooks/useTaskImageUpload';
import { richTextExtensions } from './richText.extensions';
import { normalizeLinkUrl, stripForeignImages } from './richText.helpers';

interface RichTextEditorProps {
  value?: TaskDoc | null;
  onChange: (doc: TaskDoc) => void;
  placeholder?: string;
  minHeightClass?: string;
  bordered?: boolean;
  autoFocus?: boolean;
}

function ToolbarButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type={active ? 'primary' : 'text'}
      size="small"
      aria-label={label}
      title={label}
      icon={children}
      onClick={onClick}
    />
  );
}

function Toolbar({ editor, bordered }: { editor: Editor; bordered: boolean }) {
  const { t } = useTranslation('tasks');
  const setLink = () => {
    const previous = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt(t('editor.link'), previous ?? 'https://');
    if (url === null) return;
    if (url === '') editor.chain().focus().unsetLink().run();
    else
      editor
        .chain()
        .focus()
        .setLink({ href: normalizeLinkUrl(url) })
        .run();
  };
  return (
    <div className={`flex flex-wrap gap-1 p-1 ${bordered ? 'border-b border-line' : ''}`}>
      <ToolbarButton
        active={editor.isActive('bold')}
        label={t('editor.bold')}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold size={14} />
      </ToolbarButton>
      <ToolbarButton
        active={editor.isActive('italic')}
        label={t('editor.italic')}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic size={14} />
      </ToolbarButton>
      <ToolbarButton
        active={editor.isActive('bulletList')}
        label={t('editor.bulletList')}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List size={14} />
      </ToolbarButton>
      <ToolbarButton
        active={editor.isActive('orderedList')}
        label={t('editor.orderedList')}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered size={14} />
      </ToolbarButton>
      <ToolbarButton
        active={editor.isActive('taskList')}
        label={t('editor.taskList')}
        onClick={() => editor.chain().focus().toggleTaskList().run()}
      >
        <ListChecks size={14} />
      </ToolbarButton>
      <ToolbarButton active={editor.isActive('link')} label={t('editor.link')} onClick={setLink}>
        <Link2 size={14} />
      </ToolbarButton>
      <ToolbarButton
        active={editor.isActive('code')}
        label={t('editor.code')}
        onClick={() => editor.chain().focus().toggleCode().run()}
      >
        <Code size={14} />
      </ToolbarButton>
    </div>
  );
}

export function RichTextEditor({
  value,
  onChange,
  placeholder,
  minHeightClass = 'min-h-32',
  bordered = true,
  autoFocus = false,
}: RichTextEditorProps) {
  const { t } = useTranslation('tasks');
  const upload = useTaskImageUpload();
  const { data: config } = useTaskConfig();
  const imagePrefix = useRef<string | undefined>(undefined);
  imagePrefix.current = config?.imagePrefix;
  const uploading = useRef(0);
  const uploadRef = useRef(upload);
  uploadRef.current = upload;

  const editor = useEditor({
    extensions: richTextExtensions(placeholder ?? t('editor.placeholder')),
    content: (value as JSONContent | null | undefined) ?? undefined,
    immediatelyRender: false,
    autofocus: autoFocus ? 'end' : false,
    editorProps: {
      attributes: { class: `${minHeightClass} px-3 py-2` },
      transformPastedHTML: (html) =>
        // Until the prefix is known every pasted image is dropped, which is the safe default.
        stripForeignImages(html, imagePrefix.current ?? '\u0000'),
      handlePaste: (_view, event) => handleFiles(event.clipboardData?.files, event),
      handleDrop: (_view, event) => handleFiles(event.dataTransfer?.files, event),
    },
    onUpdate: ({ editor: e }) => onChange(e.getJSON() as TaskDoc),
  });

  function handleFiles(files: FileList | null | undefined, event: Event) {
    const images = Array.from(files ?? []).filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) return false;
    event.preventDefault();
    for (const file of images) {
      uploading.current += 1;
      void uploadRef.current(file).then((url) => {
        uploading.current -= 1;
        if (url) editor?.chain().focus().setImage({ src: url }).run();
      });
    }
    return true;
  }

  if (!editor) return <Spin />;

  return (
    <div
      className={`rich-text overflow-hidden rounded-lg bg-surface ${bordered ? 'border border-line' : ''}`}
    >
      <Toolbar editor={editor} bordered={bordered} />
      <EditorContent editor={editor} />
    </div>
  );
}
