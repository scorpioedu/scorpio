"use client";

import { useEffect, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import { AlignCenter, AlignLeft, AlignRight, Code, Heading3, RemoveFormatting } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { BoldIcon as AnimatedBold } from "@animateicons/react/lucide/bold-icon";
import { Heading1Icon as AnimatedHeading1 } from "@animateicons/react/lucide/heading-1-icon";
import { Heading2Icon as AnimatedHeading2 } from "@animateicons/react/lucide/heading-2-icon";
import { ItalicIcon as AnimatedItalic } from "@animateicons/react/lucide/italic-icon";
import { ListIcon as AnimatedList } from "@animateicons/react/lucide/list-icon";
import { ListOrderedIcon as AnimatedListOrdered } from "@animateicons/react/lucide/list-ordered-icon";
import { QuoteIcon as AnimatedQuote } from "@animateicons/react/lucide/quote-icon";
import { RedoIcon as AnimatedRedo } from "@animateicons/react/lucide/redo-icon";
import { StrikethroughIcon as AnimatedStrikethrough } from "@animateicons/react/lucide/strikethrough-icon";
import { UnderlineIcon as AnimatedUnderline } from "@animateicons/react/lucide/underline-icon";
import { UndoIcon as AnimatedUndo } from "@animateicons/react/lucide/undo-icon";
import { cn } from "@/lib/utils";

interface RichTextEditorProps {
  content: string;
  onChange: (html: string) => void;
  placeholder?: string;
}

interface ToolbarButtonProps {
  isActive?: boolean;
  onClick?: () => void;
  onMouseDown?: (e: React.MouseEvent) => void;
  children: React.ReactNode;
  disabled?: boolean;
  label: string;
}

function ToolbarButton({
  isActive,
  onClick,
  onMouseDown,
  children,
  disabled,
  label,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      onMouseDown={onMouseDown}
      title={label}
      aria-label={label}
      aria-pressed={isActive}
      className={cn(
        "flex size-8 items-center justify-center rounded-lg border text-sm transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-ring",
        isActive
          ? "border-primary/20 bg-primary text-primary-foreground shadow-xs"
          : "border-transparent bg-transparent text-muted-foreground hover:bg-accent hover:text-accent-foreground",
      )}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <div aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-border" />;
}

export function RichTextEditor({
  content,
  onChange,
  placeholder = "Start taking class notes, formulas, or key takeaways…",
}: RichTextEditorProps) {
  const isInternalUpdate = useRef(false);
  const [activeFormats, setActiveFormats] = useState<string[]>([]);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder,
      }),
    ],
    content,
    immediatelyRender: false,
    onUpdate: ({ editor }) => {
      if (!isInternalUpdate.current) {
        isInternalUpdate.current = true;
        onChange(editor.getHTML());
        // Wait for parent HTML -> Markdown -> HTML roundtrip before accepting external updates
        setTimeout(() => {
          isInternalUpdate.current = false;
        }, 200);
      }
    },
    onTransaction: ({ editor }) => {
      const active: string[] = [];
      if (editor.isActive("bold")) active.push("Bold");
      if (editor.isActive("italic")) active.push("Italic");
      if (editor.isActive("underline")) active.push("Underline");
      if (editor.isActive("strike")) active.push("Strike");
      if (editor.isActive("code")) active.push("Code");
      if (editor.isActive("heading", { level: 1 })) active.push("H1");
      if (editor.isActive("heading", { level: 2 })) active.push("H2");
      if (editor.isActive("heading", { level: 3 })) active.push("H3");
      if (editor.isActive("blockquote")) active.push("Quote");
      if (editor.isActive("bulletList")) active.push("Bullets");
      if (editor.isActive("orderedList")) active.push("Numbered");
      if (editor.isActive({ textAlign: "center" })) active.push("AlignCenter");
      if (editor.isActive({ textAlign: "right" })) active.push("AlignRight");

      setActiveFormats((prev) =>
        prev.length === active.length && prev.every((v, i) => v === active[i]) ? prev : active,
      );
    },
    editorProps: {
      attributes: {
        class:
          "prose prose-sm sm:prose-base dark:prose-invert max-w-none min-h-[360px] text-foreground focus:outline-none selection:bg-primary/20 prose-headings:font-semibold prose-headings:tracking-tight prose-p:leading-relaxed prose-blockquote:border-l-primary prose-code:rounded prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5 prose-code:font-mono prose-code:text-[0.875em] prose-code:before:content-none prose-code:after:content-none",
      },
    },
  });

  // Keep the editor content in sync with external changes (e.g., switching notebooks or Firestore sync)
  useEffect(() => {
    if (editor && !isInternalUpdate.current) {
      const currentHtml = editor.getHTML();
      if (content !== currentHtml) {
        const { from, to } = editor.state.selection;
        editor.commands.setContent(content);
        try {
          editor.commands.setTextSelection({ from, to });
        } catch {
          // Selection range may be invalid after switching documents
        }
      }
    }
  }, [content, editor]);

  if (!editor) {
    return null;
  }

  return (
    <div className="flex h-full w-full flex-col bg-card text-card-foreground">
      {/* FORMATTING TOOLBAR */}
      <div
        role="toolbar"
        aria-label="Formatting options"
        className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/35 px-3 py-1.5 backdrop-blur-md"
      >
        <ToolbarButton
          label="Undo (⌘Z)"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
        >
          <ClickIcon icon={AnimatedUndo} className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Redo (⌘⇧Z)"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
        >
          <ClickIcon icon={AnimatedRedo} className="size-4" />
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          label="Heading 1"
          isActive={activeFormats.includes("H1")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleHeading({ level: 1 }).run();
          }}
        >
          <ClickIcon icon={AnimatedHeading1} className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Heading 2"
          isActive={activeFormats.includes("H2")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleHeading({ level: 2 }).run();
          }}
        >
          <ClickIcon icon={AnimatedHeading2} className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Heading 3"
          isActive={activeFormats.includes("H3")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleHeading({ level: 3 }).run();
          }}
        >
          <Heading3 className="size-4" />
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          label="Bold (⌘B)"
          isActive={activeFormats.includes("Bold")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleBold().run();
          }}
        >
          <ClickIcon icon={AnimatedBold} className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Italic (⌘I)"
          isActive={activeFormats.includes("Italic")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleItalic().run();
          }}
        >
          <ClickIcon icon={AnimatedItalic} className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Underline (⌘U)"
          isActive={activeFormats.includes("Underline")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleUnderline().run();
          }}
        >
          <ClickIcon icon={AnimatedUnderline} className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Strikethrough"
          isActive={activeFormats.includes("Strike")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleStrike().run();
          }}
        >
          <ClickIcon icon={AnimatedStrikethrough} className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Inline code"
          isActive={activeFormats.includes("Code")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleCode().run();
          }}
        >
          <Code className="size-4" />
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          label="Bullet list"
          isActive={activeFormats.includes("Bullets")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleBulletList().run();
          }}
        >
          <ClickIcon icon={AnimatedList} className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Numbered list"
          isActive={activeFormats.includes("Numbered")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleOrderedList().run();
          }}
        >
          <ClickIcon icon={AnimatedListOrdered} className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Blockquote"
          isActive={activeFormats.includes("Quote")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().toggleBlockquote().run();
          }}
        >
          <ClickIcon icon={AnimatedQuote} className="size-4" />
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          label="Align left"
          isActive={!activeFormats.includes("AlignCenter") && !activeFormats.includes("AlignRight")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().setTextAlign("left").run();
          }}
        >
          <AlignLeft className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Align center"
          isActive={activeFormats.includes("AlignCenter")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().setTextAlign("center").run();
          }}
        >
          <AlignCenter className="size-4" />
        </ToolbarButton>
        <ToolbarButton
          label="Align right"
          isActive={activeFormats.includes("AlignRight")}
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().setTextAlign("right").run();
          }}
        >
          <AlignRight className="size-4" />
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          label="Clear formatting"
          onMouseDown={(e) => {
            e.preventDefault();
            editor.chain().focus().unsetAllMarks().clearNodes().run();
          }}
        >
          <RemoveFormatting className="size-4" />
        </ToolbarButton>
      </div>

      {/* WRITING CANVAS */}
      <div
        className="flex-1 cursor-text overflow-y-auto bg-card"
        onClick={() => {
          if (!editor.isFocused) editor.commands.focus();
        }}
      >
        <div className="mx-auto min-h-full max-w-3xl px-6 py-8 sm:px-10 sm:py-10 [&_.tiptap_p.is-editor-empty:first-child::before]:pointer-events-none [&_.tiptap_p.is-editor-empty:first-child::before]:float-left [&_.tiptap_p.is-editor-empty:first-child::before]:h-0 [&_.tiptap_p.is-editor-empty:first-child::before]:text-muted-foreground/60 [&_.tiptap_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}
